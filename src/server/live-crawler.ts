import crypto from 'crypto';
import { ThinkingLevel, Type } from '@google/genai';
import type {
  ExtractedIntent,
  RetrievedCompany,
  RetrievedSentiment,
} from '../types/validation.ts';
import {
  embedBatch,
  FLASH_LITE_MODEL,
  generateContentWithFallback,
} from './gemini.ts';

interface RawCrawlCandidate {
  source: string;
  marketOrigin: 'iranian' | 'global';
  title: string;
  url: string;
  snippet: string;
  comments: string[];
}

const HTTP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7',
};

const SKIP_DOMAINS = [
  'google.com',
  'youtube.com',
  'youtu.be',
  'wikipedia.org',
  'instagram.com',
  't.me',
  'telegram.me',
  'aparat.com',
  'linkedin.com',
  'facebook.com',
  'x.com',
  'twitter.com',
  'vertexaisearch.cloud.google.com',
];

function isPublicSafeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host.startsWith('[::1]') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80')
    ) {
      return false;
    }
    // Block private IPv4 ranges & metadata IPs
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 192 && b === 168) ||
        (a === 172 && b >= 16 && b <= 31)
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function stripHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractHtmlSummary(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripHtml(titleMatch[1]).slice(0, 140) : '';

  const metaMatch =
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i
    ) ||
    html.match(
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i
    );
  const metaDesc = metaMatch ? stripHtml(metaMatch[1]).slice(0, 350) : '';

  const bodyText = stripHtml(html).slice(0, 1400);
  const combined = [
    title ? `Title: ${title}` : '',
    metaDesc ? `Meta: ${metaDesc}` : '',
    bodyText ? `Body: ${bodyText}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { title, text: combined.slice(0, 1800) };
}

async function fetchHtmlContext(
  url: string,
  timeoutMs = 4500
): Promise<{ finalUrl: string; title: string; text: string }> {
  if (!isPublicSafeUrl(url)) {
    return { finalUrl: url, title: '', text: '' };
  }
  try {
    const resp = await fetch(url, {
      headers: HTTP_HEADERS,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const finalUrl = resp.url || url;
    if (!isPublicSafeUrl(finalUrl) || !resp.ok) {
      return { finalUrl, title: '', text: '' };
    }
    const ct = resp.headers.get('content-type') || '';
    if (!ct.includes('text/html')) {
      return { finalUrl, title: '', text: '' };
    }
    const html = (await resp.text()).slice(0, 220_000);
    const { title, text } = extractHtmlSummary(html);
    return { finalUrl, title, text };
  } catch {
    return { finalUrl: url, title: '', text: '' };
  }
}

// ---------------------------------------------------------------------------
// PERSIAN / IRANIAN LIVE SOURCES
// ---------------------------------------------------------------------------

const BAZAAR_GAME_CATEGORIES = [
  'kids',
  'puzzle',
  'simulation',
  'action',
  'arcade',
  'casual',
  'adventure',
  'racing',
  'strategy',
  'role playing',
  'card',
  'board',
  'casino',
  'trivia',
  'word',
  'sports',
  'بازی',
  'کودک',
  'معمایی',
  'اکشن',
  'امتیازی',
  'شبیه',
  'مسابقه',
  'استراتژی',
  'کلمات',
  'تفننی',
];

function isBazaarGameApp(app: any): boolean {
  const name = String(app?.name ?? '').toLowerCase();
  const cat = String(app?.category ?? '').toLowerCase();
  if (
    name.startsWith('بازی ') ||
    name.includes('بازی ') ||
    name.includes('simulator') ||
    name.includes('tycoon')
  ) {
    return true;
  }
  return BAZAAR_GAME_CATEGORIES.some((token) => cat.includes(token));
}

async function crawlCafebazaarLive(
  query: string,
  maxApps = 5
): Promise<RawCrawlCandidate[]> {
  const apiHeaders = { ...HTTP_HEADERS, 'Content-Type': 'application/json' };
  const props = {
    language: 2,
    clientID: 'web',
    deviceID: 'web',
    clientVersion: '1.0',
  };

  try {
    const searchResp = await fetch(
      'https://api.cafebazaar.ir/rest-v1/process/SearchBodyV2Request',
      {
        method: 'POST',
        headers: apiHeaders,
        body: JSON.stringify({
          properties: props,
          singleRequest: {
            searchRequest: {
              query,
              offset: 0,
              entityType: 'APP',
            },
          },
        }),
        signal: AbortSignal.timeout(9500),
      }
    );
    if (!searchResp.ok) {
      console.warn(`[LiveCrawler][Cafebazaar] HTTP ${searchResp.status} for "${query}"`);
      return [];
    }
    const searchJson = (await searchResp.json()) as any;
    const rows: any[] =
      searchJson?.singleReply?.searchReply?.resultRows ?? [];
    const apps = rows
      .map((r) => r?.app)
      .filter((a) => a && a.packageName)
      .filter((a) => !isBazaarGameApp(a))
      .slice(0, maxApps);

    const detailed = await Promise.all(
      apps.map(async (app): Promise<RawCrawlCandidate> => {
        const pkg = String(app.packageName);
        let title = String(app.name || pkg);
        let shortDesc = String(app.shortDescription || '');
        let fullDesc = '';
        let homepage = '';
        const comments: string[] = [];

        const [detRes, revRes] = await Promise.allSettled([
          fetch(
            'https://api.cafebazaar.ir/rest-v1/process/AppDetailsV2Request',
            {
              method: 'POST',
              headers: apiHeaders,
              body: JSON.stringify({
                properties: props,
                singleRequest: { appDetailsV2Request: { packageName: pkg } },
              }),
              signal: AbortSignal.timeout(6500),
            }
          ),
          fetch('https://api.cafebazaar.ir/rest-v1/process/ReviewRequest', {
            method: 'POST',
            headers: apiHeaders,
            body: JSON.stringify({
              properties: props,
              singleRequest: {
                reviewRequest: { packageName: pkg, start: 0, end: 8 },
              },
            }),
            signal: AbortSignal.timeout(6500),
          }),
        ]);

        if (detRes.status === 'fulfilled' && detRes.value.ok) {
          const detJson = (await detRes.value.json().catch(() => ({}))) as any;
          const meta = detJson?.singleReply?.appDetailsV2Reply?.meta ?? {};
          if (meta.name) title = String(meta.name);
          if (meta.shortDescription) shortDesc = String(meta.shortDescription);
          if (meta.description) fullDesc = stripHtml(String(meta.description));
          if (meta.homepageUrl) homepage = String(meta.homepageUrl);
        }

        if (revRes.status === 'fulfilled' && revRes.value.ok) {
          const revJson = (await revRes.value.json().catch(() => ({}))) as any;
          const reviews: any[] =
            revJson?.singleReply?.reviewReply?.reviews ?? [];
          for (const rev of reviews) {
            const cText = String(rev?.comment ?? '').trim();
            if (cText.length >= 16) {
              comments.push(cText.slice(0, 320));
            }
          }
        }

        const installs = `${app.installCountVerbose ?? ''}${app.installCountVerboseLabel ?? ''}`;
        const bazaarUrl = `https://cafebazaar.ir/app/${pkg}`;
        const snippet = [
          `Cafebazaar App: ${title} (${pkg})`,
          `Category: ${app.category ?? ''} | Rating: ${app.rate ?? '?'}/5 | Installs: ${installs} | Price: ${app.priceString ?? ''}`,
          `Cafebazaar URL: ${bazaarUrl}`,
          homepage ? `Official Homepage: ${homepage}` : '',
          shortDesc ? `Summary: ${shortDesc}` : '',
          fullDesc ? `Description: ${fullDesc.slice(0, 900)}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        return {
          source: 'Cafebazaar',
          marketOrigin: 'iranian',
          title,
          url: bazaarUrl,
          snippet: snippet.slice(0, 1600),
          comments: comments.slice(0, 5),
        };
      })
    );

    return detailed;
  } catch (err) {
    console.warn(`[LiveCrawler][Cafebazaar] Failed for "${query}":`, err);
    return [];
  }
}

async function crawlDigiatoLive(
  query: string,
  maxPosts = 2
): Promise<RawCrawlCandidate[]> {
  try {
    const url = `https://digiato.com/wp-json/wp/v2/posts?search=${encodeURIComponent(
      query
    )}&per_page=${maxPosts}`;
    const resp = await fetch(url, {
      headers: HTTP_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return [];
    const posts = (await resp.json()) as any[];
    if (!Array.isArray(posts)) return [];

    return posts
      .map((post): RawCrawlCandidate | null => {
        const title = stripHtml(String(post?.title?.rendered ?? ''));
        const link = String(post?.link ?? '');
        const excerpt = stripHtml(String(post?.excerpt?.rendered ?? ''));
        const content = stripHtml(String(post?.content?.rendered ?? '')).slice(
          0,
          900
        );
        if (!title || !link) return null;
        return {
          source: 'Digiato',
          marketOrigin: 'iranian',
          title,
          url: link,
          snippet: `Article: ${title}\n${excerpt}\n${content}`.slice(0, 1400),
          comments: [],
        };
      })
      .filter((x): x is RawCrawlCandidate => x !== null);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// ENGLISH / GLOBAL LIVE SOURCES
// ---------------------------------------------------------------------------

async function crawlHackerNewsLive(
  query: string,
  maxHits = 4
): Promise<RawCrawlCandidate[]> {
  try {
    const url = `https://hn.algolia.com/api/v1/search?tags=show_hn&query=${encodeURIComponent(
      query
    )}&hitsPerPage=${maxHits}`;
    const resp = await fetch(url, {
      headers: HTTP_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as any;
    const hits: any[] = (data?.hits ?? []).filter(
      (h: any) =>
        h?.url &&
        h?.title &&
        !String(h.url).includes('news.ycombinator.com')
    );

    const results = await Promise.all(
      hits.slice(0, maxHits).map(async (hit): Promise<RawCrawlCandidate> => {
        const targetUrl = String(hit.url);
        const title = String(hit.title).replace(/^Show HN:\s*/i, '').trim();
        const objectId = hit.objectID ? String(hit.objectID) : '';

        const [itemRes, pageRes] = await Promise.allSettled([
          objectId
            ? fetch(`https://hn.algolia.com/api/v1/items/${objectId}`, {
                headers: HTTP_HEADERS,
                signal: AbortSignal.timeout(4000),
              })
            : Promise.resolve(null),
          fetchHtmlContext(targetUrl, 4000),
        ]);

        const comments: string[] = [];
        if (itemRes.status === 'fulfilled' && itemRes.value && itemRes.value.ok) {
          const itemJson = (await itemRes.value.json().catch(() => ({}))) as any;
          for (const child of (itemJson?.children ?? []).slice(0, 6)) {
            const text = stripHtml(String(child?.text ?? ''));
            if (text.length >= 30) {
              comments.push(text.slice(0, 320));
            }
          }
        }

        const pageText =
          pageRes.status === 'fulfilled' ? pageRes.value.text : '';
        const storyText = stripHtml(String(hit.story_text ?? ''));
        const snippet = (pageText || storyText || title).slice(0, 1500);

        return {
          source: 'Hacker News Show HN',
          marketOrigin: 'global',
          title,
          url: targetUrl,
          snippet,
          comments: comments.slice(0, 5),
        };
      })
    );

    return results;
  } catch {
    return [];
  }
}

