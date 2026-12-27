// @ts-nocheck
// Retained temporarily so an already-known URL cannot perform privileged work.
// Weekly snapshots now run entirely inside Postgres through pg_cron.
Deno.serve(() => {
  return new Response(
    JSON.stringify({ error: "This endpoint has been retired" }),
    { status: 410, headers: { "Content-Type": "application/json" } },
  );
});
