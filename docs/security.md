# Security checks and release procedure

Run `npm run verify` before release. Vercel runs the same command during its build; GitHub Actions checks every push and pull request. Tests use synthetic accounts and a fake Supabase transport, never live accounts or email delivery.

- The authenticated identity determines account/research ownership. Untrusted identity headers and URL IDs are ignored.
- Profile names accept up to 22 letters, marks, numbers, spaces and a few common punctuation marks. The same validation is applied in the browser and by the server. Existing invalid names must be updated to save a profile.
- Auth requests are bounded to 4 KiB, require JSON and same-origin POST, and invalid requests are rejected before calling the email provider.
- Videos are processed locally. Only MP4/MOV/WebM files with appropriate container headers, up to 100 MiB, are accepted. Media metadata, clip duration and tracking work are bounded; tracking may be canceled. Video content never goes to the server. Signatures and metadata are safeguards, not proof that every file is harmless or that tracking is accurate.
- The CSP disallows inline scripts, plugins and framing; styles retain inline support for the pitch/plots. Images and fonts are allowed only from the game and the specifically used providers.
- Tests scan compiled assets for private credential patterns and check account isolation, markup rejection and file validation.
- Supabase's own limits remain enabled. See the database-backed auth-limiter follow-up for stricter distributed application quotas; it must not be activated until its migration is installed on the production project.

Before changing authentication, confirm the production DB migration and check that the app can issue and verify a code for a consenting test account. Never spam live signup, query unrelated account records or publish credentials.