async function crawlGitHubLive(
  query: string,
  maxRepos = 3
): Promise<RawCrawlCandidate[]> {
  try {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
      query
    )}+stars:>50&sort=stars&order=desc&per_page=${maxRepos}`;
    const headers: Record<string, string> = {
      ...HTTP_HEADERS,
      Accept: 'application/vnd.github+json',
    };
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const resp = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as any;
    const items: any[] = data?.items ?? [];

    return items
      .slice(0, maxRepos)
      .map((repo): RawCrawlCandidate | null => {
        const homepage = String(repo?.homepage ?? '').trim();
        const htmlUrl = String(repo?.html_url ?? '');
        const targetUrl =
          homepage.startsWith('http') && isPublicSafeUrl(homepage)
            ? homepage
            : htmlUrl;
        if (!targetUrl) return null;

        const desc = String(repo?.description ?? '');
        const topics = Array.isArray(repo?.topics)
          ? repo.topics.join(', ')
          : '';
        const stars = Number(repo?.stargazers_count ?? 0);

        return {
          source: 'GitHub',
          marketOrigin: 'global',
          title: String(repo?.name ?? repo?.full_name ?? ''),
          url: targetUrl,
          snippet: `Repo: ${repo?.full_name} (${stars} stars). Description: ${desc}. Topics: ${topics}.`.slice(
            0,
            1200
          ),
          comments: [],
        };
      })
      .filter((x): x is RawCrawlCandidate => Boolean(x));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// GEMINI GOOGLE SEARCH GROUNDING (LIVE WEB DISCOVERY)
// ---------------------------------------------------------------------------

async function crawlGoogleGroundingLive(params: {
  query: string;
  marketOrigin: 'iranian' | 'global';
  maxSites?: number;
}): Promise<RawCrawlCandidate[]> {
  const { query, marketOrigin, maxSites = 4 } = params;

  const prompt =
    marketOrigin === 'iranian'
      ? `Search Google for real Iranian startups, web SaaS products, platforms, or utility apps in Iran related to "${query}". Summarize up to ${maxSites} real competing Iranian products with their names, what they do, pricing/business model if known, and official websites.`
      : `Search Google for real competing SaaS products, micro-SaaS tools, or startups related to "${query}". Summarize up to ${maxSites} real competing products with their names, what they do, pricing/business model, and official websites.`;

  try {
    const resp = await generateContentWithFallback({
      model: FLASH_LITE_MODEL,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const groundedText = (resp.text ?? '').trim();
    const chunks =
      resp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

    const rawLinks: Array<{ url: string; title: string }> = [];
    const seen = new Set<string>();

    for (const chunk of chunks) {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title ?? '';
      if (uri && uri.startsWith('http') && !seen.has(uri)) {
        seen.add(uri);
        rawLinks.push({ url: uri, title });
      }
    }

    const regexUrls = groundedText.match(/https?:\/\/[^\s)\]>"',`]+/g) ?? [];
    for (const match of regexUrls) {
      const cleaned = match.replace(/[.,;:!?]+$/, '');
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        rawLinks.push({ url: cleaned, title: '' });
      }
    }

    const fetched = await Promise.all(
      rawLinks.slice(0, maxSites + 2).map(
        async (item): Promise<RawCrawlCandidate | null> => {
          const ctx = await fetchHtmlContext(item.url, 4000);
          let domain = '';
          try {
            domain = new URL(ctx.finalUrl).hostname
              .toLowerCase()
              .replace(/^www\./, '');
          } catch {
            return null;
          }
          if (
            !domain ||
            SKIP_DOMAINS.some((skip) => domain.includes(skip))
          ) {
            return null;
          }
          const cleanTitle =
            (ctx.title ? ctx.title.split(/[|\-–—]/)[0].trim() : '') ||
            item.title.trim() ||
            domain;

          const snippet = ctx.text
            ? `${ctx.text}\n[Search Summary Context]: ${groundedText.slice(0, 600)}`
            : `Google Search match for "${query}" (${ctx.finalUrl}).\n${groundedText.slice(0, 900)}`;

          return {
            source: 'Google Search',
            marketOrigin,
            title: cleanTitle.slice(0, 120),
            url: ctx.finalUrl,
            snippet: snippet.slice(0, 1600),
            comments: [],
          };
        }
      )
    );

    const valid = fetched
      .filter((x): x is RawCrawlCandidate => x !== null)
      .slice(0, maxSites);

    // If grounding redirects couldn't be resolved directly from this network, still pass the grounded summary
    if (valid.length === 0 && groundedText.length > 80) {
      return [
        {
          source: 'Google Search',
          marketOrigin,
          title: `Google Search Overview: ${query}`,
          url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          snippet: groundedText.slice(0, 1800),
          comments: [],
        },
      ];
    }

    return valid;
  } catch (err) {
    console.warn(`[LiveCrawler][Google ${marketOrigin}] Failed for "${query}":`, err);
    return [];
  }
}

