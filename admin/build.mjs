import { writeFile } from "node:fs/promises";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in the Netlify build environment.",
  );
}

const parsedUrl = new URL(supabaseUrl);
if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
  throw new Error("EXPO_PUBLIC_SUPABASE_URL must use HTTP or HTTPS.");
}

const config = `window.PLAYLOGGED_ADMIN_CONFIG = ${JSON.stringify({
  supabaseUrl: parsedUrl.origin,
  supabaseAnonKey,
})};\n`;

await writeFile(new URL("./config.js", import.meta.url), config, "utf8");
console.log("Generated admin/config.js from public Supabase build variables.");
