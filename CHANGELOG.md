# Changelog

All notable changes to Playlogged are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

## [1.9.0] - 2026-12-28

### Added
- Seasonal “Your Year in Games” recap with swipe-through story slides, an all-in-one summary card, and shareable 9:16 images; live preview from December 27, then final recap through February 5.
- Yearly recap now includes the most common IGDB genre, with genres saved locally and synced to Supabase; existing library games are backfilled from IGDB when online.
- English and Spanish localization across the app; language follows the device by default and can be changed in About.
- Private web admin dashboard with aggregate usage metrics and inactivity review filters.
- Community Top now uses a Bayesian weighted score to reduce the effect of small rating samples while keeping the displayed average and vote count unchanged.

### Changed
- Home game cards show platform badges so entries for the same game on different platforms are easy to distinguish.
- Moved the next-game action beside sorting and compacted the Year in Games and swipe-tip cards to keep more library content visible.
- Removed 30-second full-library sync polling. App-resume and local-edit syncs run silently; login and manual sync retain visible progress.

### Supabase
- The `game_genres` migration and `admin-metrics` Edge Function are required for the complete release.

## [1.8.0] - 2026-12-27

### Added
- Individual game share cards now support Square and 9:16 Story formats; full reviews are included in the exported image.
- Home shows loading and syncing states while the account session and cloud library are restored.
- Supabase deletion tombstones keep deleted entries from reappearing on another device.

### Changed
- Cloud sync now merges local and remote libraries, resolves same-game/same-platform duplicates, and preserves merged notes and playtime.
- Local account data remains available on the device after signing out; signing into another account keeps its library separate.
- The former destructive “Restore from Cloud” action is now “Sync with Cloud” and does not replace local data.

### Fixed
- Local games added before login or while signed out are claimed by the same account on the next sign-in and synced to the cloud.
- Startup no longer briefly shows an empty Home while the saved session and local account partition are being restored.
- Public profile headers no longer expose the internal `profile/[username]` route while loading.
- Adding the same IGDB game on the same platform no longer creates another library entry.

### Supabase
- Apply the new `game_entry_deletions` migrations before releasing the app so cross-device deletions remain consistent.

## [1.7.0] - 2026-12-08

### Added
- Password recovery accepts the code from the email, so it works without opening a deep link.
- Auth confirmation and recovery links are routed back to the app instead of external browsers.
- Local SQLite entries are partitioned by account to prevent cross-account data exposure.
- Supabase sessions are encrypted outside SecureStore's size limit with the key protected by SecureStore.
- IGDB searches sanitize proxy query syntax and abort after ten seconds.
- Friend requests are accepted atomically through a validated database RPC.
- Profile privacy and ownership RLS policies are consolidated and optimized.
- Weekly ranking snapshots run directly in Postgres, removing the committed cron bearer secret.
- Node.js runtime pinned to version 22.
- New PNG app icons for iOS dark/light/tinted modes and Android adaptive icons.
- New "Staging" build profile isolated from "Development" and "Production".

### Fixed
- Password recovery now returns to the app and provides a new-password screen.
- Cloud restore is paginated, lossless, transactional, and scoped to the active account.
- Friend request cancellation keeps the real server ID; friendship removal is atomic.
- Status changes record start/completion dates and sync from swipe and Next to Play actions.
- Data exports use temporary cache files and are removed after sharing.
- New reviews remain public by default with explicit per-game privacy guidance.
- Expo SDK 55 packages, iOS icon formats, Node runtime, staging isolation, and app versions are aligned.
- Account deletion relies on database cascades instead of ignoring partial cleanup failures.
- Community ranking counts at most one latest rating per user and game.
- Database constraints reject invalid ratings, hours, statuses, and self-relations.
- Sharing card size options are now represented correctly in TypeScript.

### Changed
- Refreshed UI across Home, Discover, Stats, and Share surfaces.

