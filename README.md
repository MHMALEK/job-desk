# Job desk

Hosted job application tracker plus a Chrome extension that detects job application forms (known ATS + generic careers pages) and fills them from your profile. Open questions use a cheap OpenRouter model.

The form filler is [ApplyAI](https://github.com/muhammad-saadd/applyai) (MIT). Answers come from this app’s API. The extension does not click submit. After you submit on the job site, it marks that application **Applied**.

## Local

Supabase for this app uses ports 55321 and up, so it can run beside other local projects.

```bash
supabase start
cp .env.example .env.local
```

Fill `.env.local` from `supabase status`: `API_URL`, `ANON_KEY`, and `SERVICE_ROLE_KEY`. Add `OPENROUTER_API_KEY` only if you want cover letters drafted for open questions.

```bash
npm run dev
```

Open http://localhost:3200. Locally the sign-in link appears on the login page (it is not sent to Gmail).

## Chrome extension

```bash
npm run build:extension
```

1. In Job desk **Settings**, create a token.
2. In Chrome, open `chrome://extensions`, turn on Developer mode, **Load unpacked**, select `extension/dist`.
3. In the extension popup, set the address to `http://localhost:3200` and paste the token.
4. Open an apply page (Greenhouse, Lever, Ashby, Workday, Recruitee, or most other careers forms) → **Fill from profile** → review → attach your resume yourself → use the site’s submit button.
5. Optional: in the popup, **Allow on all websites** so detection runs outside the built-in ATS list.

## What this is / is not

- Tracker for applications (status, notes, history)
- Extension autofill from your saved profile
- Not a full Claude “ai-job-search” clone (no scrape/rank/interview product loop)

## Deploy

- Supabase: run migrations in `supabase/migrations`, keep the `materials` bucket private.
- Vercel: this Next.js app. Set the same env vars and `NEXT_PUBLIC_SITE_URL`.
- Model key stays on the server. Clients only get a personal access token.
