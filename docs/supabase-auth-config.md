# Supabase auth configuration

Auth settings for Playlogged live in Supabase (dashboard or Management API),
not in this repository. This file records the values the app depends on, so a
new environment (staging, a rebuilt project) can be configured without guessing.

Project: `eawkqkrzbzhyprgutqbr` · site `https://playlogged.neryad.dev`

## Settings the app depends on

| Setting | Value | Why |
| --- | --- | --- |
| `site_url` | `https://playlogged.neryad.dev` | Fallback target when a caller sends no valid `redirect_to`. |
| `uri_allow_list` | `playlogged://auth/callback`, `playlogged://**` | Custom-scheme redirects from native builds. |
| `mailer_otp_length` | `8` | Length of the recovery code. GoTrue allows 6–10; the app accepts the whole range (`RESET_CODE_MIN_LENGTH` / `RESET_CODE_MAX_LENGTH`). |
| `mailer_otp_exp` | `3600` | Recovery code lifetime (one hour). |
| `password_min_length` | `8` | Matches the app's rule (`MIN_PASSWORD_LENGTH`). Applies to new passwords, not to signing in. |
| email confirmations | disabled (`mailer_autoconfirm` on) | Accounts are usable right after sign-up. |

Redirect targets are built by `src/lib/authRedirect.ts`:

- Native builds always send `playlogged://<path>`. Never `Linking.createURL`
  directly: in a dev build it embeds Metro's LAN host, and GoTrue rejects
  redirect targets whose host is a non-loopback IP, silently falling back to
  `site_url` (the email then opens the web app instead of the native one).
- Web keeps its own origin, Expo Go keeps `exp://`.

## Recovery email template

The repository copy is `supabase/templates/recovery.html`, wired through
`[auth.email.template.recovery]` in `supabase/config.toml` for `supabase start`.
The production project must contain the same HTML; the code is what the in-app
reset screen verifies, the link is the fallback.

```html
<h2>Reset Password</h2>

<p>Enter this code in the Playlogged app to choose a new password:</p>
<p style="font-size: 24px; letter-spacing: 6px;"><strong>{{ .Token }}</strong></p>
<p>If the code has expired, request a new one from the app.</p>

<p>Or open this link on the device where the app is installed:</p>
<p><a href="{{ .ConfirmationURL }}">Reset Password</a></p>
```

Subject: `Reset Your Password`

`{{ .Token }}` is the numeric code (8 digits with the current settings).
`{{ .ConfirmationURL }}` stays so the link keeps working on release builds.

### Applying it to a project

`PATCH` replaces the whole field, so send the complete HTML:

```bash
curl -X PATCH "https://api.supabase.com/v1/projects/$PROJECT_REF/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "$(jq -n \
    --arg subject 'Reset Your Password' \
    --rawfile content supabase/templates/recovery.html \
    '{mailer_subjects_recovery: $subject, mailer_templates_recovery_content: $content}')"
```

Verify with a `GET` on the same endpoint that
`mailer_templates_recovery_content` contains both `{{ .Token }}` and
`{{ .ConfirmationURL }}`.

Any other Supabase project (staging, preview) needs the same patch, otherwise
its recovery emails arrive without a code and only the deep link works.
