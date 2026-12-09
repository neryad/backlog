# Supabase production audit — 2026-10-19

Project: `playlogged` (`eawkqkrzbzhyprgutqbr`)

## Outcome

Stage-one hardening was applied after a local logical backup and restore test.
The production row counts were unchanged by the migration:

| Dataset | Rows after migration |
| --- | ---: |
| Auth users | 100 |
| Profiles | 100 |
| Game entries | 2,297 |
| Friendship rows | 42 |
| Friend requests | 1 |
| Ranking snapshots | 517 |

The final pre-change backup is stored locally under
`.supabase-backups/20261019-before-hardening-final/`. This directory is ignored
by Git and its files are readable only by the local user. The data dump includes
all 100 Auth users and all application rows.

## Remediated

- Consolidated and optimized RLS policies for profiles, requests, friends, and
  game entries.
- Removed client execution rights from privileged trigger/event functions.
- Added an authenticated, validated, atomic `accept_friend_request(uuid)` RPC.
- Added integrity constraints for request state, self-relations, rating range,
  hours, and game status; all six constraints validated against existing data.
- Added `friends(friend_id)` index for reverse friendship lookups.
- Added `ON DELETE CASCADE` from profiles to Auth users so account deletion is
  atomic through the database relationships.
- Changed community ranking to count only the latest rating per user/game while
  preserving every source entry.
- Replaced the secret-bearing HTTP cron call with an in-database `pg_cron` job.
- Retired the old weekly Edge Function and enabled JWT verification.
- Deployed the account-deletion Edge Function with JWT verification.
- Added explicit least-privilege Data API grants and restrictive defaults for
  newly created tables/functions.
- Aligned all eight local and remote migration-history versions.

## Verification

- Migration executed successfully against a restored copy before production.
- TypeScript: `npx tsc --noEmit` passes.
- Repository whitespace validation: `git diff --check` passes.
- Both Edge Functions reject unauthenticated requests with HTTP 401.
- Supabase logs showed zero 5xx responses during and after deployment.
- Post-migration advisors no longer report duplicate RLS policies, `auth.uid()`
  init-plan issues, missing friendship indexes, or exposed internal functions.

## Accepted or deferred items

1. Product decision: new reviews remain public by default. The app must state
   that ratings and notes are visible to everyone and provide a per-game switch
   to make an entry private. Existing visibility values are preserved.
2. `community_ranking` and `community_reviews` remain security-definer views.
   Their public aggregate/review behavior depends on bypassing per-user RLS.
   Replace them with a deliberately maintained public read model before changing
   them to security-invoker views.
3. The legacy direct `friends` INSERT policy remains temporarily for clients
   already in production. Remove it after adoption of the app version that uses
   `accept_friend_request`.
4. `wprofiles` has RLS and no policy or Data API grants. It is empty and closed,
   so the remaining advisor notice is informational; remove the table only after
   confirming it is obsolete.
5. Leaked-password protection is still disabled because Supabase exposes it
   only on Pro and higher plans. Enable it after upgrading from the current
   Free plan.
6. The Free plan has no managed point-in-time recovery. Copy the local backup to
   encrypted off-device storage and establish recurring tested backups.

## Backup checksums

```text
roles.sql   25873cec56a2cc6514e204f420231777f85c03da818caa7090cdcdfa89776ecd
schema.sql  fbc61a0acf0c3fe48cef6bee3cd135645b16b9fb31577f33a0dc68f2629f1b6c
data.sql    45d0f01342d3c58c3d0c9d5620fb8d9da60cd803665ddc0b0c026944f2f553ca
```
