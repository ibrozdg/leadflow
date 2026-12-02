# LeadFlow — Apify Flow Preview

A visual Next.js demo dashboard for previewing an individual lead data flow. This version uses **mock/demo records only** and does not make any Apify API calls.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Deploy to Vercel

1. Upload this project to a GitHub repository, or import the project folder into Vercel.
2. Vercel detects Next.js automatically.
3. Deploy. No environment variables are required for this demo.

## Important
- The API token field is visual-only. It is not saved, transmitted, or used.
- Do not add an Apify token to client-side code. When connecting a real Actor later, store `APIFY_TOKEN` in Vercel Project Settings → Environment Variables and call Apify from a server-side route.
- Sample lead names and entries are fictional placeholders, not real personal data.
