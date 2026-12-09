# Password Reset OTP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user finish a password reset by typing the 6-digit code from the email inside the app, keeping the existing deep-link path as a fallback.

**Architecture:** All decision logic moves into one pure module (`src/lib/passwordReset.ts`) that is unit-tested with Node's built-in test runner. `app/auth/reset-password.tsx` becomes a thin screen with two modes: password-only when a session already exists (deep-link arrival), code + password otherwise. `login.tsx` navigates to that screen with the email prefilled, and Supabase's recovery template gains the `{{ .Token }}` block.

**Tech Stack:** Expo SDK 55, Expo Router, `@supabase/supabase-js` 2.118, Node 24 built-in test runner (`node --test`), Supabase Management API.

**Spec:** `docs/superpowers/specs/2026-12-08-password-reset-otp-design.md`

> **Corrección de ejecución (2026-12-08):** el código del correo no es de 6
> dígitos. Este proyecto tiene `mailer_otp_length = 8`, y GoTrue permite entre 6
> y 10. Donde este plan dice "6 dígitos" o `maxLength={6}`, el código final usa
> `RESET_CODE_MIN_LENGTH = 6` / `RESET_CODE_MAX_LENGTH = 10` y deja que
> `normalizeResetCode` imponga el largo.

## Global Constraints

- Minimum password length is 8 characters, enforced before any network call.
- The recovery code is exactly 6 digits.
- UI copy stays in English, matching the rest of the app.
- Reuse `colors`, `spacing`, `radius` and `fontFamily` from `src/constants/theme.ts` and `src/constants/typography.ts`; introduce no new visual tokens.
- Redirect targets for Supabase calls always come from `authRedirectUrl()` in `src/lib/authRedirect.ts`. Never call `Linking.createURL` directly for auth.
- `npx tsc --noEmit` and `git diff --check` must pass at the end of every task.

## Review Focus

- A user pastes `123-456` or `123 456` into the code field: it must be accepted as `123456`.
- A user types letters into the code field: they are dropped, never sent to the API.
- A code that is expired or already used: a readable message appears and the typed password is not cleared.
- A password shorter than 8 characters or a mismatched confirmation: blocked locally, no network request.
- Arriving with a recovery session (deep link) or with no email at all: the screen must not ask for a code it cannot verify, and must not call the API with an empty email.

---

### Task 1: Pure reset-flow helpers

**Files:**
- Create: `src/lib/passwordReset.ts`
- Test: `src/lib/passwordReset.test.ts`
- Modify: `package.json` (scripts)

**Interfaces:**
- Produces:
  - `export const RESET_CODE_LENGTH: number` (= 6)
  - `export const MIN_PASSWORD_LENGTH: number` (= 8)
  - `export function normalizeResetCode(input: string): string`
  - `export function isCompleteResetCode(input: string): boolean`
  - `export function validateNewPassword(password: string, confirmation: string): string | null`
  - `export type ResetMode = "session" | "code" | "missing-email"`
  - `export function resolveResetMode(input: { hasSession: boolean; email: string | undefined | null }): ResetMode`
  - `export function friendlyResetError(message: string): string`
- Consumes: nothing.

- [ ] **Step 1: Write the failing test**

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  friendlyResetError,
  isCompleteResetCode,
  normalizeResetCode,
  resolveResetMode,
  validateNewPassword,
} from "./passwordReset.ts";

test("normalizeResetCode keeps digits and drops separators", () => {
  assert.equal(normalizeResetCode("123-456"), "123456");
  assert.equal(normalizeResetCode("123 456"), "123456");
  assert.equal(normalizeResetCode(" 1 2 3 4 5 6 7 "), "123456");
  assert.equal(normalizeResetCode("abc123def456"), "123456");
});

test("isCompleteResetCode requires exactly six digits", () => {
  assert.equal(isCompleteResetCode("123456"), true);
  assert.equal(isCompleteResetCode("123-456"), true);
  assert.equal(isCompleteResetCode("12345"), false);
  assert.equal(isCompleteResetCode(""), false);
});

test("validateNewPassword rejects short and mismatched passwords", () => {
  assert.equal(validateNewPassword("1234567", "1234567"), "Password must be at least 8 characters.");
  assert.equal(validateNewPassword("12345678", "12345679"), "Passwords do not match.");
  assert.equal(validateNewPassword("12345678", "12345678"), null);
});