## [1.6.0] - 2026-07-12
### Added
- **Informed consent screen** — New collapsible "Data & Privacy" section in the registration form explaining exactly what data is synced to the cloud, with a mandatory consent checkbox before account creation
- **GDPR data export** — New "Export My Data" button in the About screen that exports your entire game library as JSON via the share sheet
- **Arbitration clause & class action waiver** — Added to Terms of Service to reduce litigation risk
- **DMCA takedown policy** — Added to Terms of Service with repeat infringer policy for user-generated reviews
- **Governing law** — Terms now governed by Dominican Republic law
- **CCPA privacy rights** — Added California Privacy Rights section to Privacy Policy
- **GDPR compliance** — Added Data Subject Rights and legal basis for processing (Art. 6) to Privacy Policy

### Changed
- **Privacy Policy rewritten** — Now accurately describes cloud sync via Supabase, data inventory (email, username, game library, notes, ratings), and third-party services (Supabase, DiceBear)
- **Terms of Service updated** — Placeholder `[DEVELOPER NAME]` replaced with Neryad; sections renumbered; last updated date refreshed
- **Registration subtitle** — Now clearly states that creating an account enables cloud sync and community features

## [1.5.1] - 2026-07-01
### Changed
- **Sync delta optimisation** — Backlog is no longer fully re-uploaded on every app start. Only entries modified since the last sync are sent, drastically reducing Supabase Disk I/O.
- **syncSingleEntry now uses getGameEntryById** — Replaced `getGameEntries().find()` with a direct ID lookup, eliminating an unnecessary full-table scan.
- **Profile and Compare screens** — Supabase queries now capped at 50 entries to limit Disk I/O on read-heavy public views.
- **Community reviews limited to 20** — Prevents unbounded reads on games with many reviews.
- **Friend request polling reduced** — Interval changed from 15s to 60s, cutting polling queries by 75%.

### Added
- `synced_at` column on `game_entries` (SQLite) to track sync state per entry
- `getUnsyncedEntries()` and `markEntriesSynced()` query helpers for delta sync
- Restored entries from cloud are immediately marked as synced to avoid redundant upload

## [1.5.0] - 2026-06-07
### Added
- **Community Top ranking tab** — Global game ranking aggregated from all user ratings
  - New "Top" tab (5th position) with FlatList showing top 100 games
  - Rank change indicators: ▲ N (up), ▼ N (down), — (same), NEW (no previous data)
  - Weekly snapshots via Edge Function + pg_cron for rank change calculation
  - Pull-to-refresh and loading/error/empty states
- **Community game detail screen** — View any game's rank, average rating, rating count, and sortable public reviews
  - Browse public written reviews sorted by Most Recent or Highest Rated
  - Tap a reviewer to visit their public profile
- Backend: `community_ranking` view (aggregated ratings with 3-rating minimum), `community_rank_snapshots` table (weekly persistence), `community_reviews` view (public notes with profile data)
- New Edge Function `weekly-snapshot` for automated weekly rank persistence
- `RankBadge` component (▲/▼/—/NEW with semantic colors)
- `RankingListItem` component with cover, rank, title, rating, and change badge
- `useCommunityRanking` and `useCommunityGameDetail` TanStack Query hooks
- `getWeekStartISO` utility for UTC Monday alignment between client and server
- `CRON_SECRET` documented in `.env.example`

### Changed
- App version 1.4.0 → **1.5.0**

## [1.4.0] - 2026-05-28
### Added
- Tablet/iPad support with responsive layout
  - Sidebar navigation replaces bottom tab bar on tablets (width ≥ 768 pt)
  - `useDeviceSize` hook with `isTablet`, `isLandscape`, and `isLargeTablet` flags
  - `ResponsiveContainer` and `TwoColumnContainer` components for adaptive layouts
  - Game detail screen adapted for tablet with wider content and improved spacing
- Restore from Cloud: signed-in users can pull their data from Supabase to a new device or after reinstall (About bottom sheet → Data → Restore from Cloud)
- `src/lib/backup.ts` — cloud restore engine that fetches game entries from Supabase and rebuilds the local SQLite database
- `restoreVersion` counter in UI store — triggers automatic refresh on all screens after restore

### Changed
- Game detail screen: notes TextInput now properly scrolls into view when keyboard opens on Android
  - Removed `KeyboardAvoidingView` to prevent layout jumps
  - `keyboardDidShow` listener + `scrollTo` with measured position for reliable scroll

