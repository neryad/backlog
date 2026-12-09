import { supabase } from "./supabase";

export function isPasswordRecoveryUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
    return (
      `${parsed.hostname}${parsed.pathname}`.includes("auth/reset-password") ||
      parsed.searchParams.get("type") === "recovery" ||
      hashParams.get("type") === "recovery"
    );
  } catch {
    return url.includes("auth/reset-password") || url.includes("type=recovery");
  }
}

export async function createSessionFromAuthUrl(url: string): Promise<boolean> {
  const hashIndex = url.indexOf("#");
  const normalized =
    hashIndex >= 0
      ? `${url.slice(0, hashIndex)}${url.includes("?") ? "&" : "?"}${url.slice(hashIndex + 1)}`
      : url;
  const params = new URL(normalized).searchParams;
  const errorDescription = params.get("error_description");
  if (errorDescription) throw new Error(errorDescription.replace(/\+/g, " "));

  const code = params.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }

  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return false;

  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw error;
  return true;
}
