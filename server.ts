import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { updateUserSubscription } from './src/db/users.ts';
import {
  deleteUserReport,
  getUserReportById,
  incrementSponsorClick,
  listUserReports,
  saveValidationReport,
} from './src/db/reports.ts';
import { fetchDatabaseExplorerData } from './src/db/explorer.ts';
import { ensureDatabaseSeeded } from './src/server/seed.ts';
import {
  extractStructuredIntent,
  findSimilarProjectsByKeywords,
  runValidationPipeline,
} from './src/server/pipeline.ts';
import {
  formatGeminiUserError,
  isTransientOverloadError,
} from './src/server/gemini.ts';
import type {
  AnalysisMode,
  ExplorerTableName,
  Language,
} from './src/types/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function serializeUserProfile(dbUser: NonNullable<AuthRequest['dbUser']>) {
  return {
    uid: dbUser.uid,
    email: dbUser.email,
    displayName: dbUser.displayName,
    photoUrl: dbUser.photoUrl,
    subscriptionTier: dbUser.subscriptionTier === 'pro' ? 'pro' : 'free',
    subscriptionPlan: dbUser.subscriptionPlan ?? null,
    subscriptionUpdatedAt: dbUser.subscriptionUpdatedAt
      ? dbUser.subscriptionUpdatedAt.toISOString()
      : null,
  };
}

