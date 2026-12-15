#!/usr/bin/env python3
"""
Niche Startup & Project Web Crawler for Migireh? (میگیره؟)
----------------------------------------------------------
Supports:
  --mode english  : Crawls niche micro-SaaS, dev-tools & AI startups from Hacker News
                    Show HN (plus user comments), GitHub repositories, YC Open Directory,
                    and live product landing pages.
  --mode persian  : Crawls real Iranian apps, startups & user reviews from Cafebazaar's
                    Search/Details/Review APIs, Digiato startup posts, and live websites.
  --mode both     : Runs both modes sequentially.

Extracts structured fields + 768-dim L2-normalized Gemini embeddings matching
src/server/gemini.ts and inserts new projects (and scraped user complaints)
into PostgreSQL (Neon / Cloud SQL).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import re
import time
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import quote_plus, urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
}

DEFAULT_ENGLISH_QUERIES = [
    "clinic",
    "invoice",
    "saas",
    "scheduling",
    "legal",
    "crm",
    "whatsapp",
    "ai",
]

DEFAULT_PERSIAN_QUERIES = [
    "نوبت دهی",
    "کلینیک",
    "حسابداری",
    "فروشگاه",
    "آموزش زبان",
    "اقامتگاه",
    "هوش مصنوعی",
    "خدمات منزل",
]

EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-2")
EXTRACTION_MODEL = os.getenv("GEMINI_CRAWLER_MODEL", "gemini-3.5-flash-lite")
EMBEDDING_DIMENSIONS = 768
DEFAULT_DELAY_SECONDS = 4.2
_LAST_GEMINI_CALL_AT = 0.0


def wait_for_rpm_slot(delay_seconds: float) -> None:
    """Sleep if needed so consecutive Gemini requests respect the configured RPM delay."""
    global _LAST_GEMINI_CALL_AT
    if delay_seconds > 0 and _LAST_GEMINI_CALL_AT > 0:
        elapsed = time.monotonic() - _LAST_GEMINI_CALL_AT
        if elapsed < delay_seconds:
            time.sleep(delay_seconds - elapsed)
    _LAST_GEMINI_CALL_AT = time.monotonic()


def call_gemini_with_retry(fn, delay_seconds: float, max_retries: int = 3):
    """Execute a Gemini SDK call with RPM pacing and exponential backoff on 429/503 overload errors."""
    for attempt in range(max_retries + 1):
        wait_for_rpm_slot(delay_seconds)
        try:
            return fn()
        except Exception as exc:
            msg = str(exc).upper()
            is_retryable = any(
                token in msg
                for token in (
                    "429",
                    "RESOURCE_EXHAUSTED",
                    "QUOTA",
                    "503",
                    "UNAVAILABLE",
                    "HIGH DEMAND",
                    "HIGH USAGE",
                    "OVERLOADED",
                )
            )
            if is_retryable and attempt < max_retries:
                backoff = min(65.0, max(12.0, delay_seconds * 4.0) * (attempt + 1))
                print(f"[Retry] Transient capacity/rate-limit error, sleeping {backoff:.1f}s...")
                time.sleep(backoff)
                continue
            raise


@dataclass
class RawCandidate:
    source: str
    market_origin: str  # "iranian" | "global"
    title: str
    url: str
    snippet: str
    comments: list[str] = field(default_factory=list)


def l2_normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0:
        return vec
    return [v / norm for v in vec]


def clean_html_text(raw_html: str) -> str:
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "html.parser")
    return re.sub(r"\s+", " ", soup.get_text(" ", strip=True))


def fetch_html_with_final_url(url: str, timeout: int = 10) -> tuple[str, str, str]:
    """Fetch a live webpage, follow redirects, and return (final_url, meta_title, clean_body_text)."""
    if not url or not url.startswith("http"):
        return url, "", ""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout, allow_redirects=True)
        final_url = resp.url or url
        if resp.status_code >= 400 or "text/html" not in resp.headers.get("Content-Type", ""):
            return final_url, "", ""
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg"]):
            tag.decompose()

        title = soup.title.string.strip() if soup.title and soup.title.string else ""
        meta_desc = ""
        for attr in ({"name": "description"}, {"property": "og:description"}):
            tag = soup.find("meta", attrs=attr)
            if tag and tag.get("content"):
                meta_desc = str(tag["content"]).strip()
                break

        headings = " | ".join(
            h.get_text(" ", strip=True)
            for h in soup.find_all(["h1", "h2"])[:6]
            if h.get_text(strip=True)
        )
        paragraphs = " ".join(
            p.get_text(" ", strip=True)
            for p in soup.find_all(["p", "li"])[:18]
            if len(p.get_text(strip=True)) > 20
        )
        combined = f"Title: {title}\nMeta: {meta_desc}\nHeadings: {headings}\nBody: {paragraphs}"
        return final_url, title, re.sub(r"\s+", " ", combined)[:3200]
    except Exception:
        return url, "", ""


def fetch_html_context(url: str, timeout: int = 10) -> tuple[str, str]:
    """Fetch a live webpage and return (meta_title, clean_body_text)."""
    _, title, body = fetch_html_with_final_url(url, timeout=timeout)
    return title, body


# ---------------------------------------------------------------------------
# ENGLISH MODE DISCOVERY SOURCES
# ---------------------------------------------------------------------------

def crawl_hacker_news_show_hn(query: str, per_query: int = 10) -> list[RawCandidate]:
    """Discover real niche projects from Show HN via Algolia's public API + live homepage."""
    candidates: list[RawCandidate] = []
    api_url = (
        f"https://hn.algolia.com/api/v1/search?tags=show_hn"
        f"&query={quote_plus(query)}&hitsPerPage={per_query}"
    )
    try:
        resp = requests.get(api_url, headers=HEADERS, timeout=12)
        resp.raise_for_status()
        hits = resp.json().get("hits", [])
        print(f"[EN][HN] Query '{query}' -> {len(hits)} hits")
    except Exception as exc:
        print(f"[EN][HN] Failed for '{query}': {exc}")
        return candidates

    for hit in hits:
        url = hit.get("url") or ""
        title = (hit.get("title") or "").replace("Show HN:", "").strip()
        object_id = hit.get("objectID")
        if not url or not title or "news.ycombinator.com" in url:
            continue

        comments: list[str] = []
        if object_id:
            try:
                item_resp = requests.get(
                    f"https://hn.algolia.com/api/v1/items/{object_id}",
                    headers=HEADERS,
                    timeout=8,
                )
                if item_resp.ok:
                    for child in item_resp.json().get("children", [])[:8]:
                        clean_text = clean_html_text(child.get("text") or "")
                        if len(clean_text) > 35:
                            comments.append(clean_text[:450])
            except Exception:
                pass

        _, page_text = fetch_html_context(url)
        story_text = clean_html_text(hit.get("story_text") or "")
        snippet = page_text or story_text or title

        candidates.append(
            RawCandidate(
                source="Hacker News Show HN",
                market_origin="global",
                title=title,
                url=url,
                snippet=snippet[:3500],
                comments=comments,
            )
        )
        time.sleep(0.25)

    return candidates


