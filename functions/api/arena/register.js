import { neon } from "@neondatabase/serverless";
import { json, sameOrigin, sha256 } from "./_lib/arena-utils.js";

export async function onRequestPost({ request, env }) {
  if (!env.DATABASE_URL) return json({ code:"arena_not_configured" }, 503);
  if (!sameOrigin(request)) return json({ code:"origin_not_allowed" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ code:"invalid_json" }, 400); }
  const displayName = String(body.displayName || "").trim().replace(/\s+/g, " ");
  const countryCode = String(body.countryCode || "").trim().toUpperCase();
  if (displayName.length < 3 || displayName.length > 24 || /[<>\u0000-\u001f]/.test(displayName)) {
    return json({ code:"invalid_display_name", message:"Use a display name between 3 and 24 characters." }, 400);
  }
  if (!/^[A-Z]{2}$/.test(countryCode)) return json({ code:"invalid_country", message:"Use a two-letter country code, such as NG." }, 400);

  try {
    const sql = neon(env.DATABASE_URL);
    const playerId = crypto.randomUUID();
    const authSubject = "guest:" + crypto.randomUUID();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const token = Array.from(tokenBytes, b => b.toString(16).padStart(2, "0")).join("");
    const tokenHash = await sha256(token);
    const rows = await sql`
      INSERT INTO arena_players (id, auth_subject, display_name, country_code)
      VALUES (${playerId}::uuid, ${authSubject}, ${displayName}, ${countryCode})
      RETURNING id, display_name, country_code
    `;
    await sql`
      INSERT INTO arena_sessions (player_id, token_hash, expires_at)
      VALUES (${playerId}::uuid, ${tokenHash}, now() + interval '30 days')
    `;
    return json({ authenticated:true, player:rows[0], accountType:"guest" }, 201, {
      "Set-Cookie":"uq_arena_session=" + token + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000"
    });
  } catch {
    return json({ code:"arena_registration_failed" }, 503);
  }
}