test("resolveResetMode prefers the existing session", () => {
  assert.equal(resolveResetMode({ hasSession: true, email: undefined }), "session");
  assert.equal(resolveResetMode({ hasSession: false, email: "a@b.co" }), "code");
  assert.equal(resolveResetMode({ hasSession: false, email: "  " }), "missing-email");
  assert.equal(resolveResetMode({ hasSession: false, email: null }), "missing-email");
});

test("friendlyResetError explains expired and used codes", () => {
  assert.equal(
    friendlyResetError("Token has expired or is invalid"),
    "That code is invalid or has expired. Request a new one.",
  );
  assert.equal(friendlyResetError("Some other failure"), "Some other failure");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --experimental-strip-types --test src/lib/passwordReset.test.ts`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `./passwordReset.ts`.

- [ ] **Step 3: Implement `src/lib/passwordReset.ts`**

`normalizeResetCode` strips every non-digit and truncates to `RESET_CODE_LENGTH`. `validateNewPassword` compares against `MIN_PASSWORD_LENGTH` and returns the exact messages the tests assert. `resolveResetMode` returns `"session"` when `hasSession`, otherwise `"missing-email"` when `email?.trim()` is empty, otherwise `"code"`. `friendlyResetError` maps any message containing `expired` or `invalid` (case-insensitive) to `"That code is invalid or has expired. Request a new one."` and otherwise returns the message unchanged.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --experimental-strip-types --test src/lib/passwordReset.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Wire the test script**

Add to `package.json` `"scripts"`: `"test": "node --experimental-strip-types --test src/lib/passwordReset.test.ts"`. Run `npm test` and confirm 5 passing tests.

- [ ] **Step 6: Commit**

```bash
git add src/lib/passwordReset.ts src/lib/passwordReset.test.ts package.json
git commit -m "feat(auth): add pure password reset helpers with tests"
```

### Task 2: Code-aware reset screen

**Files:**
- Modify: `app/auth/reset-password.tsx` (full rewrite of the component body; styles keep the existing tokens)

**Interfaces:**
- Consumes: `RESET_CODE_LENGTH`, `normalizeResetCode`, `isCompleteResetCode`, `validateNewPassword`, `resolveResetMode`, `friendlyResetError` from `src/lib/passwordReset.ts`; `authRedirectUrl` from `src/lib/authRedirect.ts`; `supabase` from `src/lib/supabase.ts`.
- Produces: nothing importable. Route contract: `reset-password` accepts an optional `email` search param.

- [ ] **Step 1: Read the current screen and the auth-store contract**

Confirm `app/_layout.tsx` still calls `router.replace("/auth/reset-password")` after a deep link, and that `app/auth/reset-password.tsx` currently validates password length inline (that validation moves to the helper).

- [ ] **Step 2: Implement the two-mode screen**

- Read `const { email } = useLocalSearchParams<{ email?: string }>()`.
- On mount, `const { data } = await supabase.auth.getSession();` and store `hasSession = Boolean(data.session)`. While unresolved, render the existing `ActivityIndicator` centered on `colors.background`.
- `const mode = resolveResetMode({ hasSession, email })`.
- When `mode === "missing-email"`, show the title plus `"Go back to the sign-in screen and request a new code."` and a button returning to `/auth/login`.
- When `mode === "code"`, show a subtitle `We sent a 6-digit code to {email}.`, plus a code `TextInput` with `keyboardType="number-pad"`, `maxLength={6}`, `value={code}`, `onChangeText={(value) => setCode(normalizeResetCode(value))}`.
- Always show the new password and confirmation inputs, using `secureTextEntry`, `autoCapitalize="none"` and `textContentType="newPassword"`, matching the current component.
- Submit handler order: if `mode === "code"`, call `supabase.auth.verifyOtp({ email: email!.trim(), token: code, type: "recovery" })` and stop on error with `setError(friendlyResetError(error.message))`; then `validateNewPassword(...)`; then `supabase.auth.updateUser({ password })`; then `router.replace("/(tabs)")`. Local validation runs before any network call.
- Add a `Resend code` `TouchableOpacity` visible only in `code` mode that calls `supabase.auth.resetPasswordForEmail(email!.trim(), { redirectTo: authRedirectUrl("/auth/reset-password") })` and, on success, sets the subtitle to `We sent a new code to {email}.`
- Disable the submit button in `code` mode until `isCompleteResetCode(code)` is true, in addition to the existing `loading` guard.
- Keep the existing loading/disabled pattern and `styles.error` usage.

- [ ] **Step 3: Verify types and whitespace**

Run: `npx tsc --noEmit` and `git diff --check`
Expected: both exit 0 with no output.

- [ ] **Step 4: Verify manually on a dev build**

1. Log in as a test account, tap Forgot password, request a code.
2. In the app, type the code from the email plus a new password.
3. Expected: the app lands on `/(tabs)` and the new password works on the login screen.

- [ ] **Step 5: Commit**

```bash
git add app/auth/reset-password.tsx
git commit -m "feat(auth): accept recovery codes on the reset password screen"
```

### Task 3: Send users from login into the code screen

**Files:**
- Modify: `app/auth/login.tsx:50-63` (`handleForgotPassword`)

**Interfaces:**
- Consumes: `authRedirectUrl` (already imported), `router` (already imported).
- Produces: navigation to `/auth/reset-password` with `params: { email }`.

- [ ] **Step 1: Replace the success alert with navigation**

On success, call `router.push({ pathname: "/auth/reset-password", params: { email: email.trim() } })` instead of `Alert.alert("Email sent", ...)`. Keep the error branch unchanged. Remove the now-unused `Alert` import if nothing else in the file uses it.

- [ ] **Step 2: Verify types and whitespace**

Run: `npx tsc --noEmit` and `git diff --check`
Expected: both exit 0 with no output.

- [ ] **Step 3: Verify manually**

Request a code from the login screen.
Expected: the app navigates to the reset screen with the email already shown and the code field focused-ready.

- [ ] **Step 4: Commit**

```bash
git add app/auth/login.tsx
git commit -m "feat(auth): route password reset requests to the code screen"
```

### Task 4: Publish the recovery template with the code

**Files:**
- Modify: Supabase Auth config in production (project `eawkqkrzbzhyprgutqbr`), field `mailer_templates_recovery_content`.

**Interfaces:**
- Consumes: nothing from the repo.
- Produces: emails that contain both `{{ .Token }}` and `{{ .ConfirmationURL }}`.

- [ ] **Step 1: Read the current template and keep a copy**

`GET https://api.supabase.com/v1/projects/eawkqkrzbzhyprgutqbr/config/auth` and save `mailer_templates_recovery_content` and `mailer_subjects_recovery` locally before changing anything.

- [ ] **Step 2: Patch the template**

`PATCH` the same endpoint with only these two fields:

```html
<h2>Reset Password</h2>

<p>Enter this code in the Playlogged app to choose a new password:</p>
<p style="font-size: 24px; letter-spacing: 6px;"><strong>{{ .Token }}</strong></p>
<p>If the code has expired, request a new one from the app.</p>

<p>Or open this link on the device where the app is installed:</p>
<p><a href="{{ .ConfirmationURL }}">Reset Password</a></p>
```

- [ ] **Step 3: Verify the round trip**

`GET` the config again.
Expected: `mailer_templates_recovery_content` contains both `{{ .Token }}` and `{{ .ConfirmationURL }}`, and `site_url` is still `https://playlogged.neryad.dev`.

- [ ] **Step 4: Verify with a real email**

Request a reset for a test account and confirm the email shows a 6-digit code and a link.

- [ ] **Step 5: Record the change**

Append a line to the "P0 — Pruebas de datos y autenticación" note in `docs/audits/2026-10-19-release-pending-checklist.md` saying the recovery template now carries a code, so recovery can be tested without a deep link.

- [ ] **Step 6: Commit**

```bash
git add docs/audits/2026-10-19-release-pending-checklist.md
git commit -m "docs(auth): record the recovery code template"
```

### Task 5: Full verification and release notes

**Files:**
- Modify: `CHANGELOG.md` (Unreleased → Added)

**Interfaces:**
- Consumes: everything above.
- Produces: nothing.

- [ ] **Step 1: Run the whole verification set**

Run: `npm test`, `npx tsc --noEmit`, `git diff --check`
Expected: 5 tests pass, both commands exit 0 with no output.

- [ ] **Step 2: Exercise the review focus list by hand**

- Paste `123-456` into the code field: it becomes `123456`.
- Type `abc`: the field stays empty.
- Use an already-used code: the message is `That code is invalid or has expired. Request a new one.` and the password field keeps its value.
- Enter a 7-character password: blocked without a request in the network tab.
- Open an old email link on the phone: the screen asks only for a new password.
- Open `/auth/reset-password` with no session and no email param: it points back to sign-in and sends no request.

- [ ] **Step 3: Add the changelog entry**

Under `## [Unreleased]` → `### Added`, one line: `- Password recovery accepts the 6-digit code from the email, so it works without opening a deep link.`

- [ ] **Step 4: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs: note the password recovery code flow"
```