def crawl_yc_directory(query: str, per_query: int = 8) -> list[RawCandidate]:
    """Discover real startups (including inactive/acquired) matching query from YC OSS directory."""
    candidates: list[RawCandidate] = []
    try:
        resp = requests.get(
            "https://yc-oss.github.io/api/companies/all.json",
            headers=HEADERS,
            timeout=15,
        )
        resp.raise_for_status()
        all_companies = resp.json()
    except Exception as exc:
        print(f"[EN][YC] Failed to fetch directory: {exc}")
        return candidates

    terms = [t.lower() for t in query.split() if len(t) >= 2]
    matches = []
    for comp in all_companies:
        haystack = " ".join(
            [
                str(comp.get("name") or ""),
                str(comp.get("one_liner") or ""),
                str(comp.get("long_description") or ""),
                " ".join(comp.get("tags") or []),
                str(comp.get("industry") or ""),
            ]
        ).lower()
        if all(t in haystack for t in terms):
            matches.append(comp)
        if len(matches) >= per_query:
            break

    print(f"[EN][YC] Query '{query}' -> {len(matches)} matches")
    for comp in matches:
        website = comp.get("website") or ""
        status = comp.get("status") or "Active"
        snippet = (
            f"Name: {comp.get('name')}\n"
            f"Status: {status}\n"
            f"Batch: {comp.get('batch')}\n"
            f"Stage: {comp.get('stage')}\n"
            f"One-liner: {comp.get('one_liner')}\n"
            f"Description: {comp.get('long_description')}\n"
            f"Tags: {', '.join(comp.get('tags') or [])}"
        )
        candidates.append(
            RawCandidate(
                source="Y Combinator Directory",
                market_origin="global",
                title=str(comp.get("name") or ""),
                url=website or f"https://www.ycombinator.com/companies/{comp.get('slug', '')}",
                snippet=snippet[:3500],
            )
        )
    return candidates


def crawl_github_niche_tools(query: str, per_query: int = 6) -> list[RawCandidate]:
    """Discover open-source / commercial-OSS niche SaaS tools via GitHub search."""
    candidates: list[RawCandidate] = []
    api_url = (
        f"https://api.github.com/search/repositories?q={quote_plus(query)}+stars:>80"
        f"&sort=stars&order=desc&per_page={per_query}"
    )
    headers = {**HEADERS, "Accept": "application/vnd.github+json"}
    if os.getenv("GITHUB_TOKEN"):
        headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"

    try:
        resp = requests.get(api_url, headers=headers, timeout=12)
        if not resp.ok:
            print(f"[EN][GitHub] HTTP {resp.status_code} for '{query}'")
            return candidates
        items = resp.json().get("items", [])
        print(f"[EN][GitHub] Query '{query}' -> {len(items)} repos")
    except Exception as exc:
        print(f"[EN][GitHub] Failed for '{query}': {exc}")
        return candidates

    for repo in items:
        homepage = (repo.get("homepage") or "").strip()
        target_url = homepage if homepage.startswith("http") else repo.get("html_url", "")
        if not target_url:
            continue
        desc = repo.get("description") or ""
        topics = ", ".join(repo.get("topics") or [])
        _, page_text = fetch_html_context(target_url) if homepage.startswith("http") else ("", "")
        snippet = f"Repo: {repo.get('full_name')}. Desc: {desc}. Topics: {topics}. {page_text}"
        candidates.append(
            RawCandidate(
                source="GitHub Product",
                market_origin="global",
                title=repo.get("name", ""),
                url=target_url,
                snippet=snippet[:3500],
            )
        )
        time.sleep(0.2)

    return candidates


