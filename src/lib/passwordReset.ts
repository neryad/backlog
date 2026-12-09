export const RESET_CODE_LENGTH = 6;
export const MIN_PASSWORD_LENGTH = 8;

export type ResetMode = "session" | "code" | "missing-email";

/**
 * The recovery code arrives as six digits, but people paste it with spaces or
 * dashes. Keep only digits and never let the field grow past the code length.
 */
export function normalizeResetCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, RESET_CODE_LENGTH);
}

export function isCompleteResetCode(input: string): boolean {
  return normalizeResetCode(input).length === RESET_CODE_LENGTH;
}

export function validateNewPassword(
  password: string,
  confirmation: string,
): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password !== confirmation) {
    return "Passwords do not match.";
  }
  return null;
}

/**
 * A recovery deep link already established a session, so that case only needs
 * the new password. Without a session the code cannot be verified unless the
 * screen knows which email to verify it against.
 */
export function resolveResetMode(input: {
  hasSession: boolean;
  email: string | undefined | null;
}): ResetMode {
  if (input.hasSession) return "session";
  return input.email?.trim() ? "code" : "missing-email";
}

export function friendlyResetError(message: string): string {
  return /expired|invalid/i.test(message)
    ? "That code is invalid or has expired. Request a new one."
    : message;
}
