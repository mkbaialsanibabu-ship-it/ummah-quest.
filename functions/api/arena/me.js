import { json, getPlayer } from "./_utils.js";

export async function onRequestGet({ request, env }) {
  if (!env.DATABASE_URL) return json({ code:"arena_not_configured", authenticated:false }, 503);
  try {
    const player = await getPlayer(request, env);
    return json({ authenticated:!!player, player:player || null, accountType:player ? "guest" : null });
  } catch {
    return json({ code:"arena_service_unavailable", authenticated:false }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!env.DATABASE_URL) return json({ code:"arena_not_configured" }, 503);
  const { cookieValue, sha256, sameOrigin } = await import("./_utils.js");
  if (!sameOrigin(request)) return json({ code:"origin_not_allowed" }, 403);
  const token = cookieValue(request, "uq_arena_session");
  if (token) {
    const sql = (await import("@neondatabase/serverless")).neon(env.DATABASE_URL);
    await sql`DELETE FROM arena_sessions WHERE token_hash = ${await sha256(token)}`;
  }
  return json({ signedOut:true }, 200, { "Set-Cookie":"uq_arena_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
}
