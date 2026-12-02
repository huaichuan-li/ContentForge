"""SSRF-safe webpage content extractor and RSS/Atom feed tester (Python stdlib only)."""

from __future__ import annotations

import html
import ipaddress
import logging
import re
import socket
import xml.etree.ElementTree as ET
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

MAX_RESPONSE_BYTES = 2 * 1024 * 1024  # 2 MiB
MAX_REDIRECTS = 3
MAX_CONTENT_CHARS = 12000

BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "ip6-localhost",
        "ip6-loopback",
        "metadata.google.internal",
        "metadata",
    }
)

BLOCKED_HOST_SUFFIXES = (".localhost", ".local", ".internal", ".home.arpa")

TAG_CANDIDATE_KEYWORDS = [
    "AI",
    "Agent",
    "大模型",
    "效率工具",
    "工作流",
    "开源",
    "LLM",
    "MCP",
    "RAG",
    "Prompt",
    "自动化",
    "Python",
    "公众号",
    "产品",
    "实战",
]


def _is_forbidden_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
        return _is_forbidden_ip(ip_obj.ipv4_mapped)
    return bool(
        not ip_obj.is_global
        or ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_reserved
        or ip_obj.is_multicast
        or ip_obj.is_unspecified
    )


def _parse_ip_literal(hostname: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    """Parse standard IPv4/IPv6 as well as shorthand/decimal/hex/octal IPv4 literals."""
    cleaned = hostname.strip().strip("[]")
    if "%" in cleaned:
        cleaned = cleaned.split("%", 1)[0]
    try:
        return ipaddress.ip_address(cleaned)
    except ValueError:
        pass
    try:
        packed = socket.inet_aton(cleaned)
        return ipaddress.IPv4Address(packed)
    except OSError:
        return None


def validate_outbound_url(url: str, *, resolve_dns: bool = False) -> tuple[bool, str]:
    """Validate URL scheme and block loopback/private/link-local/reserved hosts (SSRF guard)."""
    cleaned = (url or "").strip()
    if not cleaned:
        return False, "URL 不能为空"

    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        return False, f"仅支持 http/https 协议，已拦截不安全协议：{scheme or '空'}"

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        return False, "URL 缺少有效域名或主机名"

    if hostname in BLOCKED_HOSTNAMES or any(
        hostname.endswith(suffix) for suffix in BLOCKED_HOST_SUFFIXES
    ):
        return False, f"出于安全限制（SSRF 防护），禁止访问本地或内网域名：{hostname}"

    ip_literal = _parse_ip_literal(hostname)
    if ip_literal is not None:
        if _is_forbidden_ip(ip_literal):
            return False, f"出于安全限制（SSRF 防护），禁止访问私网或回环地址：{hostname}"
        return True, ""

    if resolve_dns:
        port = parsed.port or (443 if scheme == "https" else 80)
        try:
            addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
        except OSError:
            # Let outbound HTTP client report network/DNS failure cleanly
            return True, ""

        for info in addr_infos:
            ip_str = info[4][0]
            resolved_ip = _parse_ip_literal(ip_str)
            if resolved_ip is None:
                continue
            if _is_forbidden_ip(resolved_ip):
                return (
                    False,
                    f"目标域名 {hostname} 解析到受限内网地址（{ip_str}），已被 SSRF 防护拦截",
                )

    return True, ""


def strip_html_tags(raw: str) -> str:
    """Remove HTML tags and normalize whitespace cleanly."""
    if not raw:
        return ""
    text = re.sub(
        r"<(script|style|noscript)[^>]*>.*?</\1>",
        " ",
        raw,
        flags=re.IGNORECASE | re.DOTALL,
    )
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _parse_datetime(raw: str | None) -> datetime | None:
    if not raw or not raw.strip():
        return None
    val = raw.strip()
    try:
        dt = parsedate_to_datetime(val)
        return dt if dt.tzinfo else dt.replace(tzinfo=UTC)
    except (TypeError, ValueError):
        pass
    try:
        iso_val = val.replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso_val)
        return dt if dt.tzinfo else dt.replace(tzinfo=UTC)
    except ValueError:
        return None