async function startServer() {
  const app = express();
  const PORT =
    process.env.NODE_ENV === 'production'
      ? Number(process.env.PORT) || 3000
      : 3000;

  app.use(express.json({ limit: '1mb' }));

  // Current authenticated user & subscription profile
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.dbUser) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      res.json({ user: serializeUserProfile(req.dbUser) });
    } catch (error: any) {
      console.error('Failed to load profile:', error);
      res.status(500).json({ error: error.message || 'Failed to load profile' });
    }
  });

  // Update Pro / Free subscription status (persisted in PostgreSQL)
  app.post('/api/subscription', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const { tier, plan } = req.body as {
        tier?: string;
        plan?: string | null;
      };

      if (tier !== 'free' && tier !== 'pro') {
        return res
          .status(400)
          .json({ error: 'Invalid subscription tier. Expected "free" or "pro".' });
      }
      const normalizedPlan =
        tier === 'pro'
          ? plan === 'annual'
            ? 'annual'
            : 'monthly'
          : null;

      const updated = await updateUserSubscription(
        req.user.uid,
        tier,
        normalizedPlan
      );
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json({ user: serializeUserProfile(updated) });
    } catch (error: any) {
      console.error('Failed to update subscription:', error);
      res
        .status(500)
        .json({ error: error.message || 'Failed to update subscription' });
    }
  });

  // List saved validation reports for authenticated user
  app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const reports = await listUserReports(req.user.uid);
      res.json({ reports });
    } catch (error: any) {
      console.error('Failed to list reports:', error);
      res.status(500).json({ error: error.message || 'Failed to load reports' });
    }
  });

  // Load single saved report
  app.get('/api/reports/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const reportId = String(req.params.id ?? '');
      if (!UUID_REGEX.test(reportId)) {
        return res.status(400).json({ error: 'Invalid report identifier' });
      }

      const report = await getUserReportById(req.user.uid, reportId);
      if (!report) {
        return res.status(404).json({ error: 'Report not found' });
      }
      res.json({ report });
    } catch (error: any) {
      console.error('Failed to fetch report:', error);
      res.status(500).json({ error: error.message || 'Failed to load report' });
    }
  });

  // Delete saved report
  app.delete('/api/reports/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const reportId = String(req.params.id ?? '');
      if (!UUID_REGEX.test(reportId)) {
        return res.status(400).json({ error: 'Invalid report identifier' });
      }

      const deleted = await deleteUserReport(req.user.uid, reportId);
      if (!deleted) {
        return res.status(404).json({ error: 'Report not found' });
      }
      res.json({ deleted: true });
    } catch (error: any) {
      console.error('Failed to delete report:', error);
      res.status(500).json({ error: error.message || 'Failed to delete report' });
    }
  });

  // Track contextual sponsor ad click in Technical Analysis section
  app.post('/api/sponsors/:id/click', requireAuth, async (req: AuthRequest, res) => {
    const sponsorId = String(req.params.id ?? '');
    if (UUID_REGEX.test(sponsorId)) {
      await incrementSponsorClick(sponsorId);
    }
    res.json({ ok: true });
  });

  // Read-only Database Explorer endpoint (authenticated)
  const ALLOWED_EXPLORER_TABLES = new Set<ExplorerTableName>([
    'companies',
    'sentiments',
    'trends',
    'benchmarks',
    'sponsors',
    'reports',
  ]);

  app.get('/api/db-explorer', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const rawTable = String(req.query.table ?? 'companies');
      const table: ExplorerTableName = ALLOWED_EXPLORER_TABLES.has(
        rawTable as ExplorerTableName
      )
        ? (rawTable as ExplorerTableName)
        : 'companies';
      const search = String(req.query.q ?? '').slice(0, 120);
      const rawOrigin = String(req.query.origin ?? 'all');
      const origin: 'all' | 'iranian' | 'global' =
        rawOrigin === 'iranian' || rawOrigin === 'global' ? rawOrigin : 'all';

      const data = await (async () => {
        await ensureDatabaseSeeded();
        return fetchDatabaseExplorerData({
          table,
          search,
          origin,
          userUid: req.user!.uid,
        });
      })();
      res.json(data);
    } catch (error: any) {
      console.error('Database explorer query failed:', error);
      res
        .status(500)
        .json({ error: error.message || 'Failed to query database' });
    }
  });

  // Quick Idea Similarity Check (Free & Pro): Returns ONLY matched project names & idea similarity scores
  app.post(
    '/api/similarity-check',
    requireAuth,
    async (req: AuthRequest, res) => {
      if (!req.user?.uid || !req.dbUser) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const { brief, language } = req.body as {
        brief?: string;
        language?: string;
      };

      const trimmedBrief = (brief ?? '').trim();
      if (trimmedBrief.length < 20) {
        return res.status(400).json({
          error:
            language === 'en'
              ? 'Please enter at least 20 characters describing your startup idea.'
              : 'لطفاً حداقل ۲۰ کاراکتر درباره ایده استارتاپ خود بنویسید.',
        });
      }
      if (trimmedBrief.length > 6000) {
        return res.status(400).json({
          error:
            language === 'en'
              ? 'Brief exceeds maximum length of 6,000 characters.'
              : 'متن شرح ایده نباید بیش از ۶٬۰۰۰ کاراکتر باشد.',
        });
      }

      try {
        await ensureDatabaseSeeded();
        const intent = await extractStructuredIntent(trimmedBrief);
        const matchResult = await findSimilarProjectsByKeywords({
          seoKeywords: intent.seo_keywords,
          coreProblem: intent.core_problem,
          limit: 5,
        });

        res.json({
          brief: trimmedBrief,
          matches: matchResult.companies.map((c) => ({
            id: c.id,
            name: c.name,
            similarity: c.similarity,
            marketOrigin: c.marketOrigin,
          })),
        });
      } catch (error: any) {
        console.error('Similarity check error:', error);
        const lang = language === 'en' ? 'en' : 'fa';
        res.status(isTransientOverloadError(error) ? 503 : 500).json({
          error: formatGeminiUserError(error, lang),
        });
      }
    }
  );

  // Full 4-Step Advanced Analysis Pipeline (Pro Subscribers Only, SSE)
  app.post('/api/validate', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user?.uid || !req.dbUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { brief, language } = req.body as {
      brief?: string;
      language?: string;
      analysisMode?: string;
    };

    const trimmedBrief = (brief ?? '').trim();
    if (trimmedBrief.length < 20) {
      return res.status(400).json({
        error:
          language === 'en'
            ? 'Please enter at least 20 characters describing your startup idea.'
            : 'لطفاً حداقل ۲۰ کاراکتر درباره ایده استارتاپ خود بنویسید.',
      });
    }
    if (trimmedBrief.length > 6000) {
      return res.status(400).json({
        error:
          language === 'en'
            ? 'Brief exceeds maximum length of 6,000 characters.'
            : 'متن شرح ایده نباید بیش از ۶٬۰۰۰ کاراکتر باشد.',
      });
    }

    const resolvedLanguage: Language = language === 'en' ? 'en' : 'fa';

    // SERVER-SIDE SUBSCRIPTION GATE: Advanced Analysis never triggers for Free users
    if (req.dbUser.subscriptionTier !== 'pro') {
      return res.status(403).json({
        code: 'PRO_REQUIRED',
        error:
          resolvedLanguage === 'en'
            ? 'Advanced Analysis requires an active Pro subscription.'
            : 'تحلیل پیشرفته ویژه کاربران دارای اشتراک پرو است.',
      });
    }

    const resolvedMode: AnalysisMode = 'extra';

    // Stream real pipeline progress via Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (eventName: string, payload: unknown) => {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        // ignore if socket closed
      }
    }, 8000);

    try {
      // Ensure market database tables & pgvector embeddings are populated lazily if empty
      await ensureDatabaseSeeded();

      const pipelineOutput = await runValidationPipeline({
        rawBrief: trimmedBrief,
        language: resolvedLanguage,
        analysisMode: resolvedMode,
        onProgress: (progress) => {
          sendEvent('step', progress);
        },
      });

      const saved = await saveValidationReport({
        userUid: req.user.uid,
        title:
          pipelineOutput.finalReport.report_title ||
          trimmedBrief.slice(0, 80),
        rawBrief: trimmedBrief,
        language: resolvedLanguage,
        analysisMode: resolvedMode,
        extractedIntent: pipelineOutput.intent,
        retrievalSummary: pipelineOutput.retrieval,
        costEstimate: pipelineOutput.costEstimate,
        matchedSponsors: pipelineOutput.matchedSponsors,
        finalReport: pipelineOutput.finalReport,
      });

      sendEvent('complete', { report: saved });
      res.end();
    } catch (error: any) {
      console.error('Validation pipeline error:', error);
      const rawMsg = formatGeminiUserError(error, resolvedLanguage);
      sendEvent('pipeline_error', { error: rawMsg });
      res.end();
    } finally {
      clearInterval(heartbeat);
    }
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Migireh server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
