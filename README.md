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

## Global Arena foundation
- The Global Arena now has daily, weekly and all-time leaderboard views, plus a two-letter country filter.
- `functions/api/arena/leaderboard.js` reads only verified score events from Neon Postgres. It never accepts score submissions from the browser.
- `arena/schema.sql` defines the initial player and verified-score tables. These tables have been created and verified in the Neon project `ummah-quest-global-arena` (EU West 2).
- The leaderboard intentionally shows no sample players. The API still needs the private `DATABASE_URL` secret configured in the Pages Functions environment before it can connect.
- Secure player authentication, server-side challenge validation, tournament scheduling, and the score-submission workflow are still required before international competition can open.
- Configure `DATABASE_URL` as a server-side Pages Function secret. Never put the database connection string in `app.js`, HTML, or other public files.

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