def _local_name(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[-1].lower()
    return tag.lower()


def _child_text(element: ET.Element, names: tuple[str, ...]) -> str:
    for child in element:
        if _local_name(child.tag) in names:
            text = "".join(child.itertext()).strip()
            if text:
                return text
    return ""


def parse_feed_document(xml_text: str) -> dict[str, Any]:
    """Parse RSS 2.0 or Atom XML document and return metadata + entries."""
    root = ET.fromstring(xml_text)
    root_name = _local_name(root.tag)
    items: list[dict[str, Any]] = []
    feed_title = ""
    feed_format = "unknown"

    if root_name == "feed":
        feed_format = "atom"
        feed_title = strip_html_tags(_child_text(root, ("title",)))
        for entry in root:
            if _local_name(entry.tag) != "entry":
                continue
            title = strip_html_tags(_child_text(entry, ("title",)))
            if not title:
                continue
            link = ""
            for child in entry:
                if _local_name(child.tag) == "link":
                    href = (child.attrib.get("href") or "").strip()
                    rel = (child.attrib.get("rel") or "alternate").lower()
                    if href and (not link or rel == "alternate"):
                        link = href
                    elif not link and child.text:
                        link = child.text.strip()
            raw_summary = _child_text(entry, ("summary",))
            raw_content = _child_text(entry, ("content",))
            summary = strip_html_tags(raw_summary or raw_content)[:300]
            content = strip_html_tags(raw_content or raw_summary) or title
            pub_raw = _child_text(entry, ("published", "updated"))
            categories = [
                (child.attrib.get("term") or (child.text or "")).strip()
                for child in entry
                if _local_name(child.tag) == "category"
            ]
            items.append(
                {
                    "title": title,
                    "url": link,
                    "summary": summary or content[:200],
                    "content": content,
                    "published_at": _parse_datetime(pub_raw),
                    "tags": [c for c in categories if c],
                }
            )
    else:
        channel = None
        for child in root:
            if _local_name(child.tag) == "channel":
                channel = child
                break
        if root_name in ("rss", "rdf") or channel is not None:
            feed_format = "rss"
        container = channel if channel is not None else root
        feed_title = strip_html_tags(_child_text(container, ("title",)))

        for item in container:
            if _local_name(item.tag) != "item":
                continue
            title = strip_html_tags(_child_text(item, ("title",)))
            if not title:
                continue
            link = _child_text(item, ("link", "guid"))
            raw_desc = _child_text(item, ("description", "summary"))
            raw_encoded = _child_text(item, ("encoded", "content"))
            summary = strip_html_tags(raw_desc or raw_encoded)[:300]
            content = strip_html_tags(raw_encoded or raw_desc) or title
            pub_raw = _child_text(item, ("pubdate", "date", "published", "updated"))
            categories = [
                (child.text or "").strip()
                for child in item
                if _local_name(child.tag) == "category"
            ]
            items.append(
                {
                    "title": title,
                    "url": link,
                    "summary": summary or content[:200],
                    "content": content,
                    "published_at": _parse_datetime(pub_raw),
                    "tags": [c for c in categories if c],
                }
            )

    return {
        "feed_title": feed_title,
        "feed_format": feed_format,
        "items": items[:20],
    }


async def _safe_http_get(url: str, *, accept: str) -> tuple[str, str, str]:
    """Perform SSRF-guarded HTTP GET with bounded redirects and size cap.

    Returns `(final_url, content_type, body_text)`.
    """
    current_url = url.strip()
    timeout = httpx.Timeout(connect=2.5, read=5.0, write=3.0, pool=3.0)
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (compatible; ContentForgeBot/1.0; +https://contentforge.local)"
        ),
        "Accept": accept,
    }

    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            ok_url, reason = validate_outbound_url(current_url, resolve_dns=True)
            if not ok_url:
                raise ValueError(reason)

            async with client.stream("GET", current_url, headers=headers) as response:
                if response.is_redirect and "location" in response.headers:
                    next_url = urljoin(current_url, response.headers["location"].strip())
                    current_url = next_url
                    continue

                response.raise_for_status()
                chunks = bytearray()
                async for chunk in response.aiter_bytes():
                    if not chunk:
                        continue
                    remaining = MAX_RESPONSE_BYTES - len(chunks)
                    if remaining <= 0:
                        break
                    chunks.extend(chunk[:remaining])
                    if len(chunks) >= MAX_RESPONSE_BYTES:
                        break

                raw_bytes = bytes(chunks)
                encoding = response.encoding or "utf-8"
                try:
                    text = raw_bytes.decode(encoding, errors="replace")
                except LookupError:
                    text = raw_bytes.decode("utf-8", errors="replace")
                content_type = response.headers.get("content-type", "")
                return current_url, content_type, text

    raise ValueError("重定向次数过多，已中止请求")


