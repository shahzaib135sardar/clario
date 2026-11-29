# Clario

Clario is a document-intelligence workspace for turning business, research, legal, technical, and other documents into useful answers and work products.

## What's implemented

| Milestone | Status |
| --- | --- |
| 1. Frontend shell | Complete |
| 2. Supabase auth, schema, RLS | Complete |
| 3. Client-side extraction, validated private R2 uploads, real listing/deletion | Complete |
| 4. Authenticated, rate-limited, document-grounded chat | Complete |
| 5. AI summaries, charts (Recharts), action plans, made on request inside the chat | Complete |
| 6. Editable PowerPoint generation (pptxgenjs), also on request in the chat | Complete |
| Voice tutor ("Teach me", speak and listen, browser speech) | Complete |
| Employer job postings ("Post a job") shown to job seekers | Complete |
| Extra: Resume analyzer (Groq) | Complete |
| Extra: Pluggable external chatbot provider | Complete |

Code is written and type-checked, and pure-logic tests pass. **The AI, R2, Upstash, and Supabase calls have never been exercised against live services from the build environment** — see [Before you launch](#before-you-launch).

## Run locally

Requirements: Node.js 20.19+ or 22.12+, and npm.

```bash
npm install
cp .env.example .env   # then fill in the values described below
npm run dev
```

`npm run dev` serves the frontend only. The `api/` routes are Vercel-style Node serverless functions; to exercise them locally use `vercel dev` (Vercel CLI) or a preview deployment.

> **Build-time environment variables matter.** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are inlined into the bundle at build time. If they're unset when `vite build` runs, the bundler constant-folds the "is Supabase configured" check and **tree-shakes the entire authenticated app out of the production bundle**. `npm run dev` still works, which hides the problem. On your deploy platform, set both as real build-time environment variables, then verify with `npm run build && npm run preview`.

## Supabase setup

1. Create a project; set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (browser) and `SUPABASE_URL` / `SUPABASE_ANON_KEY` (server — same project, same anon key).
2. In the SQL Editor, run the migrations **in order**:
   - `supabase/migrations/202610100001_initial_schema.sql` — tables + RLS1`
   - `supabase/migrations/202610110001_document_upload_tracking.sql` — upload `status` / `file_size`
   - `supabase/migrations/202610120001_generation_features.sql` — adds the `resume_analysis` artifact kind
3. Enable email/password and Google auth; set the site URL and redirect allow-list for local and production URLs.

The server uses the anon key scoped to each caller's own access token — never a service-role key — so every query still passes through RLS.

## Environment variables

Never commit `.env`. Never put secrets in `VITE_` variables.

| Variable | Used for |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Browser Supabase config (build-time) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Server Supabase config |
| `ANTHROPIC_API_KEY` | Claude (chat, summaries, charts, plans, deck outlines) |
| `ANTHROPIC_MODEL_CHAT` | Model ID for chat |
| `ANTHROPIC_MODEL_GENERATION` | Model ID for summaries/charts/plans/decks |
| `GROQ_API_KEY`, `GROQ_MODEL` | Resume analyzer only (default model `llama-3.3-70b-versatile`) |
| `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` | Private Cloudflare R2 bucket |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate-limit store |
| `CHAT_PROVIDER`, `EXTERNAL_CHATBOT_URL`, `EXTERNAL_CHATBOT_API_KEY` | Optional own-chatbot routing |

## API routes

All routes require `Authorization: Bearer <Supabase access token>`, verify ownership, and are rate-limited via Upstash.

| Route | Purpose |
| --- | --- |
| `GET/POST /api/documents` | List; create row + signed R2 upload URL |
| `POST /api/documents/:id/confirm` | Re-verify the uploaded object (size + signature) |
| `GET/DELETE /api/documents/:id` | Read; delete (R2 objects first — original and generated decks — then row) |
| `GET/POST /api/documents/:id/chat` | History; send message, get grounded reply |
| `GET/POST /api/documents/:id/chat` | List the conversation; send a message (`mode: "teach"` for lessons). Asking for a summary, chart, plan or slides makes it inside the chat |
| `GET/POST /api/employer-jobs` · `PATCH/DELETE /api/employer-jobs/:id` | Your job postings; publish; close, reopen or delete |
| `GET/POST /api/documents/:id/resume-analysis` | Latest; analyze against a pasted job description |
| `GET /api/usage` | Real counts for dashboard/settings |

## How the AI features work

- **Chat** — the document's extracted text (first ~12,000 characters) plus the last 20 turns go to Claude with a "answer only from the document" prompt. There is no chunking or vector retrieval, so very long documents are only partly visible to the model.
- **Voice tutor** — `api/_lib/studio.ts` builds the tutor prompt (short spoken segments, no markdown). Voice runs in the browser (`src/lib/voice.ts`: SpeechRecognition + speechSynthesis), so it costs nothing and sends no audio to Clario. Support varies: Chrome (Android, desktop) and Safari (iPhone) work best, Firefox has no speech recognition, and microphone access may not work in an iPhone home-screen app. Typing always works. It is tap-to-talk, not real-time conversation; browser voices sound robotic compared with a paid voice service, which can be swapped in later.
- **Asked-for artifacts** — the chat decides from the person's words (plain rules in `detectArtifactIntent`, no extra model call) whether they asked for a summary, chart, plan or slides. A question such as "what does the chart show?" is answered normally.
- **Employer postings** — stored in `employer_jobs` (RLS: signed-in users read open postings, only the owner changes them). Apply links must be https or mailto. Everything is stored and shown as plain text. Up to 20 open jobs per account, 10 new postings an hour.
- **Summary / chart / plan** — Claude returns strict JSON; `api/_lib/artifactSchemas.ts` validates every field before anything is saved or shown. Charts render with Recharts (lazy-loaded). If a document has no numeric data, the prompt asks for a theme-mention count instead; treat generated numbers as AI output, not verified figures.
- **PowerPoint** — Claude produces a slide outline (6–9 slides); `pptxgenjs` builds a real, editable `.pptx` server-side, stores it in R2, and returns a 5-minute signed download link.
- **Resume analyzer** — upload a resume as a normal document, paste a job description, get a score, strengths, gaps, missing keywords and suggestions from Groq. It's advisory, not a hiring decision tool.

## Connecting your own chatbot

If you already host a chatbot behind an HTTP API:

1. Set `EXTERNAL_CHATBOT_URL` (and `EXTERNAL_CHATBOT_API_KEY` if it needs a bearer token) in your server environment.
2. Set `CHAT_PROVIDER=external`.
3. The default request is `POST { systemPrompt, message, history: [{role, content}] }` and it expects `{ "reply": "..." }` back. If your API differs, edit the one file `api/_lib/externalChatbot.ts` (request body and reply parsing).

Auth, ownership checks, rate limits, document grounding and message persistence stay identical — only the reply generator changes.

**On "training":** for question-answering over a user's own documents you generally do *not* retrain a model — the app supplies the document text at question time (retrieval-style grounding), which is what the chat route does. Fine-tuning is for changing a model's style or domain behavior using example conversations, and the resulting model must be hosted behind an inference endpoint (serverless functions can't run one). Fine-tune only if grounded prompting isn't enough.

## Tests and build

```bash
npm run test    # 61 unit tests: signatures, size limits, parsing, schema validation, context truncation
npm run build   # tsc -b + vite build
```

Tests are pure logic; they do not call live services.

## Before you launch

Honest checklist of what still needs doing by you:

1. **Rotate any key ever pasted into a chat or committed anywhere** (including the Groq key).
2. Create accounts/resources: Supabase project (run all 3 migrations), private R2 bucket (no public access; add a CORS rule allowing `PUT` from your site origin), Upstash Redis, Anthropic and Groq keys.
3. Set every variable above in your host (e.g. Vercel project settings), including the two `VITE_` ones as **build-time** variables.
4. **Smoke-test end to end on a preview deployment** — sign up, upload a PDF and DOCX, chat, generate summary/chart/plan, generate and open the `.pptx`, run the resume analyzer, delete a document and confirm the R2 objects are gone. None of this has been run against live services yet; expect to fix small integration issues (model IDs, CORS, serverless timeouts for PPTX/AI calls — raise the function timeout if generation is slow).
5. Known gaps, not done: no malware scanning of uploads, no content moderation, no billing/plans (the "2.8 / 10 GB" storage meter in the sidebar is still a static placeholder), no password/profile editing, scanned (image-only) PDFs aren't supported (no OCR), no end-to-end or CI tests, no monitoring/alerting, and the dashboard's remaining placeholder controls (filters, help center, notifications) are non-functional.
6. Review privacy/terms: documents are sent to Anthropic (and resumes to Groq) for processing.