// ---------------------------------------------------------------------------
// LIGHTWEIGHT LLM BATCH PROCESSING OF LIVE CRAWLED RESULTS
// ---------------------------------------------------------------------------

function dotProduct(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

interface ProcessedLiveCrawlPayload {
  companies: Array<{
    name: string;
    tagline: string;
    keywords: string[];
    category_tags: string[];
    business_model: string;
    pricing_tiers: Array<{
      tier: string;
      price_monthly: string;
      notes?: string;
    }>;
    funding_stage: string;
    estimated_revenue_arr: string | null;
    status: string;
    market_origin: 'iranian' | 'global';
    failure_reason: string | null;
    source_url: string;
    source_platform: string;
    relevance_score: number;
  }>;
  sentiments: Array<{
    company_name: string;
    source_platform: string;
    pain_category: string;
    pain_point_summary: string;
    raw_quote: string;
    engagement_score: number;
  }>;
}

async function processCrawledCandidatesWithLlm(params: {
  intent: ExtractedIntent;
  candidates: RawCrawlCandidate[];
  maxCompanies: number;
}): Promise<ProcessedLiveCrawlPayload> {
  const { intent, candidates, maxCompanies } = params;
  if (candidates.length === 0) {
    return { companies: [], sentiments: [] };
  }

  const compactCandidates = candidates.map((c, idx) => ({
    idx,
    source: c.source,
    market_origin: c.marketOrigin,
    title: c.title,
    url: c.url,
    snippet: c.snippet.slice(0, 1200),
    comments: c.comments.slice(0, 4),
  }));

  const systemInstruction = `You are Step 2B of a real-time startup market validation pipeline.
You have been given RAW live-crawled web candidates (from Cafebazaar, Google Search, Hacker News Show HN, GitHub, and Digiato) discovered on the fly for the founder's startup idea.
Your job is to clean, filter, deduplicate, and structure ONLY REAL competing/adjacent software products, SaaS tools, apps, marketplaces, or startups directly relevant to the founder's idea.

CRITICAL GROUNDING RULES:
1. Extract ONLY products that actually appear in the provided crawled candidates (or explicitly named inside a Google Search Overview snippet). NEVER invent companies that are not in the crawled evidence.
2. Reject unrelated items, arcade/kids simulation games (e.g., "بازی ..."), generic tutorials, or spam.
3. Return up to ${maxCompanies} strongest relevant products, preserving a balanced mix of "iranian" and "global" products whenever both appear in the crawled results. Whenever relevant non-game Cafebazaar apps appear in "raw_crawled_candidates" (source: "Cafebazaar"), make sure to include at least 2–3 relevant Cafebazaar apps in "companies" with "source_platform": "Cafebazaar" and their "https://cafebazaar.ir/app/..." URL (instead of dropping them in favor of generic web results).
4. For each product, provide:
   - "keywords": 6 to 10 distinct bilingual keywords (both lowercase English keywords AND concise Persian/Farsi keywords when relevant, especially for Iranian/Cafebazaar products) describing what the product does and user intent.
   - "relevance_score": honest similarity/relevance float between 0.65 and 0.96 relative to the founder's core problem and keywords.
   - "market_origin": "iranian" for Iranian/Persian products, "global" for international/foreign products.
   - "business_model": one of ["B2B", "B2C", "B2B2C", "Marketplace", "Hardware/IoT", "Other"].
   - "status": one of ["Active", "Acquired", "Shutdown"].
5. For "sentiments": extract up to 12 real user complaints, frustrations, or feature gaps STRICTLY grounded in the crawled "comments" or "snippet" fields above (including Cafebazaar user reviews). If no real user complaints exist in the crawled text, return an empty array — NEVER fabricate quotes.`;

  const payload = JSON.stringify({
    founder_idea: {
      core_problem: intent.core_problem,
      target_audience: intent.target_audience,
      target_market_scope: intent.target_market_scope || 'global',
      seo_keywords: intent.seo_keywords,
    },
    raw_crawled_candidates: compactCandidates,
  });

  const response = await generateContentWithFallback({
    model: FLASH_LITE_MODEL,
    contents: `Process and structure these live-crawled results into clean market intelligence JSON:\n${payload}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            companies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  tagline: { type: Type.STRING },
                  keywords: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  category_tags: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  business_model: {
                    type: Type.STRING,
                    enum: [
                      'B2B',
                      'B2C',
                      'B2B2C',
                      'Marketplace',
                      'Hardware/IoT',
                      'Other',
                    ],
                  },
                  pricing_tiers: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        tier: { type: Type.STRING },
                        price_monthly: { type: Type.STRING },
                        notes: { type: Type.STRING },
                      },
                      required: ['tier', 'price_monthly'],
                    },
                  },
                  funding_stage: { type: Type.STRING },
                  estimated_revenue_arr: { type: Type.STRING, nullable: true },
                  status: {
                    type: Type.STRING,
                    enum: ['Active', 'Acquired', 'Shutdown'],
                  },
                  market_origin: {
                    type: Type.STRING,
                    enum: ['iranian', 'global'],
                  },
                  failure_reason: { type: Type.STRING, nullable: true },
                  source_url: { type: Type.STRING },
                  source_platform: { type: Type.STRING },
                  relevance_score: { type: Type.NUMBER },
                },
                required: [
                  'name',
                  'tagline',
                  'keywords',
                  'category_tags',
                  'business_model',
                  'pricing_tiers',
                  'funding_stage',
                  'status',
                  'market_origin',
                  'source_url',
                  'source_platform',
                  'relevance_score',
                ],
              },
            },
            sentiments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  company_name: { type: Type.STRING },
                  source_platform: { type: Type.STRING },
                  pain_category: { type: Type.STRING },
                  pain_point_summary: { type: Type.STRING },
                  raw_quote: { type: Type.STRING },
                  engagement_score: { type: Type.INTEGER },
                },
                required: [
                  'company_name',
                  'source_platform',
                  'pain_category',
                  'pain_point_summary',
                  'raw_quote',
                  'engagement_score',
                ],
              },
            },
          },
          required: ['companies', 'sentiments'],
        },
      },
    });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as Partial<ProcessedLiveCrawlPayload>;
  return {
    companies: Array.isArray(parsed.companies) ? parsed.companies : [],
    sentiments: Array.isArray(parsed.sentiments) ? parsed.sentiments : [],
  };
}

// ---------------------------------------------------------------------------
// MAIN ON-DEMAND LIVE CRAWL ENTRYPOINT (PRO SUBSCRIPTION)
// ---------------------------------------------------------------------------

export async function liveCrawlProjectsByKeywords(params: {
  intent: ExtractedIntent;
  keywordVector: number[];
  maxCompanies?: number;
}): Promise<{
  crawlQueriesUsed: string[];
  companies: RetrievedCompany[];
  sentiments: RetrievedSentiment[];
  topSimilarity: number;
  dataSparsity: 'rich' | 'sparse' | 'none';
  persianMatchCount: number;
  globalMatchCount: number;
}> {
  const { intent, keywordVector, maxCompanies = 8 } = params;
  const scope = intent.target_market_scope || 'global';

  const persianQueries = (intent.persian_search_queries ?? [])
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 3);

  const englishQueries = (intent.english_search_queries ?? [])
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, scope === 'persian' ? 1 : 2);

  // Fallback to concise SEO keywords if dedicated search queries weren't populated
  if (englishQueries.length === 0 && intent.seo_keywords.length > 0) {
    const firstEnglish = intent.seo_keywords.find((k) => !/[\u0600-\u06FF]/.test(k));
    if (firstEnglish) englishQueries.push(firstEnglish);
  }
  if (persianQueries.length === 0 && intent.seo_keywords.length > 0) {
    const persianKws = intent.seo_keywords.filter((k) => /[\u0600-\u06FF]/.test(k));
    for (const pk of persianKws.slice(0, 2)) {
      persianQueries.push(pk);
    }
  }

  const crawlQueriesUsed = Array.from(
    new Set([...persianQueries, ...englishQueries])
  );

  // Launch multi-source live crawls in parallel with independent fault tolerance
  const crawlTasks: Array<Promise<RawCrawlCandidate[]>> = [];

  for (const pq of persianQueries.slice(0, 2)) {
    crawlTasks.push(crawlCafebazaarLive(pq, scope === 'persian' ? 5 : 4));
    crawlTasks.push(
      crawlGoogleGroundingLive({
        query: pq,
        marketOrigin: 'iranian',
        maxSites: scope === 'persian' ? 4 : 2,
      })
    );
  }
  // Also run a 3rd Persian query on Cafebazaar specifically to maximize real Iranian app coverage
  if (persianQueries.length >= 3) {
    crawlTasks.push(crawlCafebazaarLive(persianQueries[2], 4));
  }
  if (persianQueries.length > 0 && scope !== 'global') {
    crawlTasks.push(crawlDigiatoLive(persianQueries[0], 2));
  }

  for (const eq of englishQueries) {
    crawlTasks.push(crawlHackerNewsLive(eq, scope === 'persian' ? 3 : 4));
    crawlTasks.push(
      crawlGoogleGroundingLive({
        query: eq,
        marketOrigin: 'global',
        maxSites: scope === 'persian' ? 3 : 4,
      })
    );
  }
  if (englishQueries.length > 0) {
    crawlTasks.push(crawlGitHubLive(englishQueries[0], 3));
  }

  const settled = await Promise.allSettled(crawlTasks);
  const allRaw: RawCrawlCandidate[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      allRaw.push(...res.value);
    }
  }

  // Deduplicate candidates while reserving dedicated slots for Cafebazaar so Google/Digiato never drown out Bazaar apps
  const seenKeys = new Set<string>();
  const cafebazaarPool: RawCrawlCandidate[] = [];
  const iranianWebPool: RawCrawlCandidate[] = [];
  const globalPool: RawCrawlCandidate[] = [];

  for (const cand of allRaw) {
    const urlKey = cand.url.replace(/\/+$/, '').toLowerCase();
    const titleKey = cand.title.trim().toLowerCase();
    const sourceKey = cand.source === 'Cafebazaar' ? 'bazaar' : 'web';
    if (
      seenKeys.has(urlKey) ||
      (titleKey && seenKeys.has(`${sourceKey}:t:${titleKey}`))
    ) {
      continue;
    }
    seenKeys.add(urlKey);
    if (titleKey) seenKeys.add(`${sourceKey}:t:${titleKey}`);

    if (cand.source === 'Cafebazaar') {
      cafebazaarPool.push(cand);
    } else if (cand.marketOrigin === 'iranian') {
      iranianWebPool.push(cand);
    } else {
      globalPool.push(cand);
    }
  }

  const maxBazaar = scope === 'global' ? 4 : 6;
  const maxIranianWeb = scope === 'persian' ? 5 : scope === 'both' ? 4 : 2;
  const maxGlobal = scope === 'global' ? 9 : scope === 'both' ? 7 : 5;
  const balancedCandidates = [
    ...cafebazaarPool.slice(0, maxBazaar),
    ...iranianWebPool.slice(0, maxIranianWeb),
    ...globalPool.slice(0, maxGlobal),
  ];

  // Process raw crawled candidates in a single fast lightweight LLM pass
  const processed = await processCrawledCandidatesWithLlm({
    intent,
    candidates: balancedCandidates,
    maxCompanies,
  });

  // Compute genuine cosine similarity between founder keywords and each crawled company's keywords
  let similarityScores: number[] = [];
  if (processed.companies.length > 0 && keywordVector.length > 0) {
    try {
      const kwTexts = processed.companies.map((c) =>
        c.keywords.length > 0 ? c.keywords.join(', ') : `${c.name}: ${c.tagline}`
      );
      const companyVectors = await embedBatch(kwTexts);
      similarityScores = companyVectors.map((vec, i) => {
        const cos = dotProduct(keywordVector, vec);
        const fallback = Math.max(
          0.65,
          Math.min(0.96, Number(processed.companies[i].relevance_score) || 0.78)
        );
        if (!Number.isFinite(cos) || cos <= 0) return fallback;
        // Blend vector cosine similarity with LLM relevance score so scores stay calibrated
        const blended = cos * 0.75 + fallback * 0.25;
        return Math.round(Math.max(0.55, Math.min(0.99, blended)) * 1000) / 1000;
      });
    } catch {
      similarityScores = processed.companies.map(
        (c) =>
          Math.round(
            Math.max(0.6, Math.min(0.96, Number(c.relevance_score) || 0.78)) *
              1000
          ) / 1000
      );
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const companyIdByName = new Map<string, string>();

  const companies: RetrievedCompany[] = processed.companies
    .slice(0, maxCompanies)
    .map((c, idx) => {
      const id = `live-${crypto.randomUUID()}`;
      companyIdByName.set(c.name.toLowerCase(), id);
      return {
        id,
        name: c.name.trim(),
        tagline: c.tagline.trim(),
        keywords: (c.keywords ?? []).slice(0, 12),
        categoryTags: (c.category_tags ?? []).slice(0, 5),
        businessModel: c.business_model || 'Other',
        pricingTiers:
          Array.isArray(c.pricing_tiers) && c.pricing_tiers.length > 0
            ? c.pricing_tiers
            : [{ tier: 'Standard', price_monthly: 'Unknown' }],
        fundingStage: c.funding_stage || 'Unknown',
        estimatedRevenueArr: c.estimated_revenue_arr ?? null,
        status: c.status || 'Active',
        marketOrigin: c.market_origin === 'iranian' ? 'iranian' : 'global',
        failureReason: c.failure_reason ?? null,
        similarity: similarityScores[idx] ?? 0.78,
        sourceUrl: isPublicSafeUrl(c.source_url) ? c.source_url : null,
        sourcePlatform: c.source_platform || 'Web Crawl',
      };
    })
    .sort((a, b) => b.similarity - a.similarity);

  const sentiments: RetrievedSentiment[] = processed.sentiments
    .filter((s) => (s.raw_quote ?? '').trim().length >= 15)
    .slice(0, 12)
    .map((s) => {
      const matchedId =
        companyIdByName.get((s.company_name ?? '').toLowerCase()) ?? null;
      return {
        id: `live-sent-${crypto.randomUUID()}`,
        companyId: matchedId,
        companyName: s.company_name || null,
        sourcePlatform: s.source_platform || 'Live Web Crawl',
        painPointSummary: s.pain_point_summary || s.raw_quote.slice(0, 140),
        painCategory: s.pain_category || 'User Friction',
        rawQuote: s.raw_quote.trim(),
        engagementScore: Math.max(
          5,
          Math.min(100, Math.round(Number(s.engagement_score) || 30))
        ),
        dateRecorded: todayIso,
        similarity: 0.82,
        matchType: matchedId ? 'linked_company' : 'semantic',
      };
    });

  const topSimilarity =
    companies.length > 0 ? companies[0].similarity : 0;
  const persianMatchCount = companies.filter(
    (c) => c.marketOrigin === 'iranian'
  ).length;
  const globalMatchCount = companies.filter(
    (c) => c.marketOrigin !== 'iranian'
  ).length;

  const dataSparsity: 'rich' | 'sparse' | 'none' =
    companies.length === 0
      ? 'none'
      : companies.length >= 3
      ? 'rich'
      : 'sparse';

  return {
    crawlQueriesUsed,
    companies,
    sentiments,
    topSimilarity,
    dataSparsity,
    persianMatchCount,
    globalMatchCount,
  };
}
