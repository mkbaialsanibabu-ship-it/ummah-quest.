# UMMAH QUEST

A mobile-first Islamic learning adventure designed for an international audience, with English and Arabic interfaces.

## Languages
- English
- Arabic, with right-to-left layout
- Hausa is not offered in the public language selector.

## Run locally
Open index.html in a browser, or serve the folder with any static web server. No build step or paid service is required.

## Current playable features
- Quran, Islamic knowledge, Islamic history and Arabic vocabulary quizzes.
- Arabic-to-meaning memory-match mini-game.
- English and Arabic UI.
- XP, levels, achievements, daily challenge and locally saved progress.
- Six story chapters, unlockable regions, relics, hero abilities and guardian challenges.
- Sound toggle, accessible controls and reduced-motion support.
- Responsive layout designed for mobile browsers.

## Global Arena

- The live player leaderboard reads only verified score events from Neon Postgres. Daily, weekly, all-time and country filters are available. The Nations Cup panel separately aggregates verified points by country.
- Guest player profiles are created server-side. A random session token is stored only as a SHA-256 hash in Neon and sent to the browser in a Secure, HttpOnly, SameSite cookie.
- The server issues five-question challenges from a question bank stored in Neon. Correct answers are stored only in the private database (not in this public repository or the browser response); answer choices are shuffled for each attempt. The submit endpoint checks every answer, expires attempts after 15 minutes, prevents re-use, calculates the score itself, and enforces one verified score per player per UTC day.
- The score API never accepts a client-supplied XP total. Only a completed server-validated attempt creates a verified score event.
- Guest profiles are browser-session based and do not yet provide email/social sign-in or cross-device account recovery. Do not describe them as fully authenticated accounts.
- Daily/weekly competition scheduling, anti-abuse monitoring, moderation and prize operations remain future work. The Arena is an initial playable verified challenge system, not yet a full esports platform.
- Required Cloudflare Pages Functions secret: `DATABASE_URL`. Never place the database connection string in HTML, `app.js`, or other public files.
- Database migrations: `arena/migrations/002_global_arena_sessions.sql` adds sessions, attempts and the daily-score guard; `arena/migrations/003_private_question_bank.sql` creates the private question bank. Both are additive. The current Neon database has these tables and ten active questions seeded.

## Content integrity
Questions include source/reference labels. Quran questions refer to surah/ayah locations; hadith-based foundational knowledge cites well-known collections. This is an educational game, not a source of fatwas. Have qualified reviewers verify and expand the question bank before public launch. Do not add unverified narrations or attribute quotations without checking the original source.

## Data and privacy
Progress is currently stored in the current browser using localStorage. It is not synced across devices or accounts.

## Roadmap
1. Add the private Neon `DATABASE_URL` to the Pages Functions environment.
2. Add secure player accounts and cloud-synced progress.
3. Implement server-validated challenge attempts and anti-cheat controls.
4. Open daily/weekly tournaments and country rankings after validation is complete.
5. Review and expand the vetted question bank with qualified Islamic reviewers.

## Deploy
Static website: publish the repository root with GitHub Pages or Cloudflare Pages. No build command is required; output directory is /.
