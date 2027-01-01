# Development and deployment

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

## Email and release acceptance

Use a verified transactional-mail sender (for example a dedicated `mail.5fromthespot.com` subdomain) and set the Supabase Site URL to `https://www.5fromthespot.com/`. Enable custom SMTP only after validating the sender and credentials; configure both Confirm sign up and Magic link or OTP templates with `{{ .Token }}`. Keep Confirm email enabled. Apply the additive `20270101000000_auth_rate_limits.sql` migration first; check RLS and service-only RPC execute permission. Keep `ENABLE_EMAIL_AUTH` off until the prerequisites are ready, then configure it in Vercel Production and redeploy. Do not put SMTP credentials, service keys, or codes in Git.

### Physical-device acceptance (not yet independently completed)

- On a physical iPhone using Safari and Android using Chrome, open the canonical site in a new/private browser. Create a test profile and complete a five-shot duel. Check touch aiming, wall lock, power/curve controls, score visibility, landscape/portrait, and sharing. Record device, OS, browser, viewport, and failure steps.
- Use an authorized test email, request a code and check delivery time, inbox/spam, correct and expired code behavior. Save a profile and duel on the first device. Sign in using the same email on the other device; check profile, avatar, goals, trials and match history. Edit on the second device, refresh on the first, and check version-conflict handling. Verify logout/account switch using a second authorized test email. Do not use real players' records. Ages 10–12 remain guest-only.
- Review the video upload on both phones with consenting adult test footage; validate unsupported-file, oversize, uncertain-tracking and cancellation behavior. Check that no raw footage is sent to the server. For accuracy, use separate independently annotated clips with measured distances, known outcomes, frame timing and goal-plane crossing rather than synthetic samples. Follow the offline validation protocol in the `research/vision-validation` branch; do not use unvalidated video measurements to retrain the production model.

### Bounded production smoke

Run `python scripts/production-smoke.py --run --rounds 8` to exercise the canonical public homepage and health endpoint at most two requests in flight, 16 total. It stops on any failed round and reports status and latency. This is not a capacity benchmark. Higher-volume load testing belongs in an isolated staging environment with a separate test database, dummy email sink, controlled traffic ramps, error/latency thresholds, and cost/monitoring limits. Record p50/p95/p99, errors, cold starts, memory and database utilization; obtain an explicit traffic budget before running sustained production traffic. Do not stress real signup or records.

Fixture regression tests and smoke results do not establish physical device compatibility, actual email delivery, independent ML accuracy or comprehensive penetration-test coverage.