# ---------------------------------------------------------------------------
# PERSIAN MODE DISCOVERY SOURCES
# ---------------------------------------------------------------------------

def crawl_cafebazaar_api(query: str, per_query: int = 10) -> list[RawCandidate]:
    """Discover real Iranian apps, descriptions, homepages & user reviews via Cafebazaar's JSON API."""
    candidates: list[RawCandidate] = []
    api_headers = {**HEADERS, "Content-Type": "application/json"}
    props = {
        "language": 2,
        "clientID": "web",
        "deviceID": "web",
        "clientVersion": "1.0",
    }

    try:
        search_resp = requests.post(
            "https://api.cafebazaar.ir/rest-v1/process/SearchBodyV2Request",
            headers=api_headers,
            json={
                "properties": props,
                "singleRequest": {
                    "searchRequest": {
                        "query": query,
                        "offset": 0,
                        "entityType": "APP",
                    }
                },
            },
            timeout=12,
        )
        search_resp.raise_for_status()
        rows = (
            search_resp.json()
            .get("singleReply", {})
            .get("searchReply", {})
            .get("resultRows", [])
        )
        raw_apps = [r["app"] for r in rows if isinstance(r, dict) and r.get("app")]
        game_cats = (
            "kids", "puzzle", "simulation", "action", "arcade", "casual",
            "adventure", "racing", "strategy", "role playing", "card",
            "board", "casino", "trivia", "word", "sports",
            "بازی", "کودک", "معمایی", "اکشن", "امتیازی", "شبیه", "مسابقه", "استراتژی", "کلمات", "تفننی",
        )
        apps = [
            a for a in raw_apps
            if not str(a.get("name") or "").startswith("بازی ")
            and not any(tok in str(a.get("category") or "").lower() for tok in game_cats)
        ]
        print(f"[FA][Cafebazaar] Query '{query}' -> {len(apps)} non-game apps (out of {len(raw_apps)})")
    except Exception as exc:
        print(f"[FA][Cafebazaar] Search failed for '{query}': {exc}")
        return candidates

    for app in apps[:per_query]:
        pkg = app.get("packageName")
        if not pkg:
            continue

        title = app.get("name") or pkg
        short_desc = app.get("shortDescription") or ""
        full_desc = ""
        homepage = ""
        rate = app.get("rate")
        installs = f"{app.get('installCountVerbose', '')}{app.get('installCountVerboseLabel', '')}"
        category = app.get("category") or ""
        price_str = app.get("priceString") or ""

        # Fetch full Persian description + homepage URL
        try:
            det_resp = requests.post(
                "https://api.cafebazaar.ir/rest-v1/process/AppDetailsV2Request",
                headers=api_headers,
                json={
                    "properties": props,
                    "singleRequest": {"appDetailsV2Request": {"packageName": pkg}},
                },
                timeout=10,
            )
            if det_resp.ok:
                meta = (
                    det_resp.json()
                    .get("singleReply", {})
                    .get("appDetailsV2Reply", {})
                    .get("meta", {})
                )
                if meta.get("name"):
                    title = meta["name"]
                if meta.get("shortDescription"):
                    short_desc = meta["shortDescription"]
                full_desc = clean_html_text(meta.get("description") or "")
                homepage = meta.get("homepageUrl") or ""
        except Exception:
            pass

        # Fetch genuine Persian user reviews/complaints
        comments: list[str] = []
        try:
            rev_resp = requests.post(
                "https://api.cafebazaar.ir/rest-v1/process/ReviewRequest",
                headers=api_headers,
                json={
                    "properties": props,
                    "singleRequest": {
                        "reviewRequest": {"packageName": pkg, "start": 0, "end": 8}
                    },
                },
                timeout=10,
            )
            if rev_resp.ok:
                reviews = (
                    rev_resp.json()
                    .get("singleReply", {})
                    .get("reviewReply", {})
                    .get("reviews", [])
                )
                for rev in reviews:
                    c_text = str(rev.get("comment") or "").strip()
                    if len(c_text) >= 20:
                        comments.append(c_text[:450])
        except Exception:
            pass

        snippet = (
            f"App: {title}\n"
            f"Package: {pkg}\n"
            f"Category: {category}\n"
            f"Rating: {rate}/5 | Installs: {installs} | Price: {price_str}\n"
            f"Homepage: {homepage}\n"
            f"Summary: {short_desc}\n"
            f"Description: {full_desc}"
        )

        candidates.append(
            RawCandidate(
                source="Cafebazaar",
                market_origin="iranian",
                title=title,
                url=homepage or f"https://cafebazaar.ir/app/{pkg}",
                snippet=snippet[:3500],
                comments=comments,
            )
        )
        time.sleep(0.3)

    return candidates


