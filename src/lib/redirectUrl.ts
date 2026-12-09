/**
 * Builds a pure custom-scheme URL (`playlogged://path`).
 *
 * `Linking.createURL` is not usable for auth redirects in development: a bare
 * native build receives Metro's `hostUri` (for example `192.168.1.7:8081`), so
 * it returns `playlogged://192.168.1.7:8081/path`. Supabase Auth rejects any
 * redirect whose hostname is a non-loopback IP address, so recovery and
 * confirmation emails silently fall back to the Site URL and open the web app
 * instead of the native app. Release builds have no `hostUri` and therefore
 * work, which hides the difference until someone tests on a dev build.
 *
 * Kept free of imports so it can be exercised without React Native.
 */
export function buildAppRedirectUrl(scheme: string, path: string): string {
  const normalizedScheme = scheme
    .trim()
    .replace(/:\/\/.*$/, "")
    .replace(/:$/, "");
  const normalizedPath = path.replace(/^\/+/, "");

  if (!normalizedScheme) return "";
  return normalizedPath
    ? `${normalizedScheme}://${normalizedPath}`
    : `${normalizedScheme}://`;
}
