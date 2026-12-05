#!/usr/bin/env python3
"""
Niche Startup & Project Web Crawler for Migireh? (میگیره؟)
----------------------------------------------------------
Supports:
  --mode english  : Crawls niche micro-SaaS, dev-tools & AI startups from Show HN,
                    GitHub niche topics, and live product landing pages.
  --mode persian  : Crawls Iranian startups, apps & niche SaaS from Cafebazaar,
                    Myket, Jobinja company profiles, Shanbe/Digiato & live homepages.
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
from urllib.parse import quote_plus, urljoin, urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (compatible; MigirehMarketCrawler/1.0; "
        "+https://migireh.local/crawler)"
    ),
    "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
}

DEFAULT_ENGLISH_QUERIES = [
    "niche b2b micro saas workflow",
    "vertical ai tool clinic dental legal construction",
    "developer tool compliance monitoring observability",
    "ecommerce merchant automation whatsapp instagram",
    "freelancer invoicing scheduling booking saas",
]

DEFAULT_PERSIAN_QUERIES = [
    "نوبت دهی آنلاین کلینیک پزشک",
    "مدیریت سفارش فروشگاه اینستاگرام حسابداری",
    "آموزش آنلاین زبان هوش مصنوعی",
    "رزرو اقامتگاه گردشگری بوم گردی",
    "پلتفرم خدمات منزل تعمیر کار فریلنسر",
]

EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-2")
EXTRACTION_MODEL = os.getenv("GEMINI_CRAWLER_MODEL", "gemini-2.5-flash")
EMBEDDING_DIMENSIONS = 768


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


def fetch_html_context(url: str, timeout: int = 10) -> tuple[str, str]:
    """Fetch a live webpage and return (meta_title, clean_body_text)."""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout, allow_redirects=True)
        if resp.status_code >= 400 or "text/html" not in resp.headers.get("Content-Type", ""):
            return "", ""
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
        return title, re.sub(r"\s+", " ", combined)[:3200]
    except Exception:
        return "", ""


# ---------------------------------------------------------------------------
# ENGLISH MODE DISCOVERY SOURCES
# ---------------------------------------------------------------------------

def crawl_hacker_news_show_hn(query: str, per_query: int = 12) -> list[RawCandidate]:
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
                        raw_html = child.get("text") or ""
                        clean_text = BeautifulSoup(raw_html, "html.parser").get_text(" ", strip=True)
                        if len(clean_text) > 35:
                            comments.append(clean_text[:450])
            except Exception:
                pass

        _, page_text = fetch_html_context(url)
        snippet = page_text or (hit.get("story_text") or "")
        if len(snippet.strip()) < 30:
            snippet = title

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
        time.sleep(0.3)

    return candidates


def crawl_github_niche_tools(query: str, per_query: int = 8) -> list[RawCandidate]:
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
            return candidates
        items = resp.json().get("items", [])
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
        time.sleep(0.25)

    return candidates


# ---------------------------------------------------------------------------
# PERSIAN MODE DISCOVERY SOURCES
# ---------------------------------------------------------------------------

def crawl_cafebazaar_search(query: str, per_query: int = 10) -> list[RawCandidate]:
    """Scrape Persian Android apps & reviews from Cafebazaar public HTML pages."""
    candidates: list[RawCandidate] = []
    search_url = f"https://cafebazaar.ir/search?q={quote_plus(query)}"
    try:
        resp = requests.get(search_url, headers=HEADERS, timeout=12)
        if not resp.ok:
            return candidates
        soup = BeautifulSoup(resp.text, "html.parser")
    except Exception as exc:
        print(f"[FA][Cafebazaar] Search failed for '{query}': {exc}")
        return candidates

    seen_links: set[str] = set()
    app_links: list[str] = []
    for a in soup.find_all("a", href=True):
        href = str(a["href"])
        if href.startswith("/app/"):
            full_url = urljoin("https://cafebazaar.ir", href.split("?")[0])
            if full_url not in seen_links:
                seen_links.add(full_url)
                app_links.append(full_url)
        if len(app_links) >= per_query:
            break

    for app_url in app_links:
        try:
            app_resp = requests.get(app_url, headers=HEADERS, timeout=10)
            if not app_resp.ok:
                continue
            app_soup = BeautifulSoup(app_resp.text, "html.parser")
            h1 = app_soup.find("h1")
            title = h1.get_text(" ", strip=True) if h1 else ""
            if not title:
                title_tag = app_soup.title.string if app_soup.title else ""
                title = (title_tag or "").split("|")[0].strip()

            _, body_text = fetch_html_context(app_url)
            # Extract user reviews if present in HTML
            reviews: list[str] = []
            for p in app_soup.find_all(["p", "div"], class_=re.compile(r"comment|review", re.I)):
                txt = p.get_text(" ", strip=True)
                if 20 < len(txt) < 400 and txt not in reviews:
                    reviews.append(txt)
                if len(reviews) >= 5:
                    break

            if title:
                candidates.append(
                    RawCandidate(
                        source="Cafebazaar",
                        market_origin="iranian",
                        title=title,
                        url=app_url,
                        snippet=body_text[:3500],
                        comments=reviews,
                    )
                )
        except Exception:
            continue
        time.sleep(0.4)

    return candidates


def crawl_myket_search(query: str, per_query: int = 8) -> list[RawCandidate]:
    """Scrape Persian mobile products from Myket public HTML pages."""
    candidates: list[RawCandidate] = []
    search_url = f"https://myket.ir/search/{quote_plus(query)}"
    try:
        resp = requests.get(search_url, headers=HEADERS, timeout=12)
        if not resp.ok:
            return candidates
        soup = BeautifulSoup(resp.text, "html.parser")
    except Exception as exc:
        print(f"[FA][Myket] Search failed for '{query}': {exc}")
        return candidates

    seen_links: set[str] = set()
    app_links: list[str] = []
    for a in soup.find_all("a", href=True):
        href = str(a["href"])
        if "/app/" in href:
            full_url = urljoin("https://myket.ir", href.split("?")[0])
            if full_url not in seen_links:
                seen_links.add(full_url)
                app_links.append(full_url)
        if len(app_links) >= per_query:
            break

    for app_url in app_links:
        title, body_text = fetch_html_context(app_url)
        clean_title = title.split("-")[0].split("|")[0].strip() if title else ""
        if clean_title and len(body_text) > 50:
            candidates.append(
                RawCandidate(
                    source="Myket",
                    market_origin="iranian",
                    title=clean_title,
                    url=app_url,
                    snippet=body_text[:3500],
                )
            )
        time.sleep(0.4)

    return candidates


def crawl_jobinja_companies(query: str, per_query: int = 8) -> list[RawCandidate]:
    """Scrape active Iranian tech companies and product profiles from Jobinja."""
    candidates: list[RawCandidate] = []
    search_url = f"https://jobinja.ir/companies?filters%5Bkeywords%5D%5B0%5D={quote_plus(query)}"
    try:
        resp = requests.get(search_url, headers=HEADERS, timeout=12)
        if not resp.ok:
            return candidates
        soup = BeautifulSoup(resp.text, "html.parser")
    except Exception as exc:
        print(f"[FA][Jobinja] Search failed for '{query}': {exc}")
        return candidates

    seen_links: set[str] = set()
    comp_links: list[str] = []
    for a in soup.find_all("a", href=True):
        href = str(a["href"])
        if re.search(r"/companies/[^/]+$", href):
            full_url = urljoin("https://jobinja.ir", href)
            if full_url not in seen_links:
                seen_links.add(full_url)
                comp_links.append(full_url)
        if len(comp_links) >= per_query:
            break

    for comp_url in comp_links:
        title, body_text = fetch_html_context(comp_url)
        clean_title = title.split("|")[0].strip() if title else ""
        if clean_title and len(body_text) > 60:
            candidates.append(
                RawCandidate(
                    source="Jobinja",
                    market_origin="iranian",
                    title=clean_title,
                    url=comp_url,
                    snippet=body_text[:3500],
                )
            )
        time.sleep(0.4)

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


# ---------------------------------------------------------------------------
# GEMINI STRUCTURING + 768-DIM EMBEDDING + POSTGRES UPSERT
# ---------------------------------------------------------------------------

def structure_candidate_with_gemini(
    ai: genai.Client, candidate: RawCandidate
) -> dict[str, Any] | None:
    """Use Gemini to validate that the page is a real software/startup product and extract schema JSON."""
    prompt = f"""
