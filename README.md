# 5fromtheSpot
A five-shot football simulator. Original gameplay, avatar, data and model assets are in `web/`; server logic is in `worker/`, `server/` and `api/`.

## Development
Node.js 22 or later. Run `npm run build`, `npm test` and `node scripts/port-test.mjs`. To run locally use `npm run dev` (game-only Worker preview) or `vercel dev` (Vercel routes).

## Production configuration
This project targets Vercel and Supabase. Set these project variables in Vercel, never in Git:
- SUPABASE_URL: project URL
- SUPABASE_ANON_KEY: Supabase publishable key
- SUPABASE_SERVICE_ROLE_KEY: **legacy server-only service role JWT**, never a client variable
- CRON_SECRET: random private bearer key
- ENABLE_EMAIL_AUTH: set to true only after the database migration and email configuration are tested.

Run `supabase login` in your terminal, then `supabase link --project-ref ulrdxuuqyandvkcmfgoi` and `supabase db push` to apply the migration. Alternatively run the migration SQL in the project's SQL Editor. The database tables block direct browser access; only verified server-side requests may access personal progress. Configure signup/magic-link email templates to show the email OTP ({{ .Token }}) and configure production SMTP with your verified sender domain before public sign-in. Test with two independent accounts and confirm guest, signed-in, logout and account-switch behavior.

Guest browser storage is origin specific and can be cleared by the browser. Existing hosted account records remain in the original service; this repository does not contain a copy of personal records. Players can transfer their own progress using their personal backup/restore. No actual user data, access tokens or service keys belong in Git.

The daily Vercel schedule is 13:00 UTC; daylight saving shifts the local time. Public match statistics use the FPL feed and cached snapshot where available. Verify provider refreshes, email delivery and storage before advertising full account sync.

## Experimental video research and mobile verification
See [the offline vision prototype and independent validation plan](research/vision/README.md) and [the mobile test and physical-device checklist](research/mobile-qa.md). This work deliberately does not feed production inference.
