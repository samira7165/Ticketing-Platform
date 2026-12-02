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

## Pages

| Route | What it does |
|---|---|
| `/` | Landing: hero, line-up, day-by-day registration status (live), how it works, FAQ |
| `/register` | Pick night → name, contact no., GP no. → OTP → QR pass (`?day=1` preselects a night) |
| `/merch` | Digital merch with filters; claim unlocks after you have a pass, some unlock at the gate |
| `/lyrics` | Set list + sing-along reader, Bangla / Romanised toggle, ↑ ↓ keys |
| `/game` | *Finish the Line*: daily 5-round lyrics game for pass holders, leaderboard, points unlock merch |
| `/admin` | Organisers only (password = `ADMIN_PASSWORD`): open/close each day, change each day's ticket limit, list/search/export verified registrations |

## Where to change things

- **Event details, line-up, songs and lyrics:** in the admin dashboard, **Content** tab (no code change needed).
  `src/lib/event.ts` only holds the starting defaults.
- **Registration days and merch:** `src/lib/event.ts`.
- **Registration windows:** each day in `DAYS` has `opensAt`, `closesAt` and `capacity`. A day is
  *upcoming* before `opensAt`, *open* between, and *closed* after `closesAt` or when passes run out.
- **SMS gateway:** `src/lib/sms.ts` — plug in the provider's API.
- **Real merch files:** put them in `public/merch/` and set `file` on the item.
- **Lyrics:** only add real lyrics once the bands/labels have given permission.

## Admin dashboard

Set `ADMIN_PASSWORD` in `.env.local` and open `/admin`. Per day you can:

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

Admin settings live in the same in-memory store, so they reset on restart like the passes do.
Admin endpoints (all need the admin session cookie): `POST /api/admin/login {password}`, `POST /api/admin/logout`,
`GET /api/admin/overview`, `POST /api/admin/days {id, mode?, capacity?}` (`capacity: null` resets), `GET /api/admin/passes.csv?day=`,
`GET /api/admin/content` → `{ content: { event, nights, songs, updatedAt }, gameRounds }`,
`POST /api/admin/content { event?, nights?, songs? }` (replaces the sections sent; `{ reset: true }` restores defaults).
Shapes: `event { name, venue, gatesOpen, hotline }`, `nights [{ id, date, headliner, bands: string[] }]`,
`songs [{ id, title, band, night, bn: string[], ro: string[] }]` (`bn`/`ro` may also be sent as one block of text).

## API (the contract your NestJS backend should copy)

The app ships with mock routes in `src/app/api` and an in-memory store (`src/lib/store.ts`),
which resets when the server restarts. To move to NestJS, build the same endpoints there,
then set `NEXT_PUBLIC_API_BASE=http://your-nest-server` and delete `src/app/api`.

- `GET /api/days` → `{ days: [{ id, label, concertDate, opensAt, closesAt, capacity, status, taken, left }] }`
- `POST /api/otp/send` `{ day, name, phone, gp }` → `{ ok, expiresInSec, resendInSec }`
  - checks: name, BD mobile, GP prefix 017/013, day is open, no existing pass, 45 s resend cooldown
- `POST /api/otp/verify` `{ gp, code }` → `{ ok, pass: { id, day, name, phone, gp, createdAt } }`
  - checks: code exists, not expired (5 min), max 5 tries, day still open; one pass per GP number per day

### Game: Finish the Line

Each day (Asia/Dhaka date) everyone gets the same 5 rounds, built from `SONGS` in `event.ts` with a seed of
`GAME_SEED_SECRET` + the date. A round is one lyric line with its last 2–4 words hidden and 4 endings to pick from.
Score is worked out on the server: correct = 100 + `msLeft / 100` (remaining seconds × 10, max 200), wrong or timeout = 0.
Each GP number can answer each round of a day once. The streak (correct answers in a row) carries across days.

- `GET /api/game/daily?date=YYYY-MM-DD` (date optional, default today; future dates rejected)
  → `{ ok, date, roundMs, rounds: [{ round, title, band, night, prompt: {bn, ro}, hidden: {bn, ro}, options: [{bn, ro}] × 4 }] }`
  - never includes the answer index
- `POST /api/game/answer` `{ passId, gp, date, round, choice, msLeft }`
  → `{ ok, correct, correctAnswer: { choice, bn, ro }, points, dayPoints, totalPoints, streak, answered, rounds, done }`
  - `choice` is 0–3, or `null` when the timer ran out; `msLeft` is clamped to 0–10000
  - checks: pass exists for that `passId` + `gp` (403), `date` is today (or yesterday for 10 min after the last answer, so a game that crosses midnight can finish) (410), round exists, **round not already answered (409)**
- `GET /api/game/leaderboard?date=YYYY-MM-DD` (default today)
  → `{ ok, date, players, rows: [{ rank, gp: "+88 017•••••123", points, correct, answered }] }` (top 20; ties → more correct, then earlier)

Store: `gamePlays` keyed `${date}:${gp}` (answers per round, points) and `gamePlayers` keyed `gp` (`totalPoints`, `streak`, `lastDaily`).
Merch items with `unlockPoints` can be claimed once the player's total reaches that number.

Errors always come back as `{ ok: false, error: "message for the user" }`.

## Before launch

- Real database (Postgres for passes, Redis for OTPs) with a unique index on `(gp, day)`.
- Rate-limit OTP sends per IP and per number; add a CAPTCHA if bots show up.
- Real QR (sign the pass id so it can't be forged) and a gate scanner app that marks check-ins.
- Content: `data/content.json` needs a writable disk. On serverless hosting (e.g. Vercel), move content to the
  NestJS backend/database first. Consider an approval step before lyrics go live.
- Game: set a long random `GAME_SEED_SECRET`; issue a signed round-start token from the server so the speed bonus
  isn't based on the client's `msLeft`; check merch point unlocks on the server, not just on the device; add real (licensed) lyrics.
- Confirm with GP how to check a number is really on their network (prefix check alone isn't proof, because of number porting).
