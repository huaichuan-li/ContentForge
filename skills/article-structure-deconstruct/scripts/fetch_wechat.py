#!/usr/bin/env python3
"""抓取公众号文章并输出结构化 JSON（标题/账号/日期/章节/节奏统计/正文Markdown）。

用法: python3 fetch_wechat.py <文章链接> [--out result.json]
仅依赖标准库 + 系统 curl。遇到微信验证页只报错，不绕过。
"""
import html, json, re, subprocess, sys
from html.parser import HTMLParser
from urllib.parse import urlparse

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
BLOCK = {"p", "h1", "h2", "h3", "h4", "li", "blockquote", "pre", "section", "div"}
VOID = {"br", "hr", "img", "meta", "link", "input", "source", "wbr"}
NOISE = re.compile(r"^(?:[-—–\s]*完[-—–\s]*|END|内容编辑[丨|:：].*|内容审核[丨|:：].*|作者[丨|:：].*|"
                   r"点击上方蓝字.*|长按二维码.*|阅读原文)$")
STYLED = re.compile(r"^(?:(?:暴论|观点|判断|步骤|阶段|Part|Step)\s*[一二三四五六七八九十0-9]+[\.、:：\s].+|"
                    r"[一二三四五六七八九十]+[、．.]\s*.+|0[1-9][\s.、:：]+.+|(?:写在最后|结语|总结|前言)(?:[:：].*)?)$", re.I)
BLOCKED = ("wappoc_appmsgcaptcha", "环境异常", "该内容已被发布者删除", "此内容因违规无法查看")


class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0; self.js = 0; self.bold = 0; self.hstack = []
        self.name = []; self.in_name = 0
        self.cur = []; self.tag = "p"; self.lvl = 0; self.allbold = True; self.hasbold = False
        self.blocks = []; self.imgs = 0; self.code = 0

    def flush(self):
        t = re.sub(r"\s+", " ", "".join(self.cur)).strip()
        ab = self.hasbold and self.allbold
        self.cur = []; self.allbold = True; self.hasbold = False
        if self.js and len(t) >= 2:
            self.blocks.append((self.tag, t, self.lvl, ab))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style", "svg", "noscript"):
            self.flush(); self.skip += 1; return
        if self.skip: return
        i = a.get("id")
        if i == "js_name": self.in_name = 1
        if i == "js_content": self.js = 1
        elif self.js and tag not in VOID: self.js += 1
        if not self.js: return
        if tag == "img": self.imgs += 1
        if tag in ("pre", "code"): self.code += 1
        if tag in ("strong", "b"): self.bold += 1
        if tag in ("h1", "h2", "h3", "h4"): self.hstack.append(int(tag[1]))
        if tag in BLOCK:
            self.flush(); self.tag = tag; self.lvl = self.hstack[-1] if self.hstack else 0

    def handle_endtag(self, tag):
        if tag in ("script", "style", "svg", "noscript"):
            self.skip = max(0, self.skip - 1); return
        if self.skip: return
        if tag == "a": self.in_name = 0
        if not self.js: return
        if tag in ("strong", "b"): self.bold = max(0, self.bold - 1)
        if tag in BLOCK: self.flush()
        if tag in ("h1", "h2", "h3", "h4") and self.hstack: self.hstack.pop()
        if tag not in VOID: self.js -= 1

    def handle_data(self, d):
        if self.skip: return
        if self.in_name: self.name.append(d)
        if self.js and d.strip():
            if self.bold: self.hasbold = True
            else: self.allbold = False
            self.cur.append(d)
        elif self.js:
            self.cur.append(d)


def jsvar(src, name):
    m = re.search(rf"\b(?:var\s+)?{name}\s*=\s*(?:htmlDecode\()?\s*['\"]((?:\\.|[^'\"])*)['\"]", src)
    return html.unescape(m.group(1).replace(r"\x26amp;", "&")).strip() if m else ""


def fetch(url):
    if urlparse(url).scheme not in ("http", "https"):
        raise SystemExit("仅支持 http/https 链接")
    r = subprocess.run(["curl", "-sSL", "--max-time", "20", "-A", UA, url], capture_output=True)
    return r.stdout.decode("utf-8", "replace")


def parse(raw, url):
    if 'id="js_content"' not in raw:
        if any(k in raw for k in BLOCKED):
            return {"success": False, "url": url, "error": "触发微信验证/内容不可见：请手动复制正文后走【手动粘贴】流程（不要绕过验证）"}
        return {"success": False, "url": url, "error": "未找到正文容器 #js_content"}
    p = P(); p.feed(raw); p.close(); p.flush()
    blocks = [b for b in p.blocks if not NOISE.match(b[1])]
    heads, md = [], []
    for tag, t, lvl, ab in blocks:
        is_h = lvl > 0 or (4 <= len(t) <= 60 and STYLED.match(t)) or (
            ab and len(t) <= 36 and not t.endswith(("。", "！", "；")) and re.search(r"[:：？?]|^\d+[.、\s]", t))
        if is_h:
            lv = max(2, min(4, lvl or 2)); heads.append({"level": lv, "text": t[:120]}); md.append("#" * lv + " " + t)
        else:
            md.append(t)
    ct = jsvar(raw, "ct")
    import datetime
    date = datetime.datetime.utcfromtimestamp(int(ct)).strftime("%Y-%m-%d") if ct.isdigit() else None
    paras = [b[1] for b in blocks]
    return {"success": True, "url": url, "title": jsvar(raw, "msg_title"),
            "author": "".join(p.name).strip() or jsvar(raw, "nickname"), "publish_date": date,
            "word_count": sum(map(len, paras)), "paragraph_count": len(paras), "heading_count": len(heads),
            "image_count": p.imgs, "code_block_count": p.code, "headings": heads,
            "opening": " ".join(paras[:3])[:260], "ending": " ".join(paras[-3:])[:260],
            "content_markdown": "\n\n".join(md)}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    res = parse(fetch(sys.argv[1]), sys.argv[1])
    out = json.dumps(res, ensure_ascii=False, indent=2)
    if "--out" in sys.argv:
        open(sys.argv[sys.argv.index("--out") + 1], "w", encoding="utf-8").write(out)
    else:
        print(out)
