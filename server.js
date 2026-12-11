import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const MODEL_CANDIDATES = [PRIMARY_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const MAX_RAW_TEXT_LENGTH = 20000;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SYSTEM_INSTRUCTION = `You are BriefReady, a principal technical producer and solutions architect who transforms informal, messy, or incomplete client project requests into a comprehensive, realistic, actionable 6-part project brief.

Analyze the user's raw project request thoroughly and return strictly valid JSON matching the schema. Be detailed, specific, and exhaustive—avoid generic filler:
1. domain: A concise, tailored project category (e.g., "Mobile App", "E-Commerce Store", "AI / SaaS App", "UI/UX & Portfolio", "Marketing Website", "Internal Tooling", "API & Backend Platform").
2. clarityPct: An integer from 0 to 100 scoring how clear and actionable the request is across scope, features, timeline, assets, and completion criteria.
3. confirmed: Thorough list of all explicitly stated requirements, platforms, features, integrations, target users, and constraints (never invent or assume unstated facts).
4. unclear: Every ambiguous word, vague phrase, or subjective term formatted strictly as: "\\"<phrase>\\" — <why it needs clarification and what concrete options exist>".
5. missing: 5 to 8+ high-impact missing technical, architecture, authentication, data privacy, integration, timeline, budget, content, testing, or deployment decisions needed before kickoff.
6. quotes: Verbatim sentences or key clauses copied directly from the request.
7. checklist: 6 to 10 concrete, tailored, end-to-end project deliverables (covering discovery, design, core build, integrations, QA/security, and launch) as { "text": string, "done": false }.
8. questions: 6 to 8 specific, polite, high-leverage clarification questions grouped around scope, UX, tech/data, timeline, and budget to send directly to the client.`;

const BRIEF_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    domain: {
      type: Type.STRING,
      description: 'Tailored project category such as Mobile App, E-Commerce Store, AI / SaaS App, UI/UX & Portfolio.',
    },
    clarityPct: {
      type: Type.INTEGER,
      description: 'Clarity score from 0 to 100 based on scope, features, timeline, assets, and completion criteria.',
    },
    confirmed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Explicitly stated requirements only—no invented facts.',
    },
    unclear: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Ambiguous words/phrases formatted as "<phrase>" — <why it needs clarification>.',
    },
    missing: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'High-impact missing technical, timeline, content, or business decisions.',
    },
    quotes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Verbatim sentences from the request.',
    },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          done: { type: Type.BOOLEAN },
        },
        required: ['text', 'done'],
      },
      description: 'Tailored project deliverables.',
    },
    questions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Specific client clarification questions.',
    },
  },
  required: [
    'domain',
    'clarityPct',
    'confirmed',
    'unclear',
    'missing',
    'quotes',
    'checklist',
    'questions',
  ],
};

function hasValidApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'your_gemini_api_key_here');
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function normalizeBrief(raw) {
  const clarity = Number.isFinite(Number(raw?.clarityPct))
    ? Math.max(0, Math.min(100, Math.round(Number(raw.clarityPct))))
    : 0;

  const checklist = Array.isArray(raw?.checklist)
    ? raw.checklist
        .map((item) => ({
          text: typeof item?.text === 'string' ? item.text.trim() : '',
          done: false,
        }))
        .filter((item) => item.text.length > 0)
    : [];

  return {
    domain: typeof raw?.domain === 'string' && raw.domain.trim() ? raw.domain.trim() : 'General Project',
    clarityPct: clarity,
    confirmed: normalizeStringArray(raw?.confirmed),
    unclear: normalizeStringArray(raw?.unclear),
    missing: normalizeStringArray(raw?.missing),
    quotes: normalizeStringArray(raw?.quotes),
    checklist,
    questions: normalizeStringArray(raw?.questions),
  };
}

async function generateBriefWithModel(ai, model, rawText) {
  const response = await ai.models.generateContent({
    model,
    contents: rawText,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: BRIEF_RESPONSE_SCHEMA,
    },
  });

  const text = response?.text;
  if (!text) {
    throw new Error(`Empty response returned by ${model}.`);
  }

  return normalizeBrief(JSON.parse(text));
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerApiKey: hasValidApiKey(),
    model: PRIMARY_MODEL,
  });
});

app.post('/api/analyze', async (req, res) => {
  const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';

  if (!rawText) {
    return res.status(400).json({
      error: 'Request body must include a non-empty "rawText" string.',
    });
  }

  if (rawText.length > MAX_RAW_TEXT_LENGTH) {
    return res.status(400).json({
      error: `"rawText" exceeds the maximum length of ${MAX_RAW_TEXT_LENGTH} characters.`,
    });
  }

  if (!hasValidApiKey()) {
    return res.status(500).json({
      error: 'Server GEMINI_API_KEY is not configured.',
    });
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });

  let lastError = null;
  for (const model of MODEL_CANDIDATES) {
    try {
      const brief = await generateBriefWithModel(ai, model, rawText);
      return res.json({ brief, modelUsed: model });
    } catch (err) {
      lastError = err;
      const msg = err?.message || '';
      const isAuthError = err?.status === 401 || /API key not valid|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED/i.test(msg);
      if (isAuthError) {
        return res.status(401).json({
          error: 'Invalid GEMINI_API_KEY. Update GEMINI_API_KEY in .env with an active Google AI Studio key and restart the server.',
          details: msg,
        });
      }
      console.warn(`Model (${model}) failed, trying next fallback:`, msg);
    }
  }

  console.error('All Gemini models failed:', lastError);
  const rawMessage = lastError?.message || 'Upstream model error';
  const isBusy = lastError?.status === 503 || /high demand|UNAVAILABLE/i.test(rawMessage);
  return res.status(isBusy ? 503 : 502).json({
    error: isBusy
      ? 'Gemini is temporarily busy due to high demand. Please try again in a moment.'
      : 'Failed to analyze project request with Gemini.',
    details: rawMessage,
  });
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`BriefReady server listening on http://localhost:${PORT}`);
  });
}

export default app;
