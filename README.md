# BriefReady

**Raw Idea. To Realistic Work.**

BriefReady is a full-stack, Vercel-ready Node.js, Express, and Google Gemini web application that turns informal, messy, or incomplete client project requests into a structured, editable 6-part project brief.

---

## Features

- **Structured AI Brief Generation (`/api/analyze`)**: Uses `@google/genai` (`ai.models.generateContent`) with `gemini-4-hydrogen` (and automatic `gemini-3.5-flash-lite` fallback) plus strict JSON schema enforcement (`responseMimeType: 'application/json'`, `responseSchema`).
- **6-Part Editable Output Grid**:
  1. **Confirmed Requirements** — explicitly stated requirements only (inline editable, add/delete)
  2. **Unclear Wording** — ambiguous phrases with clarification reasons (inline editable, add/delete)
  3. **Missing Decisions** — high-impact technical, timeline, content, or business gaps (inline editable, add/delete)
  4. **Relevant Quotations** — verbatim sentences from the client's request
  5. **Deliverables Checklist** — tailored deliverables with interactive completion checkboxes (inline editable, add/delete)
  6. **Client Clarification Questions** — targeted questions with one-click **Copy Questions** (inline editable, add/delete)
- **Clarity Score & History**: Dynamic `0%–100%` **Clarity Score** bar and **Previous Projects** history persisted in `localStorage` (`briefready_saved_projects_v1`, up to 12 briefs).
- **Export & Copy**: One-click **Export .md** download and **Copy Full Brief** to clipboard.
- **3D Glassmorphism UI**:
  - Full-viewport Three.js r128 WebGL scene (`#bg-3d-canvas`) with a 90-particle constellation, 8 floating wireframe polyhedra, and mouse/scroll parallax (disabled when `prefers-reduced-motion: reduce`).
  - Slim hero section with a dual-ring 3D gyroscopic core, floating status chips, and an overlapping cyan-blue glowing **Paste Your Request** card with a multi-color iridescent scanning beam during analysis.

---

## Tech Stack

- **Backend**: Node.js (`22.x`), Express (`^4.21.2`), `dotenv` (`^16.4.5`), `@google/genai` (`^3.8.0`)
- **Frontend**: HTML5, Tailwind CSS (`3.4.17` CDN), Three.js (`r128` CDN), Vanilla JavaScript
- **Deployment**: Vercel Serverless Functions (`api/index.js`, `api/[...slug].js`, `vercel.json`)

---

## Project Structure

```text
├── api/
│   ├── [...slug].js      # Vercel catch-all serverless handler for /api/*
│   └── index.js          # Vercel root /api handler
├── public/
│   └── index.html        # Single-page frontend (Tailwind CSS + Three.js r128)
├── server.js             # Express server + Gemini API integration (exports app)
├── package.json          # ESM configuration and dependencies
├── vercel.json           # Vercel deployment configuration
├── .env.example          # Environment variable template
└── .gitignore            # Ignores node_modules/, .env, .env.local, .vercel
```

---

## API Endpoints

- `GET /api/health`
  Returns `{ ok: true, hasServerApiKey: boolean, model: "gemini-4-hydrogen" }`.
- `POST /api/analyze`
  Accepts `{ rawText }` (non-empty string up to 20,000 characters) and returns `{ brief, modelUsed }` where `brief` contains:
  `domain`, `clarityPct`, `confirmed`, `unclear`, `missing`, `quotes`, `checklist`, and `questions`.

---

## Running Locally

1. **Install dependencies** (in Windows PowerShell, use `npm.cmd` if `npm.ps1` is blocked by execution policy):
   ```powershell
   npm.cmd install
   ```
2. **Configure environment variables**:
   Create a `.env` file in the project root (based on `.env.example`):
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   PORT=3000
   ```
3. **Start the server**:
   ```powershell
   npm.cmd start
   ```
   *(Or `node server.js`, or `npm.cmd run dev` for watch mode.)*
4. Open **http://localhost:3000** in your browser.

---

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it into Vercel.
2. In **Vercel Project Settings -> Environment Variables**, add `GEMINI_API_KEY` with your Google AI Studio API key for Production, Preview, and Development.
3. Deploy — `api/[...slug].js` and `api/index.js` route `/api/*` requests to `server.js` automatically while `public/index.html` is served as the frontend.