class _ReadableHTMLParser(HTMLParser):
    """Stdlib HTMLParser extracting metadata and readable article/main paragraphs."""

    _SKIP_TAGS = frozenset(
        {"script", "style", "noscript", "nav", "footer", "aside", "svg", "iframe", "form"}
    )
    _PRIMARY_CONTAINERS = frozenset({"article", "main"})
    _BLOCK_TAGS = frozenset(
        {"p", "h1", "h2", "h3", "h4", "li", "blockquote", "pre", "section", "div"}
    )
    _VOID_TAGS = frozenset(
        {"meta", "link", "br", "hr", "img", "input", "source", "area", "base", "col", "embed"}
    )

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}
        self.title_chunks: list[str] = []
        self.h1_chunks: list[str] = []
        self.primary_blocks: list[str] = []
        self.body_blocks: list[str] = []

        self._skip_depth = 0
        self._primary_depth = 0
        self._in_title = False
        self._in_h1 = False
        self._current_block_chunks: list[str] = []
        self._current_block_in_primary = False

    def _flush_block(self) -> None:
        if not self._current_block_chunks:
            return
        text = re.sub(r"\s+", " ", "".join(self._current_block_chunks)).strip()
        self._current_block_chunks.clear()
        if len(text) < 4:
            return
        if self._current_block_in_primary:
            self.primary_blocks.append(text)
        self.body_blocks.append(text)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lower = tag.lower()
        attr_map = {k.lower(): (v or "").strip() for k, v in attrs if k}

        if lower == "meta":
            key = (attr_map.get("property") or attr_map.get("name") or "").lower()
            content = attr_map.get("content", "")
            if key and content and key not in self.meta:
                self.meta[key] = content
            return

        if lower in self._VOID_TAGS:
            if lower == "br" and self._skip_depth == 0:
                self._current_block_chunks.append(" ")
            return

        if lower in self._SKIP_TAGS:
            self._flush_block()
            self._skip_depth += 1
            return

        if self._skip_depth > 0:
            return

        if lower == "title":
            self._in_title = True
            return

        if lower in self._PRIMARY_CONTAINERS:
            self._flush_block()
            self._primary_depth += 1

        if lower == "h1":
            self._in_h1 = True

        if lower in self._BLOCK_TAGS:
            self._flush_block()
            self._current_block_in_primary = self._primary_depth > 0

    def handle_endtag(self, tag: str) -> None:
        lower = tag.lower()
        if lower in self._SKIP_TAGS:
            if self._skip_depth > 0:
                self._skip_depth -= 1
            return

        if self._skip_depth > 0:
            return

        if lower == "title":
            self._in_title = False
            return

        if lower == "h1":
            self._in_h1 = False

        if lower in self._BLOCK_TAGS:
            self._flush_block()

        if lower in self._PRIMARY_CONTAINERS and self._primary_depth > 0:
            self._flush_block()
            self._primary_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0 or not data:
            return
        if self._in_title:
            self.title_chunks.append(data)
            return
        if self._in_h1:
            self.h1_chunks.append(data)
        if not self._current_block_chunks:
            self._current_block_in_primary = self._primary_depth > 0
        self._current_block_chunks.append(data)

    def finalize(self) -> None:
        self._flush_block()


def _dedupe_blocks(blocks: list[str]) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for block in blocks:
        key = block.strip()
        if not key or key in seen:
            continue
        seen.add(key)
        result.append(key)
    return result


