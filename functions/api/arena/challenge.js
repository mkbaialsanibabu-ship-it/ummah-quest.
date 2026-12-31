import { neon } from "@neondatabase/serverless";
import { arenaQuestions } from "./_lib/arena-questions.js";
import { json, getPlayer, sameOrigin } from "./_lib/arena-utils.js";

export async function onRequestPost({ request, env }) {
  if (!env.DATABASE_URL) return json({ code:"arena_not_configured" }, 503);
  if (!sameOrigin(request)) return json({ code:"origin_not_allowed" }, 403);
  const player = await getPlayer(request, env).catch(() => null);
  if (!player) return json({ code:"player_required" }, 401);
  let body = {};
  try { body = await request.json(); } catch {}
  const language = body.language === "ar" ? "ar" : "en";
  try {
    const sql = neon(env.DATABASE_URL);
    const completedToday = await sql`
      SELECT count(*)::integer AS count FROM arena_score_events
      WHERE player_id = ${player.id}::uuid AND created_at >= date_trunc('day', now())
    `;
    if (completedToday[0].count > 0) return json({ code:"daily_challenge_completed" }, 409);
    const recent = await sql`
      SELECT count(*)::integer AS count FROM arena_attempts
      WHERE player_id = ${player.id}::uuid AND created_at > now() - interval '1 hour'
    `;
    if (recent[0].count >= 20) return json({ code:"challenge_rate_limited" }, 429);
    const chosen = [...arenaQuestions].sort(() => Math.random() - 0.5).slice(0, 5);
    const attemptId = crypto.randomUUID();
    const publicQuestions = chosen.map(q => ({
      id:q.id, category:q.category, question:q[language],
      choices:Object.entries(q.choices).map(([id, value]) => ({ id, text:value[language] })),
      reference:q.reference
    }));
    const answerKey = Object.fromEntries(chosen.map(q => [q.id, q.answer]));
    await sql`
      INSERT INTO arena_attempts (id, player_id, question_payload, answer_key, expires_at)
      VALUES (${attemptId}::uuid, ${player.id}::uuid, ${JSON.stringify(publicQuestions)}::jsonb, ${JSON.stringify(answerKey)}::jsonb, now() + interval '15 minutes')
    `;
    return json({ attemptId, expiresInSeconds:900, questions:publicQuestions, maxPoints:100 });
  } catch {
    return json({ code:"challenge_unavailable" }, 503);
  }
}
