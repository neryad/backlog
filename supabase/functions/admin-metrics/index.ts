// @ts-nocheck
// Returns aggregate product metrics only. Individual user/library rows never
// leave the function, and the service-role key remains in the Edge runtime.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";

const STATUSES = [
  "backlog",
  "playing",
  "playing-social",
  "paused",
  "completed",
  "dropped",
  "wishlist",
];

function response(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json",
      Vary: "Origin",
    },
  });
}

function dayKey(value) {
  return new Date(value).toISOString().slice(0, 10);
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return response({ ok: true }, 200, origin);
  if (request.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return response({ error: "Sign in is required." }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return response({ error: "Admin metrics are not configured." }, 500, origin);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return response({ error: "Invalid session." }, 401, origin);
    if (user.app_metadata?.role !== "admin") {
      return response({ error: "Admin access is required." }, 403, origin);
    }

    const requestBody = await request.json().catch(() => ({}));
    const requestedDays = Number(requestBody?.inactiveDays);
    const inactiveDays = [30, 60, 90, 180].includes(requestedDays) ? requestedDays : 30;

    const now = new Date();
    const activityCutoff = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    activityCutoff.setUTCHours(0, 0, 0, 0);
    const activityCutoffIso = activityCutoff.toISOString();
    const inactiveCutoff = new Date(now.getTime() - inactiveDays * 24 * 60 * 60 * 1000);
    const cutoffIso = activityCutoffIso;
    const daily = new Map();
    for (let offset = 0; offset < 30; offset++) {
      const day = new Date(activityCutoff.getTime() + offset * 24 * 60 * 60 * 1000);
      daily.set(dayKey(day), { date: dayKey(day), signups: 0, entries: 0 });
    }

    let users = [];
    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const batch = data.users ?? [];
      users.push(...batch);
      if (batch.length < 1000) break;
      if (page >= 100) throw new Error("User count is too large for this dashboard snapshot.");
    }

    let newUsers = 0;
    let activeUsers = 0;
    const inactiveAccounts = [];
    for (const account of users) {
      const createdAt = new Date(account.created_at);
      if (createdAt >= activityCutoff) {
        newUsers++;
        const day = daily.get(dayKey(createdAt));
        if (day) day.signups++;
      }
      if (account.last_sign_in_at && new Date(account.last_sign_in_at) >= activityCutoff) {
        activeUsers++;
      }
      if (
        createdAt < inactiveCutoff &&
        (!account.last_sign_in_at || new Date(account.last_sign_in_at) < inactiveCutoff)
      ) {
        inactiveAccounts.push({
          id: account.id,
          email: account.email ?? null,
          createdAt: account.created_at,
          lastSignInAt: account.last_sign_in_at ?? null,
          emailConfirmed: Boolean(account.email_confirmed_at),
          neverSignedIn: !account.last_sign_in_at,
        });
      }
    }
    inactiveAccounts.sort((a, b) => {
      if (a.neverSignedIn !== b.neverSignedIn) return a.neverSignedIn ? -1 : 1;
      return new Date(a.lastSignInAt ?? a.createdAt) - new Date(b.lastSignInAt ?? b.createdAt);
    });

    const inactiveTotal = inactiveAccounts.length;
    const inactivePage = inactiveAccounts.slice(0, 100);
    const inactiveEntryCounts = new Map(inactivePage.map((account) => [account.id, 0]));
    for (let offset = 0; offset < inactivePage.length; offset += 100) {
      const ids = inactivePage.slice(offset, offset + 100).map((account) => account.id);
      if (ids.length === 0) continue;
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin
          .from("game_entries")
          .select("user_id")
          .in("user_id", ids)
          .range(from, from + 999);
        if (error) throw error;
        const batch = data ?? [];
        for (const entry of batch) {
          inactiveEntryCounts.set(
            entry.user_id,
            (inactiveEntryCounts.get(entry.user_id) ?? 0) + 1,
          );
        }
        if (batch.length < 1000) break;
      }
    }
    const inactiveItems = inactivePage.map((account) => ({
      ...account,
      entryCount: inactiveEntryCounts.get(account.id) ?? 0,
    }));

    const { count: totalEntries, error: totalError } = await admin
      .from("game_entries")
      .select("id", { count: "exact", head: true });
    if (totalError) throw totalError;

    const { count: added30d, error: recentError } = await admin
      .from("game_entries")
      .select("id", { count: "exact", head: true })
      .gte("created_at", cutoffIso);
    if (recentError) throw recentError;

    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin
        .from("game_entries")
        .select("created_at")
        .gte("created_at", cutoffIso)
        .range(from, from + 999);
      if (error) throw error;
      const batch = data ?? [];
      for (const entry of batch) {
        const day = daily.get(dayKey(entry.created_at));
        if (day) day.entries++;
      }
      if (batch.length < 1000) break;
    }

    const byStatus = await Promise.all(STATUSES.map(async (status) => {
      const { count, error } = await admin
        .from("game_entries")
        .select("id", { count: "exact", head: true })
        .eq("status", status);
      if (error) throw error;
      return { status, count: count ?? 0 };
    }));

    return response({
      generatedAt: now.toISOString(),
      users: {
        total: users.length,
        active30d: activeUsers,
        new30d: newUsers,
        inactive: { days: inactiveDays, total: inactiveTotal, items: inactiveItems },
      },
      library: { totalEntries: totalEntries ?? 0, added30d: added30d ?? 0, byStatus },
      daily: [...daily.values()],
    }, 200, origin);
  } catch (error) {
    console.error("admin-metrics failed", error);
    return response({ error: "Could not load the admin snapshot." }, 500, origin);
  }
});