def _suggest_tags(title: str, summary: str, content: str, meta_keywords: str) -> list[str]:
    candidates = list(dict.fromkeys([*settings.DEFAULT_IP_KEYWORDS, *TAG_CANDIDATE_KEYWORDS]))
    haystack = f"{title} {summary} {content[:1500]}".lower()
    tags: list[str] = []

    for kw in candidates:
        token = kw.strip()
        if token and token.lower() in haystack and token not in tags:
            tags.append(token)
        if len(tags) >= 5:
            return tags

    if meta_keywords:
        for raw_kw in re.split(r"[,，;；|]", meta_keywords):
            cleaned = raw_kw.strip()
            if 1 < len(cleaned) <= 20 and cleaned not in tags:
                tags.append(cleaned)
            if len(tags) >= 5:
                break

    return tags


def parse_webpage_html(html_text: str, url: str) -> dict[str, Any]:
    """Parse HTML text into structured article metadata and readable paragraphs."""
    parser = _ReadableHTMLParser()
    parser.feed(html_text or "")
    parser.close()
    parser.finalize()

    parsed_url = urlparse(url)
    domain = (parsed_url.netloc or "").lower().removeprefix("www.")

    raw_title = (
        parser.meta.get("og:title")
        or parser.meta.get("twitter:title")
        or re.sub(r"\s+", " ", "".join(parser.title_chunks)).strip()
        or re.sub(r"\s+", " ", "".join(parser.h1_chunks)).strip()
    )
    title = html.unescape(raw_title).strip()[:300]

    raw_desc = (
        parser.meta.get("og:description")
        or parser.meta.get("description")
        or parser.meta.get("twitter:description")
        or ""
    )
    meta_summary = html.unescape(re.sub(r"\s+", " ", raw_desc).strip())

    primary_blocks = _dedupe_blocks(parser.primary_blocks)
    body_blocks = _dedupe_blocks(parser.body_blocks)
    primary_len = sum(len(b) for b in primary_blocks)
    chosen_blocks = primary_blocks if primary_len >= 40 else (body_blocks or primary_blocks)

    content = "\n\n".join(chosen_blocks).strip()[:MAX_CONTENT_CHARS]
    if not content and meta_summary:
        content = meta_summary

    summary = (meta_summary or content[:220]).strip()[:300]
    source_name = (
        html.unescape(parser.meta.get("og:site_name", "")).strip()
        or domain
        or "网页采集"
    )[:200]
    suggested_tags = _suggest_tags(title, summary, content, parser.meta.get("keywords", ""))

    if not title and not content:
        return {
            "success": False,
            "url": url,
            "title": "",
            "summary": "",
            "content": "",
            "source_name": source_name,
            "suggested_tags": suggested_tags,
            "error": "未能从该网页提取到有效标题或正文，可能为动态渲染或反爬页面，请直接粘贴正文。",
        }

    return {
        "success": True,
        "url": url,
        "title": title or (content[:40].strip() if content else source_name),
        "summary": summary,
        "content": content,
        "source_name": source_name,
        "suggested_tags": suggested_tags,
        "error": None,
    }


