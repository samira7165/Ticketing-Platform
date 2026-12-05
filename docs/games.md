# Games and the music library

This covers **Guess the Song**, the shared **music library** and the **games section** (`/game`).
API summaries are in the README; this file explains the design and what to move when the NestJS backend takes over.

## How it fits the existing app

| Concern | How it works here | Code |
|---|---|---|
| Games section | `/game` hub lists every game in the registry; each game owns `/game/<id>` | `src/lib/games/registry.ts`, `src/app/game` |
| Player identity | A verified GP number. Pass holders sign in with their pass (already OTP-verified); everyone else uses the same OTP check without booking a night. The browser keeps a signed token (HMAC, 30 days). No passwords, no second account system. | `src/lib/player-auth.ts`, `src/app/api/player/*`, `src/lib/player-client.ts` |
| Admin access | The existing admin session (`requireAdmin`) protects every music and game admin route | `src/lib/admin-auth.ts` |
| Storage | File-backed JSON collections in `data/` (atomic writes); audio files in `data/music/*` with random names | `src/lib/jsondb.ts`, `src/lib/music/files.ts` |
| Background work | In-process queue, one job at a time, status recorded on the song/clip | `src/lib/jobs.ts` |
| Audio processing | FFmpeg/ffprobe via `execFile` with argument arrays (no shell) | `src/lib/music/ffmpeg.ts` |
| Game rules | Pure functions, unit-tested | `src/lib/games/guess/logic.ts`, `tests/guess-logic.test.mjs` |
| Sessions, scoring, boards | Server engine | `src/lib/games/guess/engine.ts` |

Adding Beat Tap or another game: add it to `registry.ts` and `LIBRARY_GAMES` (`src/lib/music/types.ts`), call
`playableSongs('<game-id>', seconds, nights)` for songs, reuse `requirePlayer`, and follow the Guess the Song engine.

## Music library flow

1. **Upload** (Admin → Music library). Checks: extension, size (`MUSIC_MAX_UPLOAD_MB`, default 40), the file's real signature
   (MP3/WAV/OGG/FLAC/M4A/AAC), FFmpeg present. The original is stored under a random name.
2. **Processing** (background): ffprobe reads duration, codec, bit rate, sample rate, channels; FFmpeg draws a 300-point waveform;
   a first clip is suggested about a third of the way in. Failures show the reason and a *Try again* button.
3. **Clips**: the admin listens, clicks the waveform (or uses the playhead) to pick a start, sets a length, previews, re-cuts and
   **approves**. A song can have up to 10 clips; games pick one at random so repeat games differ.
4. **Renditions**: every clip is cut at each length the game uses (default 2 s, 5 s, 8 s for Hard/Medium/Easy) plus its own length.
   Changing a difficulty's clip length in game settings tops up approved clips in the background.
5. **Clip encoding**: MP3 96 kb/s stereo 44.1 kHz, EBU R128 loudness normalisation (`loudnorm I=-16`), 50 ms fade-in and
   150 ms fade-out, all metadata/chapters removed, no ID3 or Xing header, random file name.
6. **Rights**: a song can't be enabled (or played) until the admin confirms usage rights; the time is recorded with an optional note.

A song is playable in Guess the Song when: enabled, rights confirmed, processed, allowed for the game, has an approved clip
with a rendition at the difficulty's length, and (if the game or the player picked a night) is assigned to that night.

## Gameplay and anti-cheating

- **Questions** are generated per game: N different songs (no repeats, distinct titles) plus 2 reserves for audio failures.
  Wrong answers come from the whole enabled library, never sharing a title with another option. Preferences: Easy → popular
  songs, other artists; Medium → same genre; Hard → same artist, then same genre.
- **Nothing to inspect**: the browser gets random question and option ids and titles only. The answer stays on the server until
  the player has answered. Clip URLs contain only random session/question ids, work only for the open question (and the next
  one, for preloading), and the files carry no metadata. Full songs are only reachable by admins.
- **Server clock**: the timer starts when the clip starts playing (`/start`), but never later than 8 s after the question was
  issued (2 s if it was preloaded), so a player can't hold a question back to look it up. The server accepts the player's own
  measured time only within 1.5 s of what it saw itself, so latency doesn't punish honest players and tampering gains ≤ 1.5 s.
  Answers after the deadline (+1.5 s) count as unanswered.
- **Score** is computed on the server: `base + floor(remainingSeconds × bonusPerSecond)` (defaults 100 and 10 → max 200 per
  question, 1,000 per 5-question game). Client scores are never accepted.
- **Idempotent answers**: re-sending an answer returns the stored result; questions must be answered in order; one game at a
  time per player (starting a new one closes the old one as abandoned).
- **Audio failures**: if a clip doesn't start within 7 s or errors, the browser calls `/void`; the question is dropped without
  penalty and a reserve song replaces it (max 2 per game). The server only accepts a void before the clip has started and
  within the 8 s load window, and closes a question whose time ran out as a timeout first, so `/void` can't skip a song the player heard.