### Fixed
- Crash on screen rotation caused by a hook called after a conditional return in `TabsLayout`
- Home screen not refreshing after cloud restore — `useBacklog` now watches `restoreVersion` to reload data immediately

## [1.3.1] - 2026-05-10
### Added
- Profile avatar via URL — shown across all profile views

### Changed
- App update notifications improved:
  - Minor/patch updates show a dismissible modal with 24-hour cooldown
  - Major version updates (e.g. 1.x → 2.x) show a required update modal with no dismiss option
  - Fails silently if network or store lookup is unavailable

### Fixed
- "Update Now" button not opening the App Store on device
- App Store URL region mismatch for users outside the US
- `@babel/runtime` peer dependency flag in package-lock.json

## [1.3.0] - 2026-05-10
### Added
- App update detection: users are notified when a new version is available on the App Store/Play Store
  - Major version bumps force the update modal without a dismiss option
- `useAppUpdateCheck` hook (`src/hooks/useAppUpdateCheck.ts`)
- `UpdateModal` component (`src/components/UpdateModal.tsx`)
- TypeScript type declarations for `react-native-version-check`
- Profile info button accessible from every main tab (Home, Discover, Friends, Stats)

### Changed
- `UpdateModal` integrated in root layout (`app/_layout.tsx`)

## [1.2.0] - 2026-05-01
### Added
- First-launch onboarding screen with 5 illustrated slides
- Onboarding covers: backlog organization, swipe gestures, Next to Play, share & connect
- `hasSeenOnboarding` flag persisted in AsyncStorage — onboarding never shown again after completion
- Game comparison feature in ProfileScreen with "See games in common" button
- Compare screen with side-by-side status, hours played, and personal ratings

### Changed
- `paused` status added to GAME_STATUS_THEMES with full theme support

## [1.1.2] - 2026-04-29
### Added
- Sent friend requests management in FriendsScreen
- Share inline card and ShareModal components for sharing game entries
- Gaming IDs share card with preview
- `paused` and `dropped` statuses to game entries with action labels
- Staging environment configuration in eas.json

### Changed
- DiscoverScreen: improved search UI and empty state handling
- FriendsScreen: enhanced layout and search functionality
- StatsScreen: streamlined imports and improved share functionality
- AboutModal: updated layout and account management interactions
- GameDetailScreen: improved state management and UI responsiveness
- Upgraded Expo and related packages to latest minor versions
- Refactored color and typography usage across components

## [1.1.1] - 2026-04-27
### Changed
- Profile status colors updated and refined

## [1.1.0] - 2026-04-26
### Added
- `is_public` field for game entries (public/private backlog toggle)
- Expo SecureStore integration for improved secure data handling
- Improved error handling and loading indicators across FriendsScreen and ProfileScreen
- `EXPO_PUBLIC_APP_URL` environment variable support

### Changed
- Friends loading logic refactored for better performance and error handling
- Account deletion method updated in AboutModal
- Sync functions enhanced with entry mapping
- Database queries optimized across components

## [1.0.1] - 2026-03-23
### Added
- Share cards for backlog, stats, and individual games (3 themes: Minimal, Neon, Retro)
- Monthly recap share card in StatsScreen
- Gaming IDs share card
- Share preview toggle in share section
- "Playing (Social)" status for multiplayer games
- Dynamic action labels in AddGameSheet based on selected status
- Sort options in backlog screen

### Changed
- Share card components refactored to use APP_NAME constant
- async-storage dependency adjusted

## [1.0.0] - 2026-03-04
### Added
- Initial release of Playlogged
- Game backlog management with 7 statuses: Backlog, Playing, Completed, Dropped, Paused, Wishlist, Playing (Social)
- Game search via IGDB API
- Swipe gestures on game cards (right = Playing, left = Completed)
- "Next to Play" picker with 3 strategies: Random, Oldest Added, Top Rated
- Stats screen with gaming analytics
- Social features: friend requests, public profiles, backlog sync
- Share backlog and stats as themed cards
- Platform support: PSN, Xbox, Switch, Steam, Epic Games
- Dark mode UI with Space Grotesk + Inter + JetBrains Mono typography
- SQLite local database with Supabase cloud sync
- Authentication (email/password)