def crawl_digiato_startups(query: str, per_query: int = 5) -> list[RawCandidate]:
    """Discover Iranian startup spotlights from Digiato's public WordPress JSON API."""
    candidates: list[RawCandidate] = []
    api_url = (
        f"https://digiato.com/wp-json/wp/v2/posts"
        f"?search={quote_plus(query)}&per_page={per_query}"
    )
    try:
        resp = requests.get(api_url, headers=HEADERS, timeout=12)
        if not resp.ok:
            return candidates
        posts = resp.json()
        print(f"[FA][Digiato] Query '{query}' -> {len(posts)} articles")
    except Exception as exc:
        print(f"[FA][Digiato] Failed for '{query}': {exc}")
        return candidates

    for post in posts:
        title = clean_html_text((post.get("title") or {}).get("rendered", ""))
        link = post.get("link") or ""
        excerpt = clean_html_text((post.get("excerpt") or {}).get("rendered", ""))
        content = clean_html_text((post.get("content") or {}).get("rendered", ""))
        if not title or not link:
            continue
        candidates.append(
            RawCandidate(
                source="Digiato",
                market_origin="iranian",
                title=title,
                url=link,
                snippet=f"Article: {title}\n{excerpt}\n{content}"[:3500],
            )
        )

    return candidates


def crawl_custom_urls(urls_file: str, market_origin: str) -> list[RawCandidate]:
    """Crawl any user-supplied list of niche project URLs (one URL per line)."""
    candidates: list[RawCandidate] = []
    with open(urls_file, "r", encoding="utf-8") as f:
        urls = [line.strip() for line in f if line.strip() and not line.strip().startswith("#")]

    for url in urls:
        title, body_text = fetch_html_context(url)
        fallback_name = urlparse(url).netloc.replace("www.", "")
        candidates.append(
            RawCandidate(
                source="Custom URL",
                market_origin=market_origin,
                title=title.split("|")[0].split("-")[0].strip() or fallback_name,
                url=url,
                snippet=body_text or fallback_name,
            )
        )
        time.sleep(0.3)
    return candidates


GOOGLE_SKIP_DOMAINS = (
    "google.com",
    "youtube.com",
    "youtu.be",
    "wikipedia.org",
    "instagram.com",
    "t.me",
    "telegram.me",
    "aparat.com",
    "linkedin.com",
    "facebook.com",
    "x.com",
    "twitter.com",
)


def crawl_google_search_grounding(
    ai: genai.Client,
    query: str,
    market_origin: str,
    per_query: int = 5,
    model_name: str = EXTRACTION_MODEL,
    delay_seconds: float = DEFAULT_DELAY_SECONDS,
) -> list[RawCandidate]:
    """Discover real niche product websites via Gemini's Google Search grounding tool."""
    candidates: list[RawCandidate] = []
    if market_origin == "iranian":
        search_prompt = (
            f"Search Google for real Iranian startups, SaaS web apps, online platforms, "
            f"or utility apps in Iran related to: '{query}'. "
            f"List up to {per_query} distinct real product names and their official websites."
        )
    else:
        search_prompt = (
            f"Search Google for real niche SaaS products, micro-SaaS tools, or startups "
            f"related to: '{query}'. "
            f"List up to {per_query} distinct real product names and their official websites."
        )

    try:
        resp = call_gemini_with_retry(
            lambda: ai.models.generate_content(
                model=model_name,
                contents=search_prompt,
                config=types.GenerateContentConfig(
                    tools=[types.Tool(google_search=types.GoogleSearch())],
                ),
            ),
            delay_seconds=delay_seconds,
        )
    except Exception as exc:
        tag = "FA" if market_origin == "iranian" else "EN"
        print(f"[{tag}][Google] Failed for '{query}': {exc}")
        return candidates

    raw_links: list[tuple[str, str]] = []
    seen_raw: set[str] = set()

    # 1. Extract verified grounding chunks returned by Google Search
    cand0 = (resp.candidates or [None])[0]
    grounding_meta = getattr(cand0, "grounding_metadata", None) if cand0 else None
    chunks = getattr(grounding_meta, "grounding_chunks", None) or []
    for ch in chunks:
        web = getattr(ch, "web", None)
        uri = getattr(web, "uri", None) or ""
        title = getattr(web, "title", None) or ""
        if uri.startswith("http") and uri not in seen_raw:
            seen_raw.add(uri)
            raw_links.append((uri, title))

    # 2. Also collect any direct product URLs mentioned in the grounded text
    for match in re.findall(r"https?://[^\s\)\]\">,'`]+", resp.text or ""):
        cleaned = match.rstrip(".,;:!?")
        if cleaned not in seen_raw:
            seen_raw.add(cleaned)
            raw_links.append((cleaned, ""))

    fetched_count = 0
    for raw_url, chunk_title in raw_links:
        if fetched_count >= per_query:
            break
        final_url, page_title, body_text = fetch_html_with_final_url(raw_url)
        domain = urlparse(final_url).netloc.lower().replace("www.", "")
        if not domain or any(skip in domain for skip in GOOGLE_SKIP_DOMAINS):
            continue
        if "vertexaisearch.cloud.google.com" in domain:
            continue

        clean_title = (
            (page_title.split("|")[0].split("-")[0].strip() if page_title else "")
            or chunk_title.strip()
            or domain
        )
        snippet = body_text or f"Discovered via Google Search for '{query}': {clean_title} ({final_url})"
        candidates.append(
            RawCandidate(
                source="Google Search",
                market_origin=market_origin,
                title=clean_title[:120],
                url=final_url,
                snippet=snippet[:3500],
            )
        )
        fetched_count += 1
        time.sleep(0.25)

    tag = "FA" if market_origin == "iranian" else "EN"
    print(f"[{tag}][Google] Query '{query}' -> {len(candidates)} sites")
    return candidates


