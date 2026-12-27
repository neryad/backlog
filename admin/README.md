# Playlogged Admin

A small static web dashboard for aggregate app metrics. It uses the Supabase
Auth password endpoint for sign-in and calls the `admin-metrics` Edge Function
for data. The function requires `app_metadata.role = "admin"` and returns only
aggregated counts.

## Run locally

1. Copy `config.example.js` to `config.js` and fill in the Supabase project URL
   and publishable/anon key. Never use the `service_role` key in this folder.
2. From the repository root, run:

   ```sh
   python3 -m http.server 4173 --directory admin
   ```

3. Open `http://localhost:4173`.

## Enable access

Deploy the function to the linked Supabase project:

```sh
npx supabase functions deploy admin-metrics
```

Set the admin role for your own account in the Supabase SQL Editor, replacing
the email with your account email:

```sql
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
  || '{"role":"admin"}'::jsonb
WHERE email = 'you@example.com';
```

Sign out and back in after changing the role. The dashboard can then show total
accounts, accounts active in the last 30 days, new accounts, library entries,
daily signups and entries, and entry counts by status. An admin-only review list
shows accounts with no sign-in for 30, 60, 90, or 180 days, along with signup
date, last sign-in, verification status, and entry count. This helps find
accounts worth reviewing but does not determine that they are bots. No account
is automatically deleted. Private notes and reviews are never returned.

## Deploy to Netlify

The repository root `netlify.toml` sets `admin/` as the site base and runs
`node build.mjs`. In Netlify:

1. Create a site from this Git repository.
2. In **Project configuration → Environment variables**, add
   `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` with the
   values from the app's `.env`. Make them available to Builds.
3. Deploy the site. Netlify runs the build script, which creates the ignored
   `config.js` in the deploy output.

Only the public Supabase URL and publishable/anon key are used by the browser.
Do not add `SUPABASE_SERVICE_ROLE_KEY` to Netlify; that key stays in the
Supabase Edge Function runtime. Netlify's base, build, and publish settings
can also be configured through the dashboard; see the
[Netlify build configuration docs](https://docs.netlify.com/build/configure-builds/overview/).
