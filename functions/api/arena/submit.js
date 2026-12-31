import { neon } from "@neondatabase/serverless";
import { json, getPlayer, sameOrigin } from "./_lib/arena-utils.js";

export async function onRequestPost({ request, env }) {
  if (!env.DATABASE_URL) return json({ code:"arena_not_configured" }, 503);
  if (!sameOrigin(request)) return json({ code:"origin_not_allowed" }, 403);
  const player = await getPlayer(request, env).catch(() => null);
  if (!player) return json({ code:"player_required" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ code:"invalid_json" }, 400); }
  const attemptId = String(body.attemptId || "");
  const answers = body.answers;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId) || !Array.isArray(answers) || answers.length !== 5) {
    return json({ code:"invalid_submission" }, 400);
  }
  const submitted = {};
  for (const item of answers) {
    if (!item || typeof item.questionId !== "string" || !/^[a-z0-9-]{3,40}$/.test(item.questionId) || !["a","b","c","d"].includes(item.choiceId)) {
      return json({ code:"invalid_submission" }, 400);
    }
    if (submitted[item.questionId]) return json({ code:"duplicate_answer" }, 400);
    submitted[item.questionId] = item.choiceId;
  }

  try {
    const sql = neon(env.DATABASE_URL);
    const attempts = await sql`
      SELECT answer_key FROM arena_attempts
      WHERE id = ${attemptId}::uuid AND player_id = ${player.id}::uuid
        AND completed_at IS NULL AND expires_at > now()
      LIMIT 1
    `;
    if (!attempts.length) return json({ code:"attempt_expired_or_used" }, 409);
    const key = attempts[0].answer_key;
    const ids = Object.keys(key);
    if (ids.length !== 5 || ids.some(id => !Object.prototype.hasOwnProperty.call(submitted, id)) || Object.keys(submitted).length !== 5) {
      return json({ code:"answers_do_not_match_attempt" }, 400);
    }
    const correct = ids.reduce((sum, id) => sum + (submitted[id] === key[id] ? 1 : 0), 0);
    const points = correct * 20;
    const claimed = await sql`
      UPDATE arena_attempts SET completed_at = now(), points = ${points}
      WHERE id = ${attemptId}::uuid AND player_id = ${player.id}::uuid
        AND completed_at IS NULL AND expires_at > now()
      RETURNING id
    `;
    if (!claimed.length) return json({ code:"attempt_already_submitted" }, 409);
    const scoreRows = await sql`
      INSERT INTO arena_score_events (player_id, challenge_id, points, verified)
      VALUES (${player.id}::uuid, ${attemptId}, ${points}, TRUE)
      ON CONFLICT (player_id, challenge_day) WHERE verified = TRUE DO NOTHING
      RETURNING id
    `;
    if (!scoreRows.length) return json({ code:"daily_challenge_completed" }, 409);
    return json({ submitted:true, correct, total:5, points, player:{ display_name:player.display_name, country_code:player.country_code } });
  } catch {
    return json({ code:"submission_unavailable" }, 503);
  }
}
