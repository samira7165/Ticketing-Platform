# Cholo Bangladesh — Concert Ticketing (Next.js)

Free concert passes for Grameenphone customers: register, verify by OTP, get a QR pass.
Includes day-wise registration windows, a digital merch section and a lyrics songbook.

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. With `OTP_DEV_MODE=true` (dev only) the OTP is shown on screen, so you can test without SMS.

## Use MySQL

The admin dashboard and public routes use the same data source. Set the server-only `MYSQL_URL` in `.env.local` to use MySQL for registrations, OTPs, song requests, content, game data, music metadata and contest entries.

1. Create an empty MySQL database with the `utf8mb4` character set. Keep the existing `DATA_DIR` and `CONTENT_FILE` settings if you are migrating an existing installation.
2. Stop the app that writes the JSON files and back up the data directory and any custom content file. Set `MYSQL_URL`, then run `npm run db:migrate`. The migration creates the schema and imports existing collections. Running it again leaves collections already in MySQL intact.
3. Start the app and check `/admin`. Keep the audio and artwork under `DATA_DIR/music` available to the new instance. MySQL holds their metadata and filenames.

Leaving `MYSQL_URL` empty enables local JSON storage for development. When MySQL is configured, database errors fail the request instead of writing to JSON.

MySQL transactions serialize writes to preserve existing registration limits and other business rules. This is a compatibility migration that keeps the existing data collections as JSON documents in MySQL. Load-test the intended traffic before launch. Multiple app instances also need shared audio storage and shared rate limiting. The media-processing queue currently runs inside the app process.

## Pages

| Route | What it does |
|---|---|
| `/` | Landing: hero, line-up, day-by-day registration status (live), how it works, FAQ |
| `/register` | Pick night → name, contact no., GP no. → OTP → QR pass (`?day=1` preselects a night) |
| `/merch` | Digital merch with filters; claim unlocks after you have a pass, some unlock at the gate |
| `/lyrics` | Set list + sing-along reader, Bangla / Romanised toggle, ↑ ↓ keys |
| `/game` | Games hub: a card per game (from `src/lib/games/registry.ts`) |
| `/game/guess-the-song` | *Guess the Song*: hear a short clip, pick the title from 4, 5 songs a game; personal best, share card |
| `/game/guess-the-song/leaderboard` | Overall, daily and per-concert boards (per difficulty), best game per player |
| `/game/finish-the-line` | *Finish the Line*: daily 5-round lyrics game for pass holders, leaderboard, points unlock merch (`/game/leaderboard` redirects to its board) |
| `/experience` | Immersive mode: a 3D walk through the crowd to the stage, the bands one by one on the LED wall, song requests, registration in an overlay (see below) |
| `/admin` | Staff sign-in for registrations, content, music, games, and account management |

## Where to change things

- **Event details, line-up, songs and lyrics:** in the admin dashboard, **Content** tab (no code change needed).
  `src/lib/event.ts` only holds the starting defaults.
- **Registration days and merch:** `src/lib/event.ts`.
- **Registration windows:** each day in `DAYS` has `opensAt`, `closesAt` and `capacity`. A day is
  *upcoming* before `opensAt`, *open* between, and *closed* after `closesAt` or when passes run out.
