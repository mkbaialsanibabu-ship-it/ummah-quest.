import { neon } from "@neondatabase/serverless";
import { json, getPlayer, sameOrigin } from "../arena/_lib/arena-utils.js";

const TRACK_METERS = 1800;
const MAX_PLAYERS = 4;

export async function onRequestPost({ request, env }) {
  if (!env.DATABASE_URL) return json({ code: "race_not_configured" }, 503);
  if (!sameOrigin(request)) return json({ code: "origin_not_allowed" }, 403);
  const player = await getPlayer(request, env).catch(() => null);
  if (!player) return json({ code: "player_required", message: "Create your player profile in Global Arena first." }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ code: "invalid_json" }, 400); }
  const action = String(body.action || "");
  const sql = neon(env.DATABASE_URL);

  try {
    if (action === "join") {
      const existing = await sql`
        SELECT m.id, m.status
        FROM race_matches m
        JOIN race_match_players p ON p.match_id = m.id
        WHERE p.player_id = ${player.id}::uuid AND m.status IN ('waiting','running')
        ORDER BY m.created_at DESC LIMIT 1
      `;
      if (existing.length) return readMatch(sql, existing[0].id, player.id);

      let rooms = await sql`
        SELECT m.id FROM race_matches m
        WHERE m.status = 'waiting' AND m.created_at > now() - interval '90 seconds'
          AND (SELECT count(*) FROM race_match_players p WHERE p.match_id = m.id) < ${MAX_PLAYERS}
        ORDER BY m.created_at ASC LIMIT 1
      `;
      let matchId = rooms[0]?.id;
      if (!matchId) {
        matchId = crypto.randomUUID();
        await sql`INSERT INTO race_matches (id, status) VALUES (${matchId}::uuid, 'waiting')`;
      }
      await sql`
        INSERT INTO race_match_players (match_id, player_id, display_name, country_code)
        VALUES (${matchId}::uuid, ${player.id}::uuid, ${player.display_name}, ${player.country_code})
        ON CONFLICT (match_id, player_id) DO NOTHING
      `;
      const count = await sql`SELECT count(*)::int AS n FROM race_match_players WHERE match_id = ${matchId}::uuid`;
      if (count[0].n >= 2) {
        await sql`UPDATE race_matches SET status = 'running', started_at = COALESCE(started_at, now()) WHERE id = ${matchId}::uuid AND status = 'waiting'`;
      }
      return readMatch(sql, matchId, player.id);
    }

    const matchId = String(body.matchId || "");
    if (!/^[0-9a-f-]{36}$/i.test(matchId)) return json({ code: "invalid_match" }, 400);
    const membership = await sql`SELECT 1 FROM race_match_players WHERE match_id = ${matchId}::uuid AND player_id = ${player.id}::uuid`;
    if (!membership.length) return json({ code: "not_in_match" }, 403);

    if (action === "state") return readMatch(sql, matchId, player.id);

    if (action === "advance") {
      const meters = Math.max(0, Math.min(TRACK_METERS, Math.floor(Number(body.meters) || 0)));
      await sql`
        UPDATE race_match_players SET meters = GREATEST(meters, ${meters}), updated_at = now(),
          finished_at = CASE WHEN GREATEST(meters, ${meters}) >= ${TRACK_METERS} THEN COALESCE(finished_at, now()) ELSE finished_at END
        WHERE match_id = ${matchId}::uuid AND player_id = ${player.id}::uuid
      `;
      const winners = await sql`SELECT player_id FROM race_match_players WHERE match_id = ${matchId}::uuid AND meters >= ${TRACK_METERS} ORDER BY finished_at ASC NULLS LAST, updated_at ASC LIMIT 1`;
      if (winners.length) await sql`UPDATE race_matches SET status = 'finished', finished_at = COALESCE(finished_at, now()) WHERE id = ${matchId}::uuid`;
      return readMatch(sql, matchId, player.id);
    }

    if (action === "leave") {
      await sql`DELETE FROM race_match_players WHERE match_id = ${matchId}::uuid AND player_id = ${player.id}::uuid`;
      await sql`UPDATE race_matches SET status = 'finished', finished_at = now() WHERE id = ${matchId}::uuid AND status = 'waiting' AND NOT EXISTS (SELECT 1 FROM race_match_players WHERE match_id = ${matchId}::uuid)`;
      return json({ left: true });
    }

    return json({ code: "unknown_action" }, 400);
  } catch {
    return json({ code: "race_service_unavailable" }, 503);
  }
}

async function readMatch(sql, matchId, playerId) {
  const matches = await sql`SELECT id, status, created_at, started_at, finished_at FROM race_matches WHERE id = ${matchId}::uuid`;
  if (!matches.length) return json({ code: "match_not_found" }, 404);
  const players = await sql`
    SELECT player_id, display_name, country_code, meters, finished_at
    FROM race_match_players WHERE match_id = ${matchId}::uuid
    ORDER BY meters DESC, joined_at ASC
  `;
  return json({
    match: matches[0],
    players: players.map(p => ({ id: p.player_id, name: p.display_name, country: p.country_code, meters: p.meters, finished: !!p.finished_at, you: p.player_id === playerId })),
    trackMeters: TRACK_METERS,
    minimumPlayers: 2,
    maximumPlayers: MAX_PLAYERS
  }, 200, { "Cache-Control": "no-store" });
}