async def extract_webpage(url: str) -> dict[str, Any]:
    """Fetch a webpage with SSRF validation and extract readable content safely."""
    cleaned_url = (url or "").strip()
    ok_url, reason = validate_outbound_url(cleaned_url, resolve_dns=False)
    if not ok_url:
        return {
            "success": False,
            "url": cleaned_url,
            "title": "",
            "summary": "",
            "content": "",
            "source_name": "",
            "suggested_tags": [],
            "error": reason,
        }

    try:
        final_url, content_type, body_text = await _safe_http_get(
            cleaned_url,
            accept="text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5",
        )
    except ValueError as exc:
        return {
            "success": False,
            "url": cleaned_url,
            "title": "",
            "summary": "",
            "content": "",
            "source_name": "",
            "suggested_tags": [],
            "error": str(exc),
        }
    except httpx.HTTPStatusError as exc:
        return {
            "success": False,
            "url": cleaned_url,
            "title": "",
            "summary": "",
            "content": "",
            "source_name": "",
            "suggested_tags": [],
            "error": f"目标网页返回 HTTP {exc.response.status_code}，请改用手动粘贴正文。",
        }
    except Exception as exc:  # noqa: BLE001
        logger.warning("Webpage extract failed for %s: %s", cleaned_url, exc)
        return {
            "success": False,
            "url": cleaned_url,
            "title": "",
            "summary": "",
            "content": "",
            "source_name": "",
            "suggested_tags": [],
            "error": "无法访问目标网页（网络超时或站点限制抓取），请直接粘贴正文录入。",
        }

    lower_ct = content_type.lower()
    if lower_ct and not any(t in lower_ct for t in ("html", "xml", "text/plain", "xhtml")):
        return {
            "success": False,
            "url": final_url,
            "title": "",
            "summary": "",
            "content": "",
            "source_name": "",
            "suggested_tags": [],
            "error": f"不支持解析非文本/HTML 响应类型：{content_type}",
        }

    if "text/plain" in lower_ct and "<html" not in body_text.lower()[:500]:
        lines = [line.strip() for line in body_text.splitlines() if line.strip()]
        title = lines[0][:120] if lines else urlparse(final_url).netloc
        content = "\n\n".join(lines)[:MAX_CONTENT_CHARS]
        domain = urlparse(final_url).netloc.lower().removeprefix("www.")
        return {
            "success": True,
            "url": final_url,
            "title": title,
            "summary": content[:220],
            "content": content,
            "source_name": domain or "网页采集",
            "suggested_tags": _suggest_tags(title, content[:220], content, ""),
            "error": None,
        }

    return parse_webpage_html(body_text, final_url)


async def test_rss_feed(url: str) -> dict[str, Any]:
    """Fetch and validate an RSS 2.0 / Atom feed without writing to DB."""
    cleaned_url = (url or "").strip()
    ok_url, reason = validate_outbound_url(cleaned_url, resolve_dns=False)
    if not ok_url:
        return {
            "reachable": False,
            "feed_title": "",
            "feed_format": "unknown",
            "item_count": 0,
            "sample_items": [],
            "error": reason,
        }

    try:
        _, _, xml_text = await _safe_http_get(
            cleaned_url,
            accept="application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.5",
        )
        parsed = parse_feed_document(xml_text)
    except ValueError as exc:
        return {
            "reachable": False,
            "feed_title": "",
            "feed_format": "unknown",
            "item_count": 0,
            "sample_items": [],
            "error": str(exc),
        }
    except ET.ParseError:
        return {
            "reachable": False,
            "feed_title": "",
            "feed_format": "unknown",
            "item_count": 0,
            "sample_items": [],
            "error": "目标地址返回的不是有效的 RSS/Atom XML 格式，请检查订阅地址。",
        }
    except httpx.HTTPStatusError as exc:
        return {
            "reachable": False,
            "feed_title": "",
            "feed_format": "unknown",
            "item_count": 0,
            "sample_items": [],
            "error": f"订阅地址返回 HTTP {exc.response.status_code}，无法读取内容。",
        }
    except Exception as exc:  # noqa: BLE001
        logger.warning("RSS feed test failed for %s: %s", cleaned_url, exc)
        return {
            "reachable": False,
            "feed_title": "",
            "feed_format": "unknown",
            "item_count": 0,
            "sample_items": [],
            "error": "无法连接到该订阅地址（网络不可达或连接超时）。",
        }

    items = parsed["items"]
    if parsed["feed_format"] == "unknown" and not items:
        return {
            "reachable": False,
            "feed_title": parsed["feed_title"],
            "feed_format": "unknown",
            "item_count": 0,
            "sample_items": [],
            "error": "未能识别为 RSS 2.0 或 Atom 订阅源格式。",
        }

    sample_items = [
        {
            "title": item["title"],
            "url": item["url"],
            "summary": item["summary"][:200],
            "published_at": item["published_at"].isoformat() if item["published_at"] else None,
        }
        for item in items[:3]
    ]
    return {
        "reachable": True,
        "feed_title": parsed["feed_title"],
        "feed_format": parsed["feed_format"],
        "item_count": len(items),
        "sample_items": sample_items,
        "error": None,
    }
