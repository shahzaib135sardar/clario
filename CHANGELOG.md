# Changelog
Format: [Keep a Changelog](https://keepachangelog.com), versions follow [Semantic Versioning](https://semver.org)
(`MAJOR` breaking API change, `MINOR` backwards-compatible feature, `PATCH` fix). The HTTP API is also reachable as
`/api/v1/...`; a breaking change would ship as `/api/v2/...` while v1 keeps working.

## 0.3.3
### Fixed
- The installed app can now be rotated (the manifest no longer locks it to portrait); the service-worker cache version is bumped so phones pick up the new manifest.
- The upload dialog fits any screen, portrait or landscape: it scrolls inside itself and the Cancel/Upload buttons stay pinned and visible.

## 0.3.2
### Added
- Dark mode. Light, dark or automatic (follows the device), from the sun/moon button in the top bar or Settings > Appearance.
### Fixed
- Phones: the install banner no longer covers the screen (one tidy line, hidden on the chat page); the chat fills the screen and
  scrolls inside itself with the message box always visible; the Jobs resume picker no longer leaves a large gap.

## 0.3.1
### Fixed
- Deployed API routes failed with `ERR_MODULE_NOT_FOUND` on Vercel: server code now imports with `.js` extensions (a test keeps it that way).
- Cron for job-feed warm-up runs daily (Vercel's free plan only allows daily crons).

## 0.3.0
### Added
- **Voice tutor.** One conversation per document. "Teach me" explains the document out loud in short segments, pauses for
  questions, and quizzes at the end. Type or tap the microphone; replies can be read aloud, with an optional hands-free
  loop. Uses the browser's built-in speech features (no extra service or cost).
- **Everything in one chat.** Summaries, charts, action plans and PowerPoint slides are made only when the person asks for
  them in the chat, and appear in the conversation. The separate tabs are gone.
- **Employer job postings.** Companies publish jobs on "Post a job"; they are ranked next to the outside boards for job
  seekers and marked "Posted on Clario". Close, reopen or delete from the same page.
- Migration `202611290001_tutor_chat_and_employer_jobs.sql` (`chat_messages.artifact_id`, `employer_jobs` + RLS).
### Changed
- Five sections only: Documents, Resume, Jobs, Post a job, Settings. Phone bottom bar has four tabs; Settings is behind the avatar.
- Removed placeholder controls (workspace switcher, help button, storage meter, notification bell, preview chip, filters).
- Settings: Profile, Voice, Usage, Account.
- API: `/api/documents/:id/{summary,chart,plan,pptx}` are removed and folded into `/api/documents/:id/chat`; added
  `/api/employer-jobs` and `/api/employer-jobs/:id`. Still 10 of the 12 allowed functions.
- The locked "AI chat" page is gone (`/ai-chat` redirects to Documents).

## 0.2.1
### Fixed
- `vercel dev` no longer rewrites Vite dev-server and file paths to index.html, and the CSP is not sent on localhost (it blocked the dev server).
### Changed
- Typography: Instrument Sans for UI, Newsreader for headings; smallest UI text raised from 8px to 11px; spacing, button, input and card polish.

## 0.2.0
### Added
- Job suggestions from a resume (Remotive, Arbeitnow, Remote OK) with links to the original postings.
- Separate sidebar sections: Resume analyzer, Jobs, AI chat (locked behind `VITE_FEATURE_AI_CHAT`), Settings.
- Settings split into Profile, Workspace, Usage and Security pages.
- Installable PWA, mobile bottom tab bar, offline page.
- Reliability: timeouts, retries with backoff, circuit breaker, bulkhead, AI provider failover, idempotency keys, locks,
  event bus, queue + dead-letter list, saga, feature flags.
- Security: security headers/CSP, origin check, SSRF guard, webhook signature verification, structured redacted logging.
- Observability: health/readiness/metrics endpoints, tracing headers, SLI/SLO helpers.
- Self-host server, Dockerfile, Kubernetes + Helm, Terraform, nginx, CI/CD workflows, runbooks.
- Migration `202610240001_job_matches.sql`, `202610270001_performance_indexes.sql`.
### Changed
- Unknown server errors return a generic message plus a request id instead of internal details.

## 0.1.0
- Initial Clario: upload, extraction, resume analysis, chat, charts, exports.
