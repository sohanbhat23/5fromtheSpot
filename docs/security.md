# Security checks and release procedure

Run `npm run verify` before release. Vercel runs the same command during its build; GitHub Actions checks every push and pull request. Tests use synthetic accounts and a fake Supabase transport, never live accounts or email delivery.

- The authenticated identity determines account/research ownership. Untrusted identity headers and URL IDs are ignored.
- Profile names accept up to 22 letters, marks, numbers, spaces and a few common punctuation marks. The same validation is applied in the browser and by the server. Existing invalid names must be updated to save a profile.
- Auth requests are bounded to 4 KiB, require JSON and same-origin POST, and invalid requests are rejected before calling the email provider.
- Videos are processed locally. Only MP4/MOV/WebM files with appropriate container headers, up to 100 MiB, are accepted. Media metadata, clip duration and tracking work are bounded; tracking may be canceled. Video content never goes to the server. Signatures and metadata are safeguards, not proof that every file is harmless or that tracking is accurate.
- The CSP disallows inline scripts, plugins and framing; styles retain inline support for the pitch/plots. Images and fonts are allowed only from the game and the specifically used providers.
- Tests scan compiled assets for private credential patterns and check account isolation, markup rejection and file validation.
- Supabase's own limits remain enabled. The API uses durable server-only quotas: 3 OTP requests per email per 15 minutes, 10 per IP per 10 minutes, and 120 globally per 10 minutes; verification limits are 10, 40 and 600 respectively. Counters use hashed email/IP keys and atomic SQL increments; IPv6 addresses are grouped by /64. Fixed windows can permit bursts near a boundary. If the quota store is unavailable, login code requests and verification fail closed while existing sessions and guest gameplay remain available.
- **Deploy order:** apply `supabase/migrations/20270101000000_auth_rate_limits.sql` to the production Supabase project, verify the table's RLS and service-only RPC privileges, then deploy the updated API. Deploying before migration temporarily prevents new sign-ins. The migration is additive and does not change account or trial records.
- The Supabase Auth endpoint is still protected by its own provider-level limits; direct provider access bypasses this app's quotas. Review Supabase's configured limits and consider CAPTCHA before opening to very large audiences. No CAPTCHA credentials are assumed or configured here.

Before changing authentication, confirm the production DB migration and check that the app can issue and verify a code for a consenting test account. Never spam live signup, query unrelated account records or publish credentials.
