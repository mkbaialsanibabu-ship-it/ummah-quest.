import { neon } from "@neondatabase/serverless";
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
    const chosen = await sql`SELECT id, category, prompt_en, prompt_ar, choices, answer_id, reference FROM arena_question_bank WHERE active = TRUE ORDER BY random() LIMIT 5`;
    if (chosen.length < 5) return json({ code:"question_bank_unavailable" }, 503);
    const attemptId = crypto.randomUUID();
    const publicQuestions = chosen.map(q => {
      const correctText = q.choices[q.answer_id][language];
      const shuffled = Object.entries(q.choices).map(([, value]) => value[language]).sort(() => Math.random() - 0.5);
      const choices = shuffled.map((text, index) => ({ id:["a","b","c","d"][index], text }));
      const correctChoice = choices.find(choice => choice.text === correctText);
      return { id:q.id, category:q.category, question:language === "ar" ? q.prompt_ar : q.prompt_en, choices, reference:q.reference, correctChoiceId:correctChoice.id };
    });
    const answerKey = Object.fromEntries(publicQuestions.map(q => [q.id, q.correctChoiceId]));
    const clientQuestions = publicQuestions.map(({ correctChoiceId, ...question }) => question);
    await sql`
      INSERT INTO arena_attempts (id, player_id, question_payload, answer_key, expires_at)
      VALUES (${attemptId}::uuid, ${player.id}::uuid, ${JSON.stringify(clientQuestions)}::jsonb, ${JSON.stringify(answerKey)}::jsonb, now() + interval '15 minutes')
    `;
    return json({ attemptId, expiresInSeconds:900, questions:clientQuestions, maxPoints:100 });
  } catch {
    return json({ code:"challenge_unavailable" }, 503);
  }
}