# ---------------------------------------------------------------------------
# GEMINI STRUCTURING + 768-DIM EMBEDDING + POSTGRES UPSERT
# ---------------------------------------------------------------------------

def structure_candidate_with_gemini(
    ai: genai.Client,
    candidate: RawCandidate,
    model_name: str = EXTRACTION_MODEL,
    delay_seconds: float = DEFAULT_DELAY_SECONDS,
) -> dict[str, Any] | None:
    """Use Gemini to validate that the page is a real software/startup product and extract schema JSON."""
    prompt = f"""
You are curating a startup & product market validation database.
Analyze this crawled web entry and determine if it is a REAL software product, SaaS, utility mobile app, marketplace, or tech startup (reject casual kids/arcade/simulation games like 'بازی ...', generic news articles unless spotlighting a named Iranian startup, tutorials, or spam).

Source: {candidate.source}
Market Origin: {candidate.market_origin}
Title: {candidate.title}
URL: {candidate.url}
Scraped Text:
\"\"\"
{candidate.snippet}
\"\"\"
User Comments/Reviews (if any):
{json.dumps(candidate.comments[:6], ensure_ascii=False)}

Return strict JSON matching:
{{
  "is_valid_product": boolean,
  "name": "Clean concise brand/product name (max 80 chars). For Iranian products use clear brand name e.g. 'دکترتو (Doctoreto)'.",
  "tagline": "1 crisp factual sentence explaining what the product does (Persian if market_origin=='iranian' and source text is Persian, otherwise English).",
  "keywords": ["8 to 12 distinct lowercase ENGLISH SEO-style keywords describing the core idea, workflow, user behavior, and niche intent"],
  "category_tags": ["3 to 4 concise English category tags"],
  "business_model": "One of: B2B, B2C, B2B2C, Marketplace, Hardware/IoT, Other",
  "pricing_tiers": [{{"tier": "Free/Starter/Pro/Commission", "price_monthly": "e.g. 0 or 29 or '10% commission'", "notes": "brief detail"}}],
  "funding_stage": "e.g. Bootstrapped, Seed, Series A, Acquired, Shutdown, Unknown",
  "estimated_revenue_arr": "null or factual estimate only if stated/known, otherwise null",
  "status": "Active | Acquired | Shutdown",
  "failure_reason": "null unless shutdown or acquired due to struggle",
  "extracted_sentiments": [
    {{
      "pain_category": "e.g. Pricing Friction, UX Complexity, Performance, Support Delay, Missing Integration, Trust/Moderation",
      "pain_point_summary": "concise 1-sentence summary",
      "raw_quote": "verbatim or tightly grounded user complaint from comments/reviews above (ONLY if real negative feedback/complaints exist above; never invent quotes!)"
    }}
  ]
}}
"""
    try:
        resp = call_gemini_with_retry(
            lambda: ai.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            ),
            delay_seconds=delay_seconds,
        )
        data = json.loads((resp.text or "{}").strip())
        if not data.get("is_valid_product"):
            return None
        if not data.get("name") or not data.get("tagline"):
            return None
        keywords = [str(k).strip().lower() for k in (data.get("keywords") or []) if str(k).strip()]
        if len(keywords) < 4:
            return None
        data["keywords"] = keywords[:12]
        data["market_origin"] = candidate.market_origin
        return data
    except Exception as exc:
        print(f"[Gemini Extract] Skipped '{candidate.title}': {exc}")
        return None


def compute_embedding(
    ai: genai.Client, text: str, delay_seconds: float = DEFAULT_DELAY_SECONDS
) -> list[float]:
    res = call_gemini_with_retry(
        lambda: ai.models.embed_content(
            model=EMBEDDING_MODEL,
            contents=text.strip()[:4000],
            config=types.EmbedContentConfig(output_dimensionality=EMBEDDING_DIMENSIONS),
        ),
        delay_seconds=delay_seconds,
    )
    values = res.embeddings[0].values
    return l2_normalize(list(values))