- **SMS gateway:** `src/lib/sms.ts` — plug in the provider's API.
- **Real merch files:** put them in `public/merch/` and set `file` on the item.
- **Lyrics:** only add real lyrics once the bands/labels have given permission.
- **Immersive mode bands:** `BANDS` in `src/lib/event.ts` (placeholders until the artists give permission). Logos and member photos go in `public/bands/<id>/` (`logo.png`, `member-1.jpg`, …); a missing image shows the name in type instead. Everything else worth tuning (walk speed, crowd size, beam count, bloom, orbit limits, the crowd's look in `XP.silhouettes`) is in `XP` in `src/lib/experience.ts`. The crowd's people are drawn as vector silhouettes in `src/components/experience/crowd/silhouettes.ts` (add or change shapes in `SHAPES`).

## Admin dashboard

Set `ADMIN_PASSWORD` in `.env.local` and open `/admin`. Sign in with that setup password, then open **Admin accounts** to create the first named owner. After that, staff sign in with their own username and password. The setup password stops granting access.

The owner can create accounts, reset passwords, change roles, or disable accounts. These changes revoke the affected account's sessions. Keep at least one enabled owner.

| Role | Access |
|---|---|
| Owner | All sections and administrator accounts |
| Registration manager | Registration days, participants, and song requests |
| Games manager | Game settings, leaderboards, and game music |
| Contest manager | Music contest settings, submissions, and winners |
| Content editor | Event information, line-up, and lyrics |

Registration managers and owners can:

- **Registration:** *Auto* follows `opensAt`/`closesAt`; *Open* opens it now regardless of dates; *Closed* stops new passes.
  A day still closes when it's full, even in *Open*.
- **Ticket limit:** overrides `capacity` from `event.ts`. Lowering it below the passes already issued closes the day; issued passes stay valid.
- **Registrations:** every verified pass, filter by night, search by name/number/pass ID, export to CSV.

**Content tab** (event details, line-up, songs and lyrics):

- **Event details:** name, venue, gate time, hotline (used in the hero ticket, footer and pass).
- **Line-up:** per night, the concert date, headliner and supporting bands (home page; the date also shows on registration cards).
- **Songs and lyrics:** add, edit, reorder and delete songs. Type or paste lyrics (one line per line), or **Upload .txt**
  for the Bangla and Romanised versions. Keep both the same length: the game pairs lines by position.
  A "game check" shows how many daily-game rounds the saved songs can make.
- **Backup and restore:** download all content as JSON, upload a JSON file to restore it, or reset to `event.ts`.

Content is saved to `data/content.json` (or `CONTENT_FILE`), so it survives restarts, and goes live immediately.
If people have already played today's game, today's rounds stay frozen; lyric changes reach the game the next day.

Admin settings are saved with the passes in `data/store.json`, so they survive a restart.
Admin endpoints (all need the admin session cookie): `POST /api/admin/login {password}`, `POST /api/admin/logout`,
`GET /api/admin/overview`, `POST /api/admin/days {id, mode?, capacity?}` (`capacity: null` resets), `GET /api/admin/passes.csv?day=`,
`GET /api/admin/content` → `{ content: { event, nights, songs, updatedAt }, gameRounds }`,
`POST /api/admin/content { event?, nights?, songs? }` (replaces the sections sent; `{ reset: true }` restores defaults).
Shapes: `event { name, venue, gatesOpen, hotline }`, `nights [{ id, date, headliner, bands: string[] }]`,
`songs [{ id, title, band, night, bn: string[], ro: string[] }]` (`bn`/`ro` may also be sent as one block of text).

## API (the contract your NestJS backend should copy)

The app ships with mock routes in `src/app/api` and a small store (`src/lib/store.ts`) saved to `data/store.json`
(OTP codes stay in memory only). To move to NestJS, build the same endpoints there,
then set `NEXT_PUBLIC_API_BASE=http://your-nest-server` and delete `src/app/api`.

- `GET /api/days` → `{ days: [{ id, label, concertDate, opensAt, closesAt, capacity, status, taken, left }] }`
- `POST /api/otp/send` `{ day, name, phone, gp }` → `{ ok, expiresInSec, resendInSec }`
  - checks: name, BD mobile, GP prefix 017/013, day is open, no existing pass, 45 s resend cooldown
- `POST /api/otp/verify` `{ gp, code }` → `{ ok, pass: { id, day, name, phone, gp, createdAt } }`
  - checks: code exists, not expired (5 min), max 5 tries, day still open; one pass per GP number per day

### Game: Finish the Line

Each day (Asia/Dhaka date) everyone gets the same 5 rounds, built from `SONGS` in `event.ts` with a seed of
`GAME_SEED_SECRET` + the date. A round is one lyric line with its last 2–4 words hidden and 4 endings to pick from.
Score is worked out on the server: correct = 100 + remaining seconds × 10 (max 200), wrong or timeout = 0.
The clock starts on the server when a round is shown (`/api/game/start`), so the browser can't claim extra time.
Each GP number can answer each round of a day once. The streak (correct answers in a row) carries across days.

- `GET /api/game/daily?date=YYYY-MM-DD` (date optional, default today; future dates rejected)
  → `{ ok, date, version, roundMs, rounds: [{ round, title, band, night }] }` (song names only: no lyrics or options)
- `POST /api/game/daily` `{ passId, gp, date? }` → the same, plus `prompt`, `hidden` and `options` for rounds this GP number already started
- `POST /api/game/start` `{ passId, gp, date, version, round }` → `{ ok, msLeft, round: { …, prompt: {bn, ro}, hidden: {bn, ro}, options: [{bn, ro}] × 4 } }`
  - starts the round's clock once (a reload keeps the same clock); today only; 409 if `version` is out of date (reload the rounds)
  - never includes the answer index
- `POST /api/game/answer` `{ passId, gp, date, version, round, choice, msLeft }`
  → `{ ok, correct, correctAnswer: { choice, bn, ro }, points, dayPoints, totalPoints, streak, answered, rounds, done }`
  - `choice` is 0–3, or `null` when the timer ran out; the time left comes from the server's round start (+1.5 s for the network);
    the browser's `msLeft` can only lower it; an answer after that counts as a timeout
  - checks: pass exists for that `passId` + `gp` (403), round was started (409), `date` is today (or yesterday for 10 min after the round started, so a game that crosses midnight can finish) (410), round exists, **round not already answered (409)**
- `GET /api/game/leaderboard?date=YYYY-MM-DD` (default today)
  → `{ ok, date, players, rows: [{ rank, gp: "+88 017•••••123", points, correct, answered }] }` (top 20; ties → more correct, then earlier)

Store: `gamePlays` keyed `${date}:${gp}` (answers per round, points) and `gamePlayers` keyed `gp` (`totalPoints`, `streak`, `lastDaily`).
Merch items with `unlockPoints` can be claimed once the player's total reaches that number.

### Guess the Song and the music library

Full design, data model, security notes and deployment: **[docs/games.md](docs/games.md)**.
Player endpoints take `Authorization: Bearer <player token>`; admin endpoints need the admin session cookie.

Player sign-in (GP number verified by OTP, or an existing pass; no second account system):

- `POST /api/player/session` `{ passId, gp }` → `{ token, gp, name }`
- `POST /api/player/otp/send` `{ name, gp }` → `{ ok, expiresInSec, resendInSec }` · `POST /api/player/otp/verify` `{ gp, code }` → `{ token, gp, name }`

Gameplay (server picks songs, keeps the answers, starts the clock and scores):

- `GET /api/games/guess-the-song` → rules, modes, nights that can be played (+ the player's stats with a token)
- `POST /api/games/guess-the-song/sessions` `{ difficulty?, night? }` → `{ sessionId, total, rules, question, preloadUrl }`
- `POST …/sessions/:id/next` → `{ done:false, question, preloadUrl, score }` or `{ done:true, score }`
- `POST …/sessions/:id/start` `{ questionId }` (clip began playing) · `POST …/sessions/:id/answer` `{ questionId, optionId|null, clientElapsedMs }`
  → `{ correct, correctOptionId, correctTitle, artist, points, score, done }` (idempotent)
- `POST …/sessions/:id/void` `{ questionId, reason }` (clip failed: no penalty, reserve song) · `POST …/sessions/:id/exit` · `GET …/sessions/:id/result`
- `GET /api/games/guess-the-song/audio/:sessionId/:questionId` → the clip (only for the open or next question)
- `GET /api/games/guess-the-song/leaderboard?board=overall|daily|concert&difficulty=&date=&night=` → top 50, masked numbers

Admin:

- Music library: `GET|POST /api/admin/music` (list with `q, genre, night, status` · multipart upload), `GET|PATCH|DELETE /api/admin/music/:id`,
  `POST …/:id/retry`, `GET …/:id/original`, `GET|POST|DELETE …/:id/artwork`, `POST …/:id/clips` `{ startSec, lengthSec }`,
  `PATCH …/:id/clips/:clipId` `{ action: approve|unapprove|regenerate, startSec?, lengthSec? }`, `DELETE …/:id/clips/:clipId`, `GET …/:id/clips/:clipId/audio`
- Game: `GET|PUT /api/admin/games/guess-the-song` (settings + readiness), `POST|DELETE …/thumbnail`,
  `GET …/sessions?date=&status=&q=&suspicious=1&format=csv`, `POST …/sessions` `{ id, invalid, reason }`,
  `GET …/leaderboard?board=&difficulty=&date=&night=&format=csv`, `GET …/analytics?from=&to=&night=&format=csv&section=daily|songs`

### Immersive mode (/experience)

- `POST /api/song-request` `{ gp, bandId, song, passId? }` → `{ ok, requestId }`. Needs a pass for that GP number
  (`403` without one). When `passId` is sent it must match that pass (`403` otherwise); the site always sends it.
  `bandId` is a `BANDS` id and `song` one of that band's `songs` (`400` otherwise). One request per band per GP number
  (`409` for a second). Stored as `bandRequests` next to the other collections (JSON file or MySQL document); rate-limited per number and IP.
- The page needs WebGL. With reduced motion, without WebGL, or on phones that report 2 GB of memory or less, it shows a simple
  step-by-step version instead (also at `/experience?view=simple`). Same requests and registration either way.
- The home page links to it ("Enter the experience") and so does the nav ("Immersive"). The last choice is kept in
  `localStorage` (`gpc-mode`) only to word that link; nobody is redirected.

#### Band members on stage

On each band's step (one scroll per band: name, logo and members together) the members rise onto the stage as photo cut-outs (see `MEMBERS_PLAN.md`). To add a band's
members:

1. Put one full-body photo per member (feet in shot, from the band or the organisers, never from the internet) in
   `assets-src/members/<band-id>/<member-slug>.jpg`. The band id is the logo slug in `src/lib/bands.ts`.
2. Run `node scripts/prepare-members.mjs` (or `… <band-id>` for one band). Photos that already have a transparent
   background are used as they are; others need `rembg` on your PATH (`pip install "rembg[cli]"`), or cut them out
   yourself. Out come `public/bands/<band-id>/members/<slug>.png` + `.webp`, trimmed and 1600 px tall. Set
   `MEMBERS_DEPTH_CMD` to also make an optional depth map (desktop relief).
3. Paste the printed lines into `BAND_MEMBERS` in `src/lib/event.ts` and fill in names, roles and an optional `bio`.
   The line-up order comes from the roles (vocals centre, guitars beside, bass next, keys at the side, drums on the
   riser); `position: 'left-2'` etc. overrides it.

A member without a photo shows as a dark silhouette. Every number (spacing, timings, lights, camera) is in `XP.lineup`
in `src/lib/experience.ts`. To check the line-up without real photos, run `node scripts/make-test-members.mjs` once and
open `/experience?members=test` on the dev server (the first three bands get 7, 4 and 5 grey test members).

**Real footage (video members).** A member filmed on a green screen plays as a looping cut-out instead of a photo.
Each member is shown as the best option available: a Gaussian splat, then video, then photo, then a silhouette.

1. Film each member alone, full body with the feet in shot, 8–15 s in an idle concert pose with natural movement,
   in front of an evenly lit green screen. Put the clips in `assets-src/members/<band-id>/<member-slug>.mp4` (or `.mov`).
2. Run `node scripts/prepare-member-video.mjs` (or `… <band-id>`). It needs ffmpeg and ffprobe on your PATH. It does
   these steps:
   - keys out the green, including where the green falls into shadow, while keeping black clothes and hair;
   - removes green spill and softens the edge by 1 px;
   - crops to the person and scales to 1600 px tall;
   - crossfades the last 0.3 s into the first, so the loop has no seam.

   It writes `<slug>.webm` (VP9 with alpha), `<slug>-720.webm` for phones and a `<slug>.png`/`.webp` poster frame, and
   warns if a clip is over 3 MB (trim with `--start`/`--end`). If green remains, lower `--high` (default 55). If the
   person's edges go see-through, raise `--low` (default 20).
3. Add the printed `video: { … }` to each member in `BAND_MEMBERS`, plus `height` (1.70–1.85 m) if you know it.

**Safari** can't play VP9 with alpha. It needs HEVC with alpha in a `.mov`, which only Apple's encoder writes, so this
step needs a Mac:

1. Run the script with `--prores` to also get `<slug>.prores.mov` (ProRes 4444 with alpha).
2. On a Mac, run either:
   `avconvert --preset PresetHEVCHighestQualityWithAlpha --source <slug>.prores.mov --output <slug>.mov`
   or `ffmpeg -i <slug>.prores.mov -c:v hevc_videotoolbox -alpha_quality 0.75 -tag:v hvc1 -b:v 2M <slug>.mov`.
3. Put `<slug>.mov` next to the WebM and add `mov: '/bands/<id>/members/<slug>.mov'` to the member's `video`.

Without it, Safari shows the poster frame.

**Gaussian splats (optional, real 3D).** A member with `splat: '/bands/<id>/members/<slug>.splat'` (`.ply` and `.spz`
work too) is drawn as a splat with Spark (`@sparkjsdev/spark`). It is fitted to the member's height with the feet on
the stage, and the camera may look all the way around it. Splats load only on desktops with a fast connection; phones,
slow connections and Data Saver get the video or photo. Captures are usually stored upside down (y-down), and that is
the default. Set `splatUp: 'y'` if a splat appears upside down.

To try all three, run `node scripts/make-test-videos.mjs` and then `node scripts/prepare-member-video.mjs test`. In the
`?members=test` line-up, Warfaze then has two video members and a splat member, and Miles has one video member.

### FFmpeg (required for the music library)

Uploads are analysed and clips are cut with FFmpeg on the server (no paid or third-party APIs).

- **Windows:** `winget install Gyan.FFmpeg` (then open a new terminal), or set `FFMPEG_PATH` and `FFPROBE_PATH` in `.env.local` to the `.exe` files.
- **macOS:** `brew install ffmpeg` · **Ubuntu/Debian:** `sudo apt install ffmpeg` · **Docker:** add `RUN apt-get update && apt-get install -y ffmpeg`.
- Check: `ffmpeg -version` and `ffprobe -version`. Admin → Music library shows a red warning while the server can't find them.

### Tests

- `npm test`: unit tests for scoring, question generation, distractors, timing caps, ranking and settings (Node's built-in runner).
- `npm run test:e2e`: the whole flow against a running dev server with FFmpeg: upload, processing, clips, approval, sign-in,
  playing, idempotent answers, timer expiry, audio failure, leaderboard, attempt limit, invalidation. It uses generated test tones
  and removes what it created. After setting up named accounts, supply `E2E_ADMIN_USERNAME` and `E2E_ADMIN_PASSWORD` for a Games manager or owner.
  `npm run seed:music` does the same but keeps the test songs as development data.
- `npm run typecheck` and `npm run build`.

Errors always come back as `{ ok: false, error: "message for the user" }`.

### Music contest (/contest)

People make a song with Suno (or any music tool), then upload it here. Suno has no public API yet, so songs come in as
files; a future Suno integration only needs to save its audio through `lib/contest.ts` with `source: 'suno-api'`.
Entering needs a verified GP number (the same OTP sign-in as Guess the Song; pass holders are signed in automatically).
Songs are saved under `data/music/contest`, entries in `data/contest.json`. Admins listen, shortlist and mark winners in
**Admin → Music contest**, then tick "Announce the winners" to show them on the contest page.

- `GET /api/contest` → rules, `state` (open/upcoming/closed/off), announced `winners`, and with a player token the player's own entries
- `POST /api/contest/entries` multipart `file, title, sunoUrl?, story?, agree=true` (player token) → `{ entry }`
  - MP3/M4A/WAV/OGG checked by content, size limit and songs per number from the settings (default 30 MB, 3 songs); Suno links must be suno.com/song/… or suno.com/s/…
- `DELETE /api/contest/entries/:id` (player token) → withdraw while entries are open and the song isn't being judged
- `GET /api/contest/audio/:id?k=<listen key>` → the song (the owner's own entries, and announced winners)
- Admin: `GET|PUT /api/admin/contest` (entries, counts, settings) · `PATCH|DELETE /api/admin/contest/entries/:id` (`status`: submitted, shortlisted, winner, rejected; `adminNote`)
  · `GET /api/admin/contest/entries/:id/audio[?download=1]` · `GET /api/admin/contest.csv`

## Before launch

- Configure MySQL for persistent data and load-test registration and game traffic.
- OTP sends and checks are rate-limited per number and per IP (in memory, one server); add a CAPTCHA if bots show up.
  Set `TRUST_PROXY_HOPS` to the number of proxies in front of the app (default 1) so the real client IP is used.
- Real QR (sign the pass id so it can't be forged) and a gate scanner app that marks check-ins.
- Content needs persistent writable storage in JSON mode. Consider an approval step before lyrics go live.
- Game: set a long random `GAME_SEED_SECRET`; check merch point unlocks on the server, not just on the device; add real (licensed) lyrics.
- Guess the Song: set `PLAYER_TOKEN_SECRET`; install FFmpeg on the server; use shared object storage (S3)
  and a durable job queue before running more than one server; only upload songs
  you hold the rights to. See docs/games.md → "Before launch".
- Music contest: agree the contest terms with legal. Songs made on Suno's free plan can't be used commercially, so ask
  entrants to use a paid Suno plan (or license the winner) before playing it at the concert.
- Confirm with GP how to check a number is really on their network (prefix check alone isn't proof, because of number porting).
