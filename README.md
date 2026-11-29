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
| `/admin` | Organisers only (password = `ADMIN_PASSWORD`): open/close each day, change each day's ticket limit, list/search/export verified registrations |

## Where to change things

- **Event details, days, merch, songs:** `src/lib/event.ts` — replace every `[PLACEHOLDER]`.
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

Admin settings live in the same in-memory store, so they reset on restart like the passes do.
Admin endpoints (all need the admin session cookie): `POST /api/admin/login {password}`, `POST /api/admin/logout`,
`GET /api/admin/overview`, `POST /api/admin/days {id, mode?, capacity?}` (`capacity: null` resets), `GET /api/admin/passes.csv?day=`.

## API (the contract your NestJS backend should copy)

The app ships with mock routes in `src/app/api` and an in-memory store (`src/lib/store.ts`),
which resets when the server restarts. To move to NestJS, build the same three endpoints there,
then set `NEXT_PUBLIC_API_BASE=http://your-nest-server` and delete `src/app/api`.

- `GET /api/days` → `{ days: [{ id, label, concertDate, opensAt, closesAt, capacity, status, taken, left }] }`
- `POST /api/otp/send` `{ day, name, phone, gp }` → `{ ok, expiresInSec, resendInSec }`
  - checks: name, BD mobile, GP prefix 017/013, day is open, no existing pass, 45 s resend cooldown
- `POST /api/otp/verify` `{ gp, code }` → `{ ok, pass: { id, day, name, phone, gp, createdAt } }`
  - checks: code exists, not expired (5 min), max 5 tries, day still open; one pass per GP number per day

Errors always come back as `{ ok: false, error: "message for the user" }`.

## Before launch

- Real database (Postgres for passes, Redis for OTPs) with a unique index on `(gp, day)`.
- Rate-limit OTP sends per IP and per number; add a CAPTCHA if bots show up.
- Real QR (sign the pass id so it can't be forged) and a gate scanner app that marks check-ins.
- Confirm with GP how to check a number is really on their network (prefix check alone isn't proof, because of number porting).
