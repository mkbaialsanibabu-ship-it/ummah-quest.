import { neon } from "@neondatabase/serverless";

export async function onRequestGet({ request, env }) {
  if (!env.DATABASE_URL) {
    return Response.json({ code: "arena_not_configured", rows: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const url = new URL(request.url);
  const requestedPeriod = url.searchParams.get("period") || "daily";
  const period = ["daily", "weekly", "all"].includes(requestedPeriod) ? requestedPeriod : "daily";
  const requestedCountry = (url.searchParams.get("country") || "").trim().toUpperCase();
  if (requestedCountry && !/^[A-Z]{2}$/.test(requestedCountry)) {
    return Response.json({ code: "invalid_country", rows: [] }, { status: 400 });
  }

  try {
    const sql = neon(env.DATABASE_URL);
    const country = requestedCountry || null;
    const rows = await sql`
      WITH totals AS (
        SELECT
          p.id,
          p.display_name,
          p.country_code,
          COALESCE(SUM(s.points), 0)::integer AS points
        FROM arena_players p
        LEFT JOIN arena_score_events s
          ON s.player_id = p.id
          AND s.verified = TRUE
          AND (
            ${period} = 'all'
            OR (${period} = 'daily' AND s.created_at >= date_trunc('day', now()))
            OR (${period} = 'weekly' AND s.created_at >= date_trunc('week', now()))
          )
        WHERE (${country}::text IS NULL OR p.country_code = ${country})
          AND p.status = 'active'
        GROUP BY p.id, p.display_name, p.country_code
      )
      SELECT
        row_number() OVER (ORDER BY points DESC, display_name ASC)::integer AS rank,
        display_name,
        country_code,
        points
      FROM totals
      WHERE points > 0
      ORDER BY rank
      LIMIT 50
    `;

    return Response.json({ period, country: country || "GLOBAL", rows }, {
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
    });
  } catch (error) {
    return Response.json({ code: "arena_schema_missing", rows: [] }, {
      status: 503,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
    });
  }
}