def get_pg_connection() -> psycopg.Connection:
    host = os.environ["SQL_HOST"]
    port = int(os.getenv("SQL_PORT", "5432"))
    dbname = os.environ["SQL_DB_NAME"]
    user = os.environ["SQL_USER"]
    password = os.environ["SQL_PASSWORD"]
    sslmode = "require" if os.getenv("SQL_SSL", "").lower() == "true" else "prefer"
    return psycopg.connect(
        host=host,
        port=port,
        dbname=dbname,
        user=user,
        password=password,
        sslmode=sslmode,
    )


def format_pgvector(vec: list[float]) -> str:
    return "[" + ",".join(f"{x:.7f}" for x in vec) + "]"


def save_records_to_postgres(
    conn: psycopg.Connection,
    ai: genai.Client,
    records: list[tuple[RawCandidate, dict[str, Any]]],
    update_existing: bool = False,
    delay_seconds: float = DEFAULT_DELAY_SECONDS,
    existing_quotes: set[str] | None = None,
) -> tuple[int, int, int]:
    companies_inserted = 0
    companies_updated = 0
    sentiments_inserted = 0

    with conn.cursor() as cur:
        if existing_quotes is None:
            cur.execute("SELECT raw_quote FROM user_sentiment_signals")
            existing_quotes = {row[0] for row in cur.fetchall()}

        conflict_clause = (
            """
            ON CONFLICT (name) DO UPDATE SET
                tagline = EXCLUDED.tagline,
                keywords = EXCLUDED.keywords,
                keywords_embedding = EXCLUDED.keywords_embedding,
                description_embedding = EXCLUDED.description_embedding,
                category_tags = EXCLUDED.category_tags,
                business_model = EXCLUDED.business_model,
                pricing_tiers = EXCLUDED.pricing_tiers,
                funding_stage = EXCLUDED.funding_stage,
                estimated_revenue_arr = COALESCE(
                    EXCLUDED.estimated_revenue_arr,
                    companies_and_products.estimated_revenue_arr
                ),
                status = EXCLUDED.status,
                market_origin = EXCLUDED.market_origin,
                failure_reason = COALESCE(
                    EXCLUDED.failure_reason,
                    companies_and_products.failure_reason
                )
            RETURNING id, (xmax = 0) AS was_inserted
            """
            if update_existing
            else "ON CONFLICT (name) DO NOTHING RETURNING id, true AS was_inserted"
        )

        for candidate, item in records:
            kw_text = ", ".join(item["keywords"])
            vec = compute_embedding(ai, kw_text, delay_seconds=delay_seconds)
            vec_literal = format_pgvector(vec)

            allowed_models = {"B2B", "B2C", "B2B2C", "Marketplace", "Hardware/IoT", "Other"}
            biz_model = item.get("business_model")
            if biz_model not in allowed_models:
                biz_model = "Other"

            status = item.get("status")
            if status not in {"Active", "Acquired", "Shutdown"}:
                status = "Active"

            cur.execute(
                f"""
                INSERT INTO companies_and_products (
                    name, tagline, keywords, keywords_embedding, description_embedding,
                    category_tags, business_model, pricing_tiers, funding_stage,
                    estimated_revenue_arr, status, market_origin, failure_reason
                )
                VALUES (
                    %s, %s, %s, %s::vector, %s::vector,
                    %s, %s, %s::jsonb, %s,
                    %s, %s, %s, %s
                )
                {conflict_clause}
                """,
                (
                    item["name"][:255],
                    item["tagline"],
                    item["keywords"],
                    vec_literal,
                    vec_literal,
                    (item.get("category_tags") or ["SaaS"])[:5],
                    biz_model,
                    json.dumps(item.get("pricing_tiers") or [{"tier": "Standard", "price_monthly": 0}]),
                    str(item.get("funding_stage") or "Unknown")[:64],
                    str(item["estimated_revenue_arr"])[:128] if item.get("estimated_revenue_arr") else None,
                    status,
                    item["market_origin"],
                    item.get("failure_reason"),
                ),
            )
            row = cur.fetchone()
            if not row:
                continue

            company_id, was_inserted = row[0], bool(row[1])
            if was_inserted:
                companies_inserted += 1
            else:
                companies_updated += 1

            # Insert any genuine scraped user complaints linked to this product
            if candidate.comments:
                for sent in (item.get("extracted_sentiments") or [])[:3]:
                    quote = (sent.get("raw_quote") or "").strip()
                    summary = (sent.get("pain_point_summary") or "").strip()
                    category = (sent.get("pain_category") or "General Friction")[:64]
                    if not quote or len(quote) < 20 or quote in existing_quotes:
                        continue
                    sent_vec = format_pgvector(
                        compute_embedding(
                            ai,
                            f"{category}: {summary}. \"{quote}\"",
                            delay_seconds=delay_seconds,
                        )
                    )
                    cur.execute(
                        """
                        INSERT INTO user_sentiment_signals (
                            company_id, source_platform, pain_point_summary,
                            sentiment_embedding, pain_category, raw_quote,
                            engagement_score, date_recorded
                        )
                        VALUES (%s, %s, %s, %s::vector, %s, %s, %s, %s)
                        """,
                        (
                            company_id,
                            candidate.source[:64],
                            summary or quote[:140],
                            sent_vec,
                            category,
                            quote,
                            25,
                            dt.date.today().isoformat(),
                        ),
                    )
                    existing_quotes.add(quote)
                    sentiments_inserted += 1

        conn.commit()
    return companies_inserted, companies_updated, sentiments_inserted