- **Limits**: daily attempt limit per GP number (default 5), rate limits on sign-in, game start, play and audio endpoints,
  admin flag for right answers under 0.4 s, admin invalidation that removes a game from every board.
- **What can't be prevented**: a phone with a song-recognition app held to the speaker. Short clips (2–5 s), the time limit and
  "best game counts" keep that from dominating without adding friction.

## Leaderboards

- Boards: **overall** (since the last reset: never / weekly from Saturday / monthly), **daily** (Dhaka date), **by concert**
  (games played with a night's songs). Every board is per difficulty, so Easy and Hard scores never compete.
- One row per player: their **best** game (scores never add up). Ties: higher accuracy, then faster average answer, then earlier.
- Only completed, valid games count, with at least *Leaderboard needs at least N answered* questions (setting).
- Public boards show first name and masked number (`+88 017•••••123`), cached 15 s. Admin boards and CSVs have full details.

## Data model (for the move to Postgres)

Today these live in `data/*.json`. Suggested tables, reusing the existing user (GP number / pass) and concert-night records:

| Table | Columns (key ones) | Indexes |
|---|---|---|
| `music_songs` | id, title, artist, genre, album, enabled, popular, rights_confirmed, rights_confirmed_at, rights_note, status, error, original_key, original_name, original_size, artwork_key, duration_sec, codec, bit_rate, sample_rate, channels, peaks (jsonb), created_at, updated_at | (enabled, status), lower(title), artist, genre |
| `music_song_nights` | song_id → music_songs, night_id → concert nights | PK (song_id, night_id) |
| `music_song_games` | song_id, game_id | PK (song_id, game_id) |
| `music_clips` | id, song_id, start_sec, length_sec, status (processing/ready/approved/failed), error, approved_at, created_at, updated_at | (song_id, status) |
| `music_clip_renditions` | clip_id, seconds, storage_key | PK (clip_id, seconds) |
| `game_configs` | game_id (PK), settings (jsonb: enabled, title, description, questions, difficulties, scoring, limits, dates, nights, pass rule, leaderboard rules), thumbnail_key, updated_at | |
| `players` | gp (PK, same number as passes), name, verified_via, created_at, last_seen_at | |
| `game_sessions` | id, game_id, gp → players, difficulty, night_id NULL, play_date, status, invalid_reason, invalid_at, question_count, rules (jsonb snapshot), voids, score, correct, incorrect, unanswered, accuracy, avg_response_ms, created_at, updated_at, finished_at | (game_id, gp, play_date), (game_id, difficulty, status, finished_at), (game_id, play_date) |
| `game_session_questions` | id, session_id, position, song_id, clip_rendition_key, status, issued_at, fetched_at, started_at, answered_at, chosen_option_id, correct, points, elapsed_ms, void_reason | (session_id, position) |
| `game_question_options` | id, question_id, song_id, title, is_answer | (question_id) |

Leaderboards become a query over `game_sessions` (`DISTINCT ON (gp) … ORDER BY score DESC, accuracy DESC, avg_response_ms`)
or a materialised view refreshed every few seconds.

## Configuration

| Variable | Purpose |
|---|---|
| `PLAYER_TOKEN_SECRET` | Signs player tokens. **Required in production**; long random value. |
| `FFMPEG_PATH`, `FFPROBE_PATH` | Paths to the binaries if they aren't on `PATH`. |
| `MUSIC_MAX_UPLOAD_MB` | Upload size limit (default 40). |
| `DATA_DIR` | Where `data/` lives (default `./data`). Must be writable and persistent. |

Game settings (title, description, thumbnail, questions, difficulties, clip/answer times, scoring, daily limit, dates, concert
nights, pass requirement, leaderboard on/off, reset schedule, eligibility) are edited in Admin → Games and apply to new games.

## Deployment

1. Install FFmpeg on the server (README → FFmpeg) and set `PLAYER_TOKEN_SECRET`.
2. Give the app a **persistent, writable** `DATA_DIR` (a mounted volume). Serverless hosts without a disk (e.g. Vercel) need the
   Postgres + object storage move first.
3. Run **one** app instance while the job queue, rate limits and JSON store are in-process.
4. Put the site behind HTTPS; audio and admin routes rely on it for cookies and the Web Share API.
5. `npm ci && npm run build && npm start`.

## Before launch

- Move `data/` to Postgres (tables above) and audio to object storage (S3/R2) with a CDN in front of clip URLs.
- Move the job queue to BullMQ/Redis (or the NestJS queue) and the rate limiter to Redis or the API gateway.
- Upload only recordings with written permission; keep the rights note filled in.
- Decide prizes and publish rules (eligibility, ties, reset schedule) before promoting the leaderboard.
- Review flagged and top games in Admin → Games → Player participation before announcing winners.
