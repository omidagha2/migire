import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

export const FLASH_LITE_MODEL = 'gemini-3.1-flash-lite';
export const REASONING_MODEL = 'gemini-4-hydrogen';
export const EMBEDDING_MODEL = 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 768;

let _aiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets.'
    );
  }
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return _aiClient;
}

export function normalizeVector(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    norm += vec[i] * vec[i];
  }
  norm = Math.sqrt(norm);
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

export function isTransientOverloadError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('high usage') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('500') ||
    msg.includes('internal') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed')
  );
}

export function isAuthOrInvalidRequestError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
  return (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('INVALID_ARGUMENT') ||
    msg.includes('400') ||
    msg.includes('403')
  );
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 4,
  baseDelayMs = 900
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (isAuthOrInvalidRequestError(err) || attempt === maxAttempts) {
        throw err;
      }
      const overloadBoost = isTransientOverloadError(err) ? 1.5 : 1;
      const delay = Math.min(
        8000,
        baseDelayMs * Math.pow(2, attempt - 1) * overloadBoost +
          Math.random() * 400
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

function getFallbackModels(primaryModel: string): string[] {
  if (primaryModel === FLASH_LITE_MODEL) {
    return [FLASH_LITE_MODEL, REASONING_MODEL];
  }
  if (primaryModel === REASONING_MODEL) {
    return [REASONING_MODEL, FLASH_LITE_MODEL];
  }
  return [primaryModel, REASONING_MODEL, FLASH_LITE_MODEL];
}

function adaptConfigForModel(
  model: string,
  config: GenerateContentParameters['config']
): GenerateContentParameters['config'] {
  if (!config) return config;
  const thinkingLevel = config.thinkingConfig?.thinkingLevel;
  // gemini-4-hydrogen does not support ThinkingLevel.MINIMAL (returns 400); upgrade to LOW cleanly
  if (
    model === REASONING_MODEL &&
    thinkingLevel === ThinkingLevel.MINIMAL
  ) {
    return {
      ...config,
      thinkingConfig: {
        ...config.thinkingConfig,
        thinkingLevel: ThinkingLevel.LOW,
      },
    };
  }
  return config;
}

/**
 * Calls ai.models.generateContent with overload-aware exponential backoff and
 * automatic fallback between active Gemini text models when a model reports
 * transient high usage (503 UNAVAILABLE) or rate-limit pressure (429).
 */
export async function generateContentWithFallback(
  params: GenerateContentParameters
): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  const candidates = getFallbackModels(params.model);
  let lastError: unknown;

  for (let idx = 0; idx < candidates.length; idx++) {
    const model = candidates[idx];
    const isLastModel = idx === candidates.length - 1;
    const attemptsForModel = isLastModel ? 3 : 2;
    const adaptedConfig = adaptConfigForModel(model, params.config);

    try {
      return await withRetry(
        () =>
          ai.models.generateContent({
            ...params,
            model,
            config: adaptedConfig,
          }),
        attemptsForModel,
        1000
      );
    } catch (err) {
      lastError = err;
      if (isAuthOrInvalidRequestError(err) || isLastModel) {
        throw err;
      }
      if (isTransientOverloadError(err)) {
        console.warn(
          `[Gemini] Model "${model}" hit transient high usage/overload; falling back to "${candidates[idx + 1]}".`
        );
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export function formatGeminiUserError(
  err: unknown,
  language: 'fa' | 'en' = 'fa'
): string {
  if (isTransientOverloadError(err)) {
    return language === 'en'
      ? 'The AI service is temporarily experiencing high traffic. Please wait a few seconds and try again.'
      : 'سرویس هوش مصنوعی به‌صورت موقت با ترافیک بالا مواجه است. لطفاً چند ثانیه صبر کرده و دوباره تلاش کنید.';
  }
  return err instanceof Error && err.message
    ? err.message
    : language === 'en'
    ? 'Validation failed. Please try again.'
    : 'خطا در اجرای تحلیل رخ داد. لطفاً دوباره تلاش کنید.';
}

export async function embedText(text: string): Promise<number[]> {
  const ai = getGeminiClient();
  const cleanText = text.trim().slice(0, 6000);
  return withRetry(async () => {
    const result = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: cleanText,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    const values = result.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error('Embedding model returned an empty vector.');
    }
    return normalizeVector(values);
  });
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = new Array(texts.length);
  const concurrency = 6;

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    const vectors = await Promise.all(
      slice.map((text) => embedText(text.trim().slice(0, 4000)))
    );
    for (let j = 0; j < vectors.length; j++) {
      results[i + j] = vectors[j];
    }
  }

  return results;
}
