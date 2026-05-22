
# Acadify
---

## Screenshots

<p align="center">

  <img src="./screenshots/1.JPG" width="800" alt="Screenshot 1" />
  <img src="./screenshots/2.JPG" width="800" alt="Screenshot 2" />
  <img src="./screenshots/3.JPG" width="800" alt="Screenshot 3" />
  <img src="./screenshots/4.JPG" width="800" alt="Screenshot 4" />
  <img src="./screenshots/5.JPG" width="800" alt="Screenshot 5" />
  <img src="./screenshots/6.JPG" width="800" alt="Screenshot 6" />
  <img src="./screenshots/7.JPG" width="800" alt="Screenshot 7" />
  <img src="./screenshots/8.JPG" width="800" alt="Screenshot 8" />
  <img src="./screenshots/9.JPG" width="800" alt="Screenshot 9" />
  <img src="./screenshots/10.JPG" width="800" alt="Screenshot 10" />
  <img src="./screenshots/11.JPG" width="800" alt="Screenshot 11" />

</p>
Acadify is an AI-assisted education platform built with Next.js + Firebase. It includes an **AI Quiz Lab** that generates multiple-choice quizzes from PDF content using a **local Ollama instance**, with **real-time streaming progress**, quiz **timers**, and **PDF export**.

This README is designed to be a **single source of truth** for future documentation generation. It captures architecture, flows, configuration, and operational practices.

## Table of Contents

- Overview
- Key Features
- Tech Stack
- Local Development
- Configuration
- High-Level Architecture
- AI Quiz Generation (PDF → MCQs)
- Data Model (Firestore)
- UI/UX Notes
- Performance & Reliability Techniques
- Build & Deployment Notes
- Operational Guidance
- Security Notes
- Troubleshooting
- Scripts
- Roadmap / TODO
- Contributing

## Overview

Acadify provides:

- A teacher dashboard for managing classes and assessments.
- An AI Lab (Quiz Lab) to generate MCQs from PDF files.
- A quiz-taking experience for students, including timers.
- Export capabilities (print-to-PDF) for generated quizzes.

## Key Features

### Teacher Features

- AI Quiz Lab
  - Upload a PDF.
  - Set difficulty.
  - Set a custom number of questions.
  - Configure quiz timer duration (minutes).
  - Optional quiz expiration date.
  - Provide a custom quiz title.
  - Generate MCQs with streaming progress (e.g., 3/10).
  - Save quiz + questions to Firestore.
  - Export generated quiz as a PDF.

### Student Features

- Quiz-taking interface with timers and progress UI.

## Tech Stack

- Frontend
  - Next.js 15 (App Router)
  - React 19
  - TailwindCSS
  - Radix UI (via shadcn/ui primitives)
  - Lucide icons

- Backend
  - Next.js route handlers (`src/app/api/*`)
  - Firebase Auth + Firestore
  - Non-blocking Firestore updates helper (`src/firebase/non-blocking-updates`)

- AI / Generation
  - Local Ollama (HTTP API)
  - `axios` for model calls
  - PDF text extraction via `pdf-parse`



## Local Development

### Prerequisites

- Node.js (Latest LTS recommended)
- A Firebase project with:
  - Firestore enabled
  - Authentication enabled
- Ollama installed and running locally

### Install

```bash
npm install
```

### Run the app

```bash
npm run dev
```

The dev server runs on port `9002` (see `package.json`).

### Run Genkit (optional)

```bash
npm run genkit:dev
```

or

```bash
npm run genkit:watch
```

## Configuration

> Note: This repo currently does not include a committed `.env` file. You should create one locally.

### Environment variable template

Create a local `.env.local` (recommended for Next.js) and add only what you need.

```bash
# Ollama (MCQ generation)
OLLAMA_URL=http://127.0.0.1:11434/api/generate
OLLAMA_MODEL=phi3:mini
OLLAMA_TIMEOUT_MS=180000


```

Do not commit secrets.

### Ollama configuration

The quiz generator uses Ollama’s `POST /api/generate` endpoint.

Environment variables (optional):

- `OLLAMA_URL`
  - Default: `http://127.0.0.1:11434/api/generate`
- `OLLAMA_MODEL`
  - Default: `phi3:mini`
- `OLLAMA_TIMEOUT_MS`
  - Default (non-streaming generator): `120000`
  - Default (streaming generator): `180000`

Operational requirement:

- Ensure Ollama is running before generating quizzes.


Genkit initialization is guarded so the app can still run without these keys.

### Firebase configuration