You are curating a startup & product market validation database.
Analyze this crawled web entry and determine if it is a REAL software product, SaaS, mobile app, marketplace, or tech startup (reject blog posts, news articles, generic agencies, or tutorials).

Source: {candidate.source}
Market Origin: {candidate.market_origin}
Title: {candidate.title}
URL: {candidate.url}
Scraped Text:
\"\"\"
{candidate.snippet}
\"\"\"
User Comments/Reviews (if any):
{json.dumps(candidate.comments[:5], ensure_ascii=False)}

Return strict JSON matching:
{{
  "is_valid_product": boolean,
  "name": "Clean concise brand/product name (max 80 chars). For Iranian products include Persian + English transliteration if helpful, e.g. 'پذیرش۲۴ (Paziresh24)' or crisp brand name.",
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
      "pain_category": "e.g. Pricing Friction, UX Complexity, Performance, Support Delay, Missing Integration",
      "pain_point_summary": "concise 1-sentence summary",
      "raw_quote": "verbatim or tightly grounded user quote from comments/reviews above (ONLY if real comments exist above; never invent quotes!)"
    }}
  ]
}}
"""
    try:
        resp = ai.models.generate_content(
            model=EXTRACTION_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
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


def compute_embedding(ai: genai.Client, text: str) -> list[float]:
    res = ai.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=text.strip()[:4000],
        config=types.EmbedContentConfig(output_dimensionality=EMBEDDING_DIMENSIONS),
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
) -> tuple[int, int]:
    companies_inserted = 0
    sentiments_inserted = 0

    with conn.cursor() as cur:
        cur.execute("SELECT raw_quote FROM user_sentiment_signals")
        existing_quotes = {row[0] for row in cur.fetchall()}

        for candidate, item in records:
            kw_text = ", ".join(item["keywords"])
            vec = compute_embedding(ai, kw_text)
            vec_literal = format_pgvector(vec)

            allowed_models = {"B2B", "B2C", "B2B2C", "Marketplace", "Hardware/IoT", "Other"}
            biz_model = item.get("business_model")
            if biz_model not in allowed_models:
                biz_model = "Other"

            status = item.get("status")
            if status not in {"Active", "Acquired", "Shutdown"}:
                status = "Active"

            cur.execute(
                """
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
                ON CONFLICT (name) DO NOTHING
                RETURNING id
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
            inserted = cur.fetchone()
            if not inserted:
                continue

            company_id = inserted[0]
            companies_inserted += 1

            # Insert any genuine scraped user complaints linked to this product
            if candidate.comments:
                for sent in (item.get("extracted_sentiments") or [])[:3]:
                    quote = (sent.get("raw_quote") or "").strip()
                    summary = (sent.get("pain_point_summary") or "").strip()
                    category = (sent.get("pain_category") or "General Friction")[:64]
                    if not quote or len(quote) < 20 or quote in existing_quotes:
                        continue
                    sent_vec = format_pgvector(
                        compute_embedding(ai, f"{category}: {summary}. \"{quote}\"")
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
    return companies_inserted, sentiments_inserted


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
        "--limit",
        type=int,
        default=15,
        help="Maximum candidate items to process per mode.",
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
    args = parser.parse_args()

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise SystemExit("GEMINI_API_KEY is missing in environment / .env")
    ai = genai.Client(api_key=api_key)

    candidates: list[RawCandidate] = []

    if args.urls_file:
        origin = "iranian" if args.mode == "persian" else "global"
        candidates.extend(crawl_custom_urls(args.urls_file, origin))

    if args.mode in ("english", "both"):
        queries = [args.query] if args.query else DEFAULT_ENGLISH_QUERIES
        en_batch: list[RawCandidate] = []
        for q in queries:
            if len(en_batch) >= args.limit:
                break
            en_batch.extend(crawl_hacker_news_show_hn(q, per_query=max(4, args.limit // len(queries) + 2)))
            if len(en_batch) < args.limit:
                en_batch.extend(crawl_github_niche_tools(q, per_query=4))
        candidates.extend(en_batch[: args.limit])

    if args.mode in ("persian", "both"):
        queries = [args.query] if args.query else DEFAULT_PERSIAN_QUERIES
        fa_batch: list[RawCandidate] = []
        for q in queries:
            if len(fa_batch) >= args.limit:
                break
            fa_batch.extend(crawl_cafebazaar_search(q, per_query=5))
            if len(fa_batch) < args.limit:
                fa_batch.extend(crawl_myket_search(q, per_query=4))
            if len(fa_batch) < args.limit:
                fa_batch.extend(crawl_jobinja_companies(q, per_query=4))
        candidates.extend(fa_batch[: args.limit])

    # Deduplicate candidate URLs & titles before calling Gemini
    seen_urls: set[str] = set()
    unique_candidates: list[RawCandidate] = []
    for c in candidates:
        key = c.url.rstrip("/").lower()
        if key not in seen_urls:
            seen_urls.add(key)
            unique_candidates.append(c)

    print(f"Discovered {len(unique_candidates)} unique candidate pages. Structuring with Gemini...")

    existing_names: set[str] = set()
    conn: psycopg.Connection | None = None
    if not args.dry_run:
        conn = get_pg_connection()
        with conn.cursor() as cur:
            cur.execute("SELECT lower(name) FROM companies_and_products")
            existing_names = {row[0] for row in cur.fetchall()}

    structured: list[tuple[RawCandidate, dict[str, Any]]] = []
    for cand in unique_candidates:
        if cand.title.lower() in existing_names:
            continue
        parsed = structure_candidate_with_gemini(ai, cand)
        if not parsed:
            continue
        if parsed["name"].lower() in existing_names:
            continue
        existing_names.add(parsed["name"].lower())
        structured.append((cand, parsed))
        print(f"  + [{parsed['market_origin']}] {parsed['name']} ({cand.source})")

    if args.dry_run:
        print(json.dumps([item for _, item in structured], ensure_ascii=False, indent=2))
        print(f"Dry run complete: {len(structured)} valid products extracted.")
        return

    assert conn is not None
    try:
        comp_count, sent_count = save_records_to_postgres(conn, ai, structured)
        print(
            f"Done! Inserted {comp_count} new niche companies and {sent_count} user sentiment signals."
        )
    finally:
        conn.close()


if __name__ == "__main__":
    main()