def backfill_missing_embeddings(
    conn: psycopg.Connection,
    ai: genai.Client,
    delay_seconds: float = DEFAULT_DELAY_SECONDS,
) -> int:
    """Compute missing 768-dim vectors for any companies or sentiments with NULL embeddings."""
    updated = 0
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id, keywords FROM companies_and_products WHERE keywords_embedding IS NULL"
        )
        for comp_id, keywords in cur.fetchall():
            kw_text = ", ".join(keywords or [])
            if not kw_text:
                continue
            vec_literal = format_pgvector(
                compute_embedding(ai, kw_text, delay_seconds=delay_seconds)
            )
            cur.execute(
                """
                UPDATE companies_and_products
                SET keywords_embedding = %s::vector,
                    description_embedding = %s::vector
                WHERE id = %s
                """,
                (vec_literal, vec_literal, comp_id),
            )
            updated += 1

        cur.execute(
            """
            SELECT id, pain_category, pain_point_summary, raw_quote
            FROM user_sentiment_signals
            WHERE sentiment_embedding IS NULL
            """
        )
        for sent_id, cat, summary, quote in cur.fetchall():
            vec_literal = format_pgvector(
                compute_embedding(
                    ai,
                    f"{cat}: {summary}. \"{quote}\"",
                    delay_seconds=delay_seconds,
                )
            )
            cur.execute(
                "UPDATE user_sentiment_signals SET sentiment_embedding = %s::vector WHERE id = %s",
                (vec_literal, sent_id),
            )
            updated += 1

        conn.commit()
    return updated


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Crawl niche English & Persian startups into PostgreSQL (pgvector)."
    )
    parser.add_argument(
        "--mode",
        choices=["persian", "english", "both"],
        default="both",
        help="Target language/market mode to crawl.",
    )
    parser.add_argument(
        "--query",
        type=str,
        default="",
        help="Optional custom niche search query (otherwise rotates built-in niche queries).",
    )
    parser.add_argument(
        "--queries-file",
        type=str,
        default="",
        help="Optional path to a UTF-8 .txt file containing one search query per line.",
    )
    parser.add_argument(
        "--per-query",
        type=int,
        default=6,
        help="Maximum candidate items to fetch per query (default: 6).",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Maximum total candidate items per mode (defaults to 15, or queries*per-query when --queries-file is set).",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=DEFAULT_DELAY_SECONDS,
        help=f"Minimum seconds to wait between Gemini API calls to avoid RPM limits (default: {DEFAULT_DELAY_SECONDS}).",
    )
    parser.add_argument(
        "--google",
        action="store_true",
        help="Also discover niche project websites via Gemini Google Search grounding.",
    )
    parser.add_argument(
        "--google-only",
        action="store_true",
        help="Discover strictly via Gemini Google Search grounding (skips Cafebazaar/HN/YC/GitHub).",
    )
    parser.add_argument(
        "--urls-file",
        type=str,
        default="",
        help="Optional path to a .txt file of direct product URLs to crawl.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print structured records without writing to PostgreSQL.",
    )
    parser.add_argument(
        "--update-existing",
        "-u",
        action="store_true",
        help="Update existing companies in PostgreSQL if names match, and append any new complaints.",
    )
    parser.add_argument(
        "--backfill-embeddings",
        action="store_true",
        help="Compute missing 768-dim embeddings for existing rows in PostgreSQL before/after crawling.",
    )
    parser.add_argument(
        "--model",
        type=str,
        default=EXTRACTION_MODEL,
        help="Gemini model name for structuring crawled pages.",
    )
    args = parser.parse_args()
    use_google = args.google or args.google_only

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise SystemExit("GEMINI_API_KEY is missing in environment / .env")
    ai = genai.Client(api_key=api_key)

    file_queries: list[str] = []
    if args.queries_file:
        with open(args.queries_file, "r", encoding="utf-8") as f:
            file_queries = [
                line.strip()
                for line in f
                if line.strip() and not line.strip().startswith("#")
            ]

    candidates: list[RawCandidate] = []

    if args.urls_file:
        origin = "iranian" if args.mode == "persian" else "global"
        candidates.extend(crawl_custom_urls(args.urls_file, origin))

    if args.mode in ("english", "both"):
        queries = (
            file_queries
            if file_queries
            else ([args.query] if args.query else DEFAULT_ENGLISH_QUERIES)
        )
        en_limit = (
            args.limit
            if args.limit is not None
            else (len(queries) * args.per_query if file_queries else 15)
        )
        en_batch: list[RawCandidate] = []
        for q in queries:
            if len(en_batch) >= en_limit:
                break
            step = max(1, min(args.per_query, en_limit - len(en_batch)))
            if not args.google_only:
                en_batch.extend(crawl_hacker_news_show_hn(q, per_query=step))
                if len(en_batch) < en_limit:
                    en_batch.extend(crawl_yc_directory(q, per_query=min(4, step)))
                if len(en_batch) < en_limit:
                    en_batch.extend(crawl_github_niche_tools(q, per_query=min(4, step)))
            if use_google and len(en_batch) < en_limit:
                en_batch.extend(
                    crawl_google_search_grounding(
                        ai,
                        q,
                        market_origin="global",
                        per_query=min(5, step),
                        model_name=args.model,
                        delay_seconds=args.delay,
                    )
                )
        candidates.extend(en_batch[:en_limit])

    if args.mode in ("persian", "both"):
        queries = (
            file_queries
            if file_queries
            else ([args.query] if args.query else DEFAULT_PERSIAN_QUERIES)
        )
        fa_limit = (
            args.limit
            if args.limit is not None
            else (len(queries) * args.per_query if file_queries else 15)
        )
        fa_batch: list[RawCandidate] = []
        for q in queries:
            if len(fa_batch) >= fa_limit:
                break
            step = max(1, min(args.per_query, fa_limit - len(fa_batch)))
            if not args.google_only:
                fa_batch.extend(crawl_cafebazaar_api(q, per_query=step))
                if len(fa_batch) < fa_limit and (args.query or file_queries):
                    fa_batch.extend(crawl_digiato_startups(q, per_query=2))
            if use_google and len(fa_batch) < fa_limit:
                fa_batch.extend(
                    crawl_google_search_grounding(
                        ai,
                        q,
                        market_origin="iranian",
                        per_query=min(5, step),
                        model_name=args.model,
                        delay_seconds=args.delay,
                    )
                )
        candidates.extend(fa_batch[:fa_limit])

    # Deduplicate candidate URLs & titles before calling Gemini
    seen_urls: set[str] = set()
    unique_candidates: list[RawCandidate] = []
    for c in candidates:
        key = c.url.rstrip("/").lower()
        if key not in seen_urls:
            seen_urls.add(key)
            unique_candidates.append(c)

    print(
        f"Discovered {len(unique_candidates)} unique candidate pages. "
        f"Structuring with Gemini (delay={args.delay}s/call)..."
    )

    existing_names: set[str] = set()
    existing_quotes: set[str] = set()
    conn: psycopg.Connection | None = None
    if not args.dry_run:
        conn = get_pg_connection()
        with conn.cursor() as cur:
            if not args.update_existing:
                cur.execute("SELECT lower(name) FROM companies_and_products")
                existing_names = {row[0] for row in cur.fetchall()}
            cur.execute("SELECT raw_quote FROM user_sentiment_signals")
            existing_quotes = {row[0] for row in cur.fetchall()}

    seen_parsed_names: set[str] = set()
    structured: list[tuple[RawCandidate, dict[str, Any]]] = []
    comp_inserted = 0
    comp_updated = 0
    sent_count = 0

    try:
        for cand in unique_candidates:
            if not args.update_existing and cand.title.lower() in existing_names:
                continue
            parsed = structure_candidate_with_gemini(
                ai, cand, model_name=args.model, delay_seconds=args.delay
            )
            if not parsed:
                continue
            lower_name = parsed["name"].lower()
            if lower_name in seen_parsed_names:
                continue
            if not args.update_existing and lower_name in existing_names:
                continue
            seen_parsed_names.add(lower_name)

            if args.dry_run:
                structured.append((cand, parsed))
                print(f"  + [{parsed['market_origin']}] {parsed['name']} ({cand.source})")
            else:
                assert conn is not None
                ins, upd, sent = save_records_to_postgres(
                    conn,
                    ai,
                    [(cand, parsed)],
                    update_existing=args.update_existing,
                    delay_seconds=args.delay,
                    existing_quotes=existing_quotes,
                )
                comp_inserted += ins
                comp_updated += upd
                sent_count += sent
                action = "updated" if upd else "inserted"
                print(
                    f"  + [{parsed['market_origin']}] {parsed['name']} ({cand.source}) -> {action}"
                )

        if args.dry_run:
            print(json.dumps([item for _, item in structured], ensure_ascii=False, indent=2))
            print(
                f"Dry run complete: {len(structured)} valid products extracted. "
                "Re-run without --dry-run to insert into PostgreSQL (or add --update-existing to overwrite matches)."
            )
            return

        assert conn is not None
        backfilled = (
            backfill_missing_embeddings(conn, ai, delay_seconds=args.delay)
            if args.backfill_embeddings
            else 0
        )
        print(
            f"Done! Inserted {comp_inserted} new companies, updated {comp_updated} existing companies, "
            f"added {sent_count} user sentiment signals"
            + (f", backfilled {backfilled} embeddings." if args.backfill_embeddings else ".")
        )
    finally:
        if conn is not None:
            conn.close()


if __name__ == "__main__":
    main()

