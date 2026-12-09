type RedirectSystemPathOptions = {
  path: string;
  initial: boolean;
};

/**
 * Normalize third-party recovery URLs before Expo Router resolves them.
 * Custom-scheme URLs can interpret `auth` as the hostname instead of the first
 * path segment, which would otherwise resolve to the missing `/reset-password`
 * route.
 */
export function redirectSystemPath({ path }: RedirectSystemPathOptions): string {
  try {
    const decodedPath = decodeURIComponent(path);
    const url = new URL(decodedPath, "playlogged://app");
    const route = `${url.hostname}${url.pathname}`.replace(/^app\/?/, "");
    const isRecovery =
      route.includes("auth/reset-password") ||
      route === "reset-password" ||
      url.searchParams.get("type") === "recovery" ||
      new URLSearchParams(url.hash.replace(/^#/, "")).get("type") === "recovery";

    return isRecovery ? "/auth/reset-password" : path;
  } catch {
    return path;
  }
}
