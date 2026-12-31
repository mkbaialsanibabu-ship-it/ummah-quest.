import { neon } from "@neondatabase/serverless";

export function json(data, status = 200, extraHeaders = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

export function cookieValue(request, name) {
  const header = request.headers.get("Cookie") || "";
  const item = header.split(";").map(part => part.trim()).find(part => part.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

export async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function getPlayer(request, env) {
  if (!env.DATABASE_URL) return null;
  const token = cookieValue(request, "uq_arena_session");
  if (!token || token.length < 32 || token.length > 128) return null;
  const sql = neon(env.DATABASE_URL);
  const tokenHash = await sha256(token);
  const rows = await sql`
    SELECT p.id, p.display_name, p.country_code
    FROM arena_sessions s
    JOIN arena_players p ON p.id = s.player_id
    WHERE s.token_hash = ${tokenHash}
      AND s.expires_at > now()
      AND p.status = 'active'
    LIMIT 1
  `;
  return rows[0] || null;
}

export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}