Firebase initialization happens in `src/firebase/index.ts`:

- In production, Firebase App Hosting can inject required options when calling `initializeApp()` with no args.
- In development, the app falls back to `firebaseConfig` from `src/firebase/config`.

Ensure your Firebase config is correctly set for local development.

### Firestore rules

Current `firestore.rules` is permissive for development:

```text
allow read, write: if true;
```

Do not ship permissive rules to production.

## High-Level Architecture

### Frontend pages (key)

- `src/app/dashboard/ai-lab/page.tsx`
  - Teacher-facing UI for AI generation + manual quiz creation.

### API routes (key)

- `POST /api/generate-quiz`
  - Non-streaming quiz generation (JSON response).

- `POST /api/generate-quiz-stream`
  - Streaming (SSE) quiz generation.
  - Sends progress events (`completed/total`) and final `complete` payload.
  - Includes in-memory cache (TTL 10 minutes).

### Core libraries

- `src/lib/quiz-generator/pdf.ts`
  - Extract + normalize PDF text (removes repeated headers/footers, page numbers; caps text length).

- `src/lib/quiz-generator/ollama.ts`
  - Non-streaming quiz generation.

- `src/lib/quiz-generator/ollama-stream.ts`
  - Streaming generation + incremental parsing + dedupe + hard caps.
  - Includes:
    - stop sequences
    - abort early when enough questions are detected
    - explanation repair step (fills missing explanations via a follow-up call)

- `src/lib/quiz-generator/pdf-export.ts`
  - Client-side export via `window.open` + browser print-to-PDF.

## AI Quiz Generation (PDF → MCQs)

### Inputs

- PDF file (`file`)
- Difficulty (`easy | medium | hard`)
- Number of questions (`1..20`)
- Quiz title (optional; defaults to filename)
- Timer duration in minutes (`1..120`)
- Expiration date (optional)
- Optional class assignment

### Non-streaming endpoint (JSON)

`POST /api/generate-quiz`

- Use this if you want a single JSON response rather than progress updates.
- Request: `multipart/form-data`
  - `file`: PDF
  - `difficulty`: `easy | medium | hard`
  - `numberOfQuestions`: `1..20`

Response (example):

```json
{
  "quiz": [
    {
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctAnswer": "B",
      "explanation": "...",
      "difficulty": "medium"
    }
  ],
  "extractedTextLength": 1234
}
```

### Streaming endpoint contract (SSE)

`POST /api/generate-quiz-stream` streams `text/event-stream` messages:

- `progress`
  - `{ type: "progress", completed: number, total: number, question?: GeneratedMcq }`
- `complete`
  - `{ type: "complete", questions: GeneratedMcq[] }`
- `error`
  - `{ type: "error", error: string }`

Frontend behavior:

- Uses `progress` events for UI only.
- Uses the final `complete` payload for saving/display.
- Dedupes + slices again as a safety guard.

Request: `multipart/form-data`

- `file`: PDF
- `difficulty`: `easy | medium | hard`
- `numberOfQuestions`: `1..20`

Notes:

- This endpoint includes a 10-minute in-memory cache keyed by `(difficulty, numberOfQuestions, extractedText)`.
- On cache hit, progress is replayed quickly and `complete` returns immediately.

### Generation reliability rules

The generator enforces:

- Exactly N questions (hard cap)
- Deduplication by normalized question text
- Explanations must be present
  - If missing, a repair step requests one-line explanations from the model

### Performance optimizations implemented

## Performance & Reliability Techniques

- Prompt contains strict format rules to reduce post-processing.
- Stop sequences prevent the model from producing extra questions.
- `AbortController` cancels streaming once enough unique questions are detected.
- In-memory caching in `/api/generate-quiz-stream` for repeated runs.
- PDF normalization removes noisy repeated headers/footers/page numbers.

## Build & Deployment Notes

### Next.js / Turbopack

- Dev uses Turbopack (`next dev --turbopack -p 9002`).
- Route handlers run on the server (Node.js runtime).

### `pdf-parse` in route handlers

Some dependency graphs can cause Turbopack to fail resolving `pdf-parse` when it is statically imported.

Implementation detail:

- `src/lib/quiz-generator/pdf.ts` loads `pdf-parse` via `createRequire()` at runtime.
- This avoids build-time module resolution issues in App Router API routes.

### Firestore rules

`firestore.rules` is currently permissive for development. Replace it before production.

## Operational Guidance

### Recommended usage limits

- PDFs: 1–2 pages for best speed.
- Questions: 1–20 per generation.

