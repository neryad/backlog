# Playlogged release audit — 2026-10-19

This document tracks the production-safety work for the next Playlogged
release. Database changes were tested inside a rolled-back transaction before
being applied. The verified logical backup from earlier the same day remains at
`.supabase-backups/20261019-before-hardening-final/`.

## Completed

- Partitioned the SQLite backlog by Supabase user ID so accounts on the same
  device cannot read or upload each other's local library.
- Preserved legacy local data for the already-restored session; a later account
  cannot automatically claim it.
- Added durable deletion tombstones. Failed cloud deletions are retried before
  upload or restore, preventing deleted games from reappearing.
- Added server-side last-write protection and client reconciliation so an older
  device cannot overwrite a newer cloud edit.
- Added `summary`, `release_year`, `started_at`, and `completed_at` to cloud
  entries for lossless restore and accurate monthly completion statistics.
- Changed restore to fetch every page before opening a local transaction. It
  replaces only the active user's partition and leaves other local accounts
  untouched.
- Removed the hidden 500-entry limit from local backlog queries.
- Made mirrored friendship deletion atomic and fixed immediate cancellation of
  newly created friend requests by retaining the real database UUID.
- Stopped suppressing friend loading, profile loading, search, cancellation,
  and deletion errors.
- Replaced direct SecureStore session persistence with AES-encrypted
  AsyncStorage and a random key held in SecureStore.
- Added native password-reset deep-link handling and a new-password screen.
- Corrected registration behavior when email confirmation is required.
- Kept reviews public by default and clearly explained the per-game privacy
  switch to users.
- Sanitized IGDB search syntax, added a ten-second timeout, and validated the
  response shape.
- Exported personal data through a temporary cache file that is deleted after
  the share sheet closes.
- Failed closed when SQLite initialization fails instead of opening the app on
  a potentially broken database.
- Updated Expo SDK 55 patch releases, React Native 0.83.10, Supabase JS 2.118.0,
  adaptive iOS icon formats, direct native dependencies, Node 22 build runtime,
  staging environment isolation, and application version consistency.
- Removed the critical npm advisory and the vulnerable Supabase WebSocket
  dependency without applying incompatible forced upgrades.

## Production verification

Migration `20261019144030_sync_and_friend_safety` is applied. Counts immediately
afterward were unchanged:

| Dataset | Rows |
| --- | ---: |
| Auth users | 100 |
| Profiles | 100 |
| Game entries | 2,297 |
| Friendship rows | 42 |
| Friend requests | 1 |

The four new columns and both safety triggers are present. TypeScript,
repository whitespace checks, and the Android debug build pass. Expo Doctor
passes 19 of 20 checks; the only remaining notice is that
`react-native-version-check` has not declared New Architecture compatibility in
React Native Directory.

## Release-gate configuration

- Supabase Auth now allows `playlogged://**`, so signup and password-recovery
  links can return to the native app. The complete password-recovery flow was
  verified in an Android development build, including the email callback.
- Replace Supabase Auth's production Site URL fallback, currently
  `http://localhost:3000`, with `https://playlogged.neryad.dev`. The HTTPS site
  was verified to respond successfully.
- Enable leaked-password protection after upgrading Supabase from Free to Pro;
  the control is not available on the current plan.
- Confirm that a dedicated EAS `staging` environment exists before running the
  staging profile; it no longer uses production variables.
- Run password recovery on physical iOS and account-switching smoke tests on
  physical iOS and Android builds before store submission.

## Deferred follow-up

- Consider raising Supabase Auth's server-side minimum password length from 6
  to 8 only after validating the legacy-user sign-in experience. New accounts
  already require 8 characters in the app.
- Replace the intentionally public `community_ranking` and
  `community_reviews` security-definer views with a maintained public read
  model.
- Remove the legacy direct friendship insert policy after adoption of the
  client version that uses the atomic acceptance RPC.
- Remove the unused and closed `wprofiles` table after confirming no external
  integration depends on it.
- Replace `react-native-version-check` or verify it on both New Architecture
  builds.
- Add automated tests and a lint/format pipeline; the repository currently has
  neither.
