"""Comprehensive unit tests for Module 1 (Sources · 信息源管理 / 采集层)."""

from __future__ import annotations

from collections.abc import Coroutine, Generator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base
from app.core.models import Material, Source, TopicBriefing, TopicMaterialLink, today_str
from app.core.seed import seed_database
from app.main import app
from app.modules.sources import service
from app.modules.sources.router import router as sources_router
from app.modules.sources.scheduler import compute_source_schedule, sources_scheduler
from app.modules.sources.schemas import ManualMaterialCreate, SourceCreate
from app.modules.sources.web_extractor import (
    extract_webpage,
    parse_feed_document,
    parse_webpage_html,
    validate_outbound_url,
)
from app.modules.sources.web_extractor import test_rss_feed as probe_rss_feed


def _run_coro(coro: Coroutine[Any, Any, Any]) -> Any:
    """Drive an async coroutine that performs no real network I/O synchronously."""
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise AssertionError("Coroutine unexpectedly suspended for real async I/O")


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Yield an isolated, seeded in-memory SQLite SQLAlchemy Session."""
    engine = create_engine("sqlite:///:memory:", future=True)

    @event.listens_for(engine, "connect")
    def _enable_fks(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    SessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionFactory()
    try:
        seed_database(db)
        yield db
    finally:
        # Reset scheduler singleton state cleanly after each test
        sources_scheduler.set_enabled(enabled=False, tick_seconds=300)
        db.close()
        engine.dispose()


def test_url_normalization_strips_tracking_params_fragment_and_sorts_query() -> None:
    url_a = (
        "HTTPS://Example.COM/post/123/?b=2&utm_source=wechat&utm_medium=social"
        "&spm=1001&from=timeline&ref=rss&fbclid=abc&gclid=xyz&igshid=1"
        "&chksm=99&scene=27&mpshare=1&srcid=02&a=1#section-2"
    )
    url_b = "https://example.com/post/123?a=1&b=2"

    assert service._normalize_url(url_a) == url_b
    assert service.compute_url_hash(url_a) == service.compute_url_hash(url_b)
    assert service._normalize_url("https://example.com/article/#top") == "https://example.com/article"
    assert service._normalize_url("") == ""


def test_ssrf_guard_blocks_private_loopback_and_non_http_schemes() -> None:
    blocked_urls = [
        "",
        "file:///etc/passwd",
        "ftp://example.com/feed.xml",
        "javascript:alert(1)",
        "http://127.0.0.1/rss",
        "http://127.0.0.1:8000/api/v1/health",
        "http://localhost/feed",
        "http://sub.localhost/feed",
        "http://localhost./feed",
        "http://mybox.local/feed",
        "http://10.0.0.5/internal",
        "http://172.16.10.2/internal",
        "http://192.168.1.1/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://[::1]/rss",
        "http://0.0.0.0/rss",
        # IPv4-mapped IPv6
        "http://[::ffff:127.0.0.1]/rss",
        "http://[::ffff:169.254.169.254]/latest/meta-data/",
        "http://[::ffff:7f00:1]/rss",
        # RFC 6598 CGNAT & Alibaba Cloud IMDS
        "http://100.64.0.1/feed",
        "http://100.100.100.200/latest/meta-data/",
        # Shorthand, decimal, hex, and octal IPv4 literals
        "http://127.1/rss",
        "http://2130706433/rss",
        "http://0x7f000001/rss",
        "http://0177.0.0.1/rss",
    ]
    for bad in blocked_urls:
        allowed, reason = validate_outbound_url(bad, resolve_dns=False)
        assert allowed is False, f"Expected SSRF guard to block {bad}"
        assert reason

    ok_https, err_https = validate_outbound_url("https://www.ruanyifeng.com/blog/atom.xml")
    assert ok_https is True
    assert err_https == ""

    # Async wrappers must return structured errors without raising or performing network I/O
    extract_res = _run_coro(extract_webpage("http://127.0.0.1:8000/secret"))
    assert extract_res["success"] is False
    assert "SSRF" in (extract_res["error"] or "")

    cgnat_res = _run_coro(extract_webpage("http://100.100.100.200/latest/meta-data/"))
    assert cgnat_res["success"] is False
    assert "SSRF" in (cgnat_res["error"] or "")

    feed_res = _run_coro(probe_rss_feed("file:///etc/passwd"))
    assert feed_res["reachable"] is False
    assert feed_res["feed_format"] == "unknown"
    assert feed_res["error"]


def test_redirect_hop_ssrf_blocked_and_streaming_cap(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.modules.sources import web_extractor

    class _FakeStreamResponse:
        def __init__(
            self,
            *,
            status_code: int = 200,
            headers: dict[str, str] | None = None,
            chunks: list[bytes] | None = None,
        ) -> None:
            self.status_code = status_code
            self.headers = headers or {}
            self.encoding = "utf-8"
            self._chunks = chunks or []
            self.chunks_read = 0

        @property
        def is_redirect(self) -> bool:
            return 300 <= self.status_code < 400

        def raise_for_status(self) -> None:
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

        async def aiter_bytes(self):
            for chunk in self._chunks:
                self.chunks_read += 1
                yield chunk

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args: object) -> bool:
            return False

    class _FakeAsyncClient:
        def __init__(self, responses: list[_FakeStreamResponse]) -> None:
            self._responses = list(responses)
            self.requested_urls: list[str] = []

        def stream(self, _method: str, url: str, headers: dict[str, str] | None = None):
            del headers
            self.requested_urls.append(url)
            return self._responses.pop(0)

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args: object) -> bool:
            return False

    # 1. Redirect hop to loopback IPv4 must be blocked before fetching the redirect target
    for evil_target in (
        "http://127.0.0.1/internal",
        "http://[::ffff:127.0.0.1]/internal",
        "http://100.100.100.200/latest/meta-data/",
    ):
        fake_client = _FakeAsyncClient(
            [_FakeStreamResponse(status_code=302, headers={"location": evil_target})]
        )
        monkeypatch.setattr(
            web_extractor.httpx,
            "AsyncClient",
            lambda _client=fake_client, **_kw: _client,
        )
        monkeypatch.setattr(web_extractor.socket, "getaddrinfo", lambda *_a, **_kw: [])

        res = _run_coro(extract_webpage("https://public.example.com/start"))
        assert res["success"] is False
        assert "SSRF" in (res["error"] or "")
        # Only the initial public URL was requested; redirect target was NEVER fetched
        assert fake_client.requested_urls == ["https://public.example.com/start"]

    # 2. Streaming cap stops reading once MAX_RESPONSE_BYTES is reached
    monkeypatch.setattr(web_extractor, "MAX_RESPONSE_BYTES", 32)
    stream_resp = _FakeStreamResponse(
        status_code=200,
        headers={"content-type": "text/plain"},
        chunks=[b"A" * 20, b"B" * 20, b"C" * 20],
    )
    cap_client = _FakeAsyncClient([stream_resp])
    monkeypatch.setattr(web_extractor.httpx, "AsyncClient", lambda **_kw: cap_client)
    monkeypatch.setattr(web_extractor.socket, "getaddrinfo", lambda *_a, **_kw: [])

    final_url, content_type, body = _run_coro(
        web_extractor._safe_http_get("https://public.example.com/big", accept="text/plain")
    )
    assert final_url == "https://public.example.com/big"
    assert content_type == "text/plain"
    assert len(body) == 32
    assert body == ("A" * 20) + ("B" * 12)
    assert stream_resp.chunks_read == 2


def test_webpage_html_parser_prefers_article_and_strips_boilerplate() -> None:
    sample_html = """<!doctype html>
    <html lang="zh-CN">
      <head>
        <title>Fallback Title - Demo</title>
        <meta property="og:title" content="AI Agent 工作流工程化实践指南" />
        <meta property="og:description" content="详解结构骨架与素材溯源分离的核心方法。" />
        <meta property="og:site_name" content="实战技术周刊" />
        <meta name="keywords" content="工作流,自动化,提示词工程" />
        <style>.hidden { display: none; }</style>
        <script>console.log("should not appear in body");</script>
      </head>
      <body>
        <nav><p>首页 专栏 登录 注册</p></nav>
        <article>
          <h1>AI Agent 工作流工程化实践指南</h1>
          <p>越来越多团队正在采用「模板负责结构、素材负责事实」的流水线替代自由对话 Agent。</p>
          <p>通过 RSS 自动抓取、URL 规范化去重与标题相似度过滤，原始素材池保持极高信噪比。</p>
        </article>
        <footer><p>Copyright 2026 All Rights Reserved</p></footer>
      </body>
    </html>"""

    parsed = parse_webpage_html(sample_html, "https://www.techweekly.example/posts/agent-guide")
    assert parsed["success"] is True
    assert parsed["title"] == "AI Agent 工作流工程化实践指南"
    assert parsed["summary"] == "详解结构骨架与素材溯源分离的核心方法。"
    assert parsed["source_name"] == "实战技术周刊"
    assert "模板负责结构" in parsed["content"]
    assert "RSS 自动抓取" in parsed["content"]
    assert "should not appear" not in parsed["content"]
    assert "Copyright 2026" not in parsed["content"]
    assert "首页 专栏" not in parsed["content"]
    assert "AI" in parsed["suggested_tags"]
    assert "Agent" in parsed["suggested_tags"]

    empty_parsed = parse_webpage_html("<html><body><script>1+1</script></body></html>", "https://a.com")
    assert empty_parsed["success"] is False
    assert empty_parsed["error"]


def test_parse_feed_document_rss_and_atom() -> None:
    rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <title>AI 实战观察 RSS</title>
        <item>
          <title>多智能体流水线提效复盘</title>
          <link>https://example.org/p1?utm_source=rss</link>
          <description>&lt;p&gt;把人工精修压缩到 25 分钟。&lt;/p&gt;</description>
          <pubDate>Tue, 02 Dec 2026 08:00:00 GMT</pubDate>
          <category>工作流</category>
        </item>
      </channel>
    </rss>"""
    rss_doc = parse_feed_document(rss_xml)
    assert rss_doc["feed_format"] == "rss"
    assert rss_doc["feed_title"] == "AI 实战观察 RSS"
    assert len(rss_doc["items"]) == 1
    assert rss_doc["items"][0]["summary"] == "把人工精修压缩到 25 分钟。"
    assert rss_doc["items"][0]["tags"] == ["工作流"]

    atom_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <title>开源效率周刊 Atom</title>
      <entry>
        <title>轻量 SQLite 采集架构回潮</title>
        <link rel="alternate" href="https://example.org/atom-1" />
        <summary>零重型依赖，开箱即用。</summary>
        <updated>2026-12-02T10:00:00Z</updated>
        <category term="开源" />
      </entry>
    </feed>"""
    atom_doc = parse_feed_document(atom_xml)
    assert atom_doc["feed_format"] == "atom"
    assert atom_doc["feed_title"] == "开源效率周刊 Atom"
    assert len(atom_doc["items"]) == 1
    assert atom_doc["items"][0]["url"] == "https://example.org/atom-1"
    assert atom_doc["items"][0]["tags"] == ["开源"]


def test_dedup_distinguishes_url_tracking_params_and_title_similarity(db_session: Session) -> None:
    # 1. Insert original manual material
    first = _run_coro(
        service.create_manual_material(
            db_session,
            ManualMaterialCreate(
                title="如何用模板骨皮分离跑通每周五篇公众号更新",
                url="https://example.org/articles/skeleton-guide?id=42",
                content="原创实战正文：先抽骨架再绑本 IP 语气，配合事实溯源大幅减少改稿耗时。",
                tags=["工作流", "实战案例"],
                create_topic_directly=False,
            ),
        )
    )
    assert first["deduplicated"] is False
    assert first["dedup_reason"] is None
    assert first["dedup_similarity"] is None
    assert first["matched_title"] is None

    # 2. Same canonical URL with tracking params & fragment -> url dedup
    dup_url = _run_coro(
        service.create_manual_material(
            db_session,
            ManualMaterialCreate(
                title="完全不同的标题用来验证 URL 去重优先级",
                url="https://EXAMPLE.org/articles/skeleton-guide/?utm_source=mp&scene=27&id=42#top",
                content="另一段正文内容",
                create_topic_directly=False,
            ),
        )
    )
    assert dup_url["deduplicated"] is True
    assert dup_url["dedup_reason"] == "url"
    assert dup_url["dedup_similarity"] is None
    assert dup_url["matched_title"] == "如何用模板骨皮分离跑通每周五篇公众号更新"
    assert dup_url["material"]["id"] == first["material"]["id"]

    # 3. Different URL + >=0.85 similar title -> title_similarity dedup
    dup_title = _run_coro(
        service.create_manual_material(
            db_session,
            ManualMaterialCreate(
                title="如何用模板骨皮分离跑通每周五篇公众号更新！",
                url="https://other-mirror.example/repost/999",
                content="转载正文",
                create_topic_directly=False,
            ),
        )
    )
    assert dup_title["deduplicated"] is True
    assert dup_title["dedup_reason"] == "title_similarity"
    assert dup_title["dedup_similarity"] is not None
    assert dup_title["dedup_similarity"] >= 0.85
    assert dup_title["matched_title"] == "如何用模板骨皮分离跑通每周五篇公众号更新"

    # 4. Blank content with SSRF-blocked URL falls back to readable placeholder cleanly
    url_only = _run_coro(
        service.create_manual_material(
            db_session,
            ManualMaterialCreate(
                title="仅贴链接兜底素材",
                url="http://127.0.0.1/blocked-article",
                content="",
                create_topic_directly=False,
            ),
        )
    )
    assert url_only["deduplicated"] is False
    assert "原网页链接" in url_only["material"]["content"]

    # Validation: both content and url empty must raise ValidationError
    with pytest.raises(ValidationError):
        ManualMaterialCreate(title="空正文无链接", url="", content="")


def test_source_material_counts_filtering_sorting_and_fetch_due(db_session: Session) -> None:
    now = datetime.now(UTC)

    # Mark all existing seeded RSS sources as recently fetched so none are due
    for src in db_session.query(Source).all():
        src.last_fetched_at = now - timedelta(minutes=10)
        src.fetch_interval_minutes = 360
    db_session.commit()

    # Add 1 due RSS source (never fetched) and 1 not-due RSS source
    due_src = service.create_source(
        db_session,
        SourceCreate(
            name="到期测试源 Alpha",
            source_type="rss",
            url="mock://due-source-test",
            fetch_interval_minutes=60,
            tags=["独家标签XYZ", "Agent"],
            weight=10,
            is_active=True,
        ),
    )
    assert due_src["is_due"] is True
    assert due_src["material_count"] == 0

    fresh_src = service.create_source(
        db_session,
        SourceCreate(
            name="未到期测试源 Beta",
            source_type="rss",
            url="mock://fresh-source-test",
            fetch_interval_minutes=360,
            tags=["工作流"],
            weight=2,
            is_active=True,
        ),
    )
    fresh_orm = db_session.get(Source, fresh_src["id"])
    assert fresh_orm is not None
    fresh_orm.last_fetched_at = now - timedelta(minutes=5)
    db_session.commit()

    assert compute_source_schedule(fresh_orm, now)[1] is False

    # Filter & sort tests on list_sources
    by_tag = service.list_sources(db_session, q="独家标签XYZ")
    assert len(by_tag) == 1 and by_tag[0]["id"] == due_src["id"]

    by_weight = service.list_sources(db_session, source_type="rss", is_active=True, sort_by="weight")
    assert by_weight[0]["id"] == due_src["id"]
    weights = [item["weight"] for item in by_weight]
    assert weights == sorted(weights, reverse=True)

    by_manual = service.list_sources(db_session, source_type="manual")
    assert len(by_manual) >= 1
    assert all(item["source_type"] == "manual" and item["is_due"] is False for item in by_manual)

    # Scheduler status should report exactly 1 due source
    status_before = service.get_scheduler_status(db_session)
    assert status_before["due_sources_count"] == 1

    # fetch_due_sources fetches ONLY the 1 due source
    due_res = _run_coro(service.fetch_due_sources(db_session))
    assert due_res["due_count"] == 1
    assert due_res["sources_processed"] == 1
    assert due_res["inserted_count"] == 2
    assert due_res["url_dedup_count"] == 0
    assert due_res["title_dedup_count"] == 0
    assert due_res["fetch_mode"] == "fallback"

    # material_count updated via SQL aggregation & source is no longer due
    reloaded = service.list_sources(db_session, q="到期测试源 Alpha")
    assert len(reloaded) == 1
    assert reloaded[0]["material_count"] == 2
    assert reloaded[0]["is_due"] is False
    assert reloaded[0]["next_fetch_at"] is not None

    # Second fetch on the same source reports structured url dedup details
    second_fetch = _run_coro(service.fetch_source(db_session, due_src["id"]))
    assert second_fetch["inserted_count"] == 0
    assert second_fetch["url_dedup_count"] == 2
    assert second_fetch["title_dedup_count"] == 0
    assert len(second_fetch["dedup_details"]) == 2
    assert second_fetch["dedup_details"][0]["reason"] == "url"
    assert second_fetch["dedup_details"][0]["matched_title"]

    # Calling fetch_due_sources again finds 0 due sources
    due_again = _run_coro(service.fetch_due_sources(db_session))
    assert due_again["due_count"] == 0
    assert due_again["sources_processed"] == 0


def test_list_materials_filters_delete_and_to_topic(db_session: Session) -> None:
    now = datetime.now(UTC)

    # Create an old material (> 72h ago) and a recent manual material with a unique tag
    old_mat = Material(
        source_id=None,
        title="旧素材归档记录",
        url="https://example.org/old-material",
        summary="旧摘要",
        content="旧正文",
        source_name="历史源",
        tags=["历史归档"],
        published_at=now - timedelta(hours=96),
        fetched_at=now - timedelta(hours=96),
        url_hash=service.compute_url_hash("https://example.org/old-material"),
        title_fingerprint=service.compute_title_fingerprint("旧素材归档记录"),
        is_manual=False,
        created_at=now - timedelta(hours=96),
    )
    recent_manual = Material(
        source_id=None,
        title="今日手动重点线索",
        url="https://example.org/recent-manual-lead",
        summary="摘要不含特定词",
        content="正文也不含特定词",
        source_name="手动录入",
        tags=["TagSearchMagic", "AI"],
        published_at=now - timedelta(hours=1),
        fetched_at=now - timedelta(hours=1),
        url_hash=service.compute_url_hash("https://example.org/recent-manual-lead"),
        title_fingerprint=service.compute_title_fingerprint("今日手动重点线索"),
        is_manual=True,
        created_at=now - timedelta(hours=1),
    )
    db_session.add_all([old_mat, recent_manual])
    db_session.commit()
    db_session.refresh(old_mat)
    db_session.refresh(recent_manual)

    # q search must match Material.tags even when keyword is absent from title/summary/content
    by_q_tag = service.list_materials(db_session, q="tagsearchmagic")
    assert len(by_q_tag) == 1
    assert by_q_tag[0]["id"] == recent_manual.id

    # Exact tag filter (case-insensitive)
    by_tag = service.list_materials(db_session, tag="TAGSEARCHMAGIC")
    assert len(by_tag) == 1 and by_tag[0]["id"] == recent_manual.id

    # Hours filter excludes 96h-old material but includes 1h-old material
    recent_24h = service.list_materials(db_session, hours=24)
    recent_ids = {m["id"] for m in recent_24h}
    assert recent_manual.id in recent_ids
    assert old_mat.id not in recent_ids

    # only_manual filter
    manual_only = service.list_materials(db_session, only_manual=True)
    assert all(m["is_manual"] is True for m in manual_only)
    assert any(m["id"] == recent_manual.id for m in manual_only)

    # material_to_topic converts pool item into a jump-queue manual TopicBriefing
    to_topic = service.material_to_topic(db_session, recent_manual.id)
    assert to_topic["material_id"] == recent_manual.id
    assert to_topic["title"] == "今日手动重点线索"
    created_topic = db_session.get(TopicBriefing, to_topic["topic_id"])
    assert created_topic is not None
    assert created_topic.is_manual is True
    assert created_topic.status == "selected"
    assert created_topic.briefing_date == today_str()

    link = (
        db_session.query(TopicMaterialLink)
        .filter_by(topic_id=created_topic.id, material_id=recent_manual.id)
        .first()
    )
    assert link is not None

    # delete_material removes material and updates affected topic's source_count
    deleted = service.delete_material(db_session, recent_manual.id)
    assert deleted == {"deleted": True, "id": recent_manual.id}
    assert db_session.get(Material, recent_manual.id) is None
    db_session.refresh(created_topic)
    assert created_topic.source_count == 0

    with pytest.raises(HTTPException) as exc_info:
        service.delete_material(db_session, recent_manual.id)
    assert exc_info.value.status_code == 404


def test_scheduler_status_toggle_and_router_route_order(db_session: Session) -> None:
    st0 = service.get_scheduler_status(db_session)
    assert st0["enabled"] is False
    assert st0["tick_seconds"] == 300

    st1 = service.toggle_scheduler(db_session, enabled=True, tick_seconds=900)
    assert st1["enabled"] is True
    assert st1["tick_seconds"] == 900

    st2 = service.toggle_scheduler(db_session, enabled=False)
    assert st2["enabled"] is False
    assert st2["tick_seconds"] == 900

    # Verify all new static routes are registered BEFORE /{source_id} and exported in OpenAPI
    route_paths = [getattr(r, "path", "") for r in sources_router.routes]
    dynamic_idx = route_paths.index("/{source_id}")
    for static_path in (
        "/test-feed",
        "/fetch-all",
        "/fetch-due",
        "/scheduler/status",
        "/scheduler/toggle",
        "/materials",
        "/materials/parse-url",
        "/materials/manual",
        "/materials/{material_id}",
        "/materials/{material_id}/to-topic",
    ):
        assert static_path in route_paths
        assert route_paths.index(static_path) < dynamic_idx

    openapi_paths = app.openapi()["paths"]
    assert "/api/v1/sources/test-feed" in openapi_paths
    assert "/api/v1/sources/fetch-due" in openapi_paths
    assert "/api/v1/sources/scheduler/status" in openapi_paths
    assert "/api/v1/sources/scheduler/toggle" in openapi_paths
    assert "/api/v1/sources/materials/parse-url" in openapi_paths
    assert "/api/v1/sources/materials/{material_id}" in openapi_paths
    assert "/api/v1/sources/materials/{material_id}/to-topic" in openapi_paths