### Observability

- Streaming quiz generation emits progress via SSE. Use the browser DevTools Network tab to inspect the stream.
- Server errors are surfaced to the UI as `HTTP <status>` with backend details.

## Data Model (Firestore)

> Collection names and field shapes are derived from the current UI save logic in `src/app/dashboard/ai-lab/page.tsx`.

### `quizzes` (collection)

Document fields (typical):

- `id` (string)
- `title` (string)
- `description` (string)
- `creatorId` (string)
- `overallDifficulty` (string)
- `createdAt` (ISO string)
- `updatedAt` (ISO string)
- `classIds` (string[])
- `isAiGenerated` (boolean)
- `timerDurationMinutes` (number)
- `expirationDate` (string | null)

### `quizzes/{quizId}/questions` (subcollection)

Document fields (typical):

- `id` (string)
- `quizId` (string)
- `text` (string)
- `options` (string[])
- `correctAnswerIndex` (number)
- `explanation` (string)
- `difficulty` (string)
- `createdAt` (ISO string)
- `updatedAt` (ISO string)

### `classes` (collection)

The AI Lab can assign a quiz to a class:

- The class document is updated to append `quizIds`.

## UI/UX Notes

### Loading / Progress

- During generation, the UI shows:
  - `Generating questions...`
  - a progress bar
  - `completed/total` question indicator

### Quiz title

- Teachers can set a custom quiz title.
- If not provided, the title defaults to `Quiz: <pdf filename>`.

### PDF export

- Export uses a new window + print dialog.
- Users save as PDF using the browser’s “Save as PDF” option.
- Popup blockers can prevent export.

## Security Notes

- Firestore rules are currently open (`allow read, write: if true`). This is suitable only for local development.
- Production should implement role-based access:
  - teacher writes/reads their own classes/quizzes
  - students read assigned quizzes and submit results

## Troubleshooting

### Quiz generation fails or times out

- Confirm Ollama is running.
- Use a smaller PDF (1–2 pages recommended).
- Reduce the number of questions.
- Ensure `OLLAMA_URL` points to the correct host/port.

### Troubleshooting matrix

| Symptom | Likely cause | What to check | Fix |
|---|---|---|---|
| `Failed to start generation (HTTP 500)` | Server-side PDF parse or Ollama call threw | Dev server terminal logs; API response body | Fix PDF parsing dependency/worker issues; ensure Ollama is reachable |
| `Unable to reach Ollama...` | Ollama not running / wrong URL | `OLLAMA_URL`, local Ollama service | Start Ollama; correct `OLLAMA_URL` |
| Progress reaches N but completes slowly | Explanation repair step running | Watch the final `complete` delay | Reduce PDF size; keep question count lower; ensure model responds quickly |
| Duplicate questions | Model repetition / noisy PDF | Check PDF headers/footers; ensure updated `normalizePdfText` is deployed | Use shorter PDFs; rely on dedupe and missing-question retry |
| PDF export does nothing | Popup blocked | Browser popup settings | Allow popups; retry export |

### Progress shows but quiz never completes

- The streaming endpoint emits `complete` at the end.
- If the request is aborted early (because N questions were reached), the generator finalizes and emits `complete` as well.

### PDF export does nothing

- Allow popups for the site.
- The export uses `window.open()` and triggers a print dialog.

## Scripts

From `package.json`:

- `npm run dev`
  - `next dev --turbopack -p 9002`
- `npm run build`
  - `next build`
- `npm run start`
  - `next start`
- `npm run lint`
  - `next lint`
- `npm run typecheck`
  - `tsc --noEmit`
- `npm run genkit:dev`
- `npm run genkit:watch`

## Roadmap / TODO

- Replace permissive `firestore.rules` with production-ready rules.
- Add server-side PDF export (true PDF generation library) if needed.
- Add persistence for generation cache (optional) if serverless environment resets memory frequently.
- Consider structured JSON output from Ollama + schema validation (improves reliability and reduces parsing complexity).

## Contributing

### Development workflow

- Keep changes small and focused.
- Prefer implementing features behind existing routes/components rather than adding new parallel flows.

### Code organization guidelines

- API routes live under `src/app/api/*`.
- Quiz generation logic lives under `src/lib/quiz-generator/*`.
- UI primitives live under `src/components/ui/*`.

### Quality checklist

- `npm run lint`
- `npm run typecheck`
- Verify:
  - `/api/generate-quiz` works
  - `/api/generate-quiz-stream` streams progress and completes
  - Firestore saves quiz + questions
