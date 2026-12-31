import { neon } from "@neondatabase/serverless";
import { json } from "./_lib/arena-utils.js";

export async function onRequestGet({ request, env }) {
  if (!env.DATABASE_URL) return json({ code:"arena_not_configured", rows:[] }, 503);
  const url = new URL(request.url);
  const requested = url.searchParams.get("period") || "daily";
  const period = ["daily","weekly","all"].includes(requested) ? requested : "daily";
  try {
    const sql = neon(env.DATABASE_URL);
    const rows = await sql`
      SELECT p.country_code,
        count(DISTINCT p.id)::integer AS players,
        sum(s.points)::integer AS points
      FROM arena_players p
      JOIN arena_score_events s ON s.player_id = p.id AND s.verified = TRUE
        AND (
          ${period} = 'all'
          OR (${period} = 'daily' AND s.created_at >= date_trunc('day', now()))
          OR (${period} = 'weekly' AND s.created_at >= date_trunc('week', now()))
        )
      WHERE p.status = 'active'
      GROUP BY p.country_code
      HAVING sum(s.points) > 0
      ORDER BY points DESC, p.country_code ASC
      LIMIT 20
    `;
    return json({ period, rows });
  } catch {
    return json({ code:"nations_unavailable", rows:[] }, 503);
  }
}
