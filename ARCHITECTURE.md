# Krikbuzz Live — Architecture Documentation

## System Overview

```text
+-------------------------------------------------------------------+
|                   React 19 + Vite + Tailwind UI                   |
|  Overview | Live Match | Predictions | Leaderboard | Chat | Ask   |
|             Axios Client  <-->  Native WebSocket Client           |
+----------------------------+-------------------+------------------+
                             | HTTP / JSON       | WS (/ws)
                             v                   v
+-------------------------------------------------------------------+
|                 Express HTTP + ws Server (server.ts)              |
|  Auth (scrypt + HMAC JWT) | Rate Limiter | Zod Input Validation   |
|  REST API (/api/*)        | WS Hub (Rooms, Presence, Recovery)    |
+-------+-------------------------+-------------------------+-------+
        |                         |                         |
        v                         v                         v
+---------------+      +---------------------+     +----------------+
| Simulator     |      | Persistent Store    |     | Gemini AI      |
| (3s loop)     | ---> | (./data/krikbuzz.   | <-- | (@google/genai |
| demo match    |      |  db.json, atomic    |     |  Interactions  |
| cricket rules |      |  rename, seq index) |     |  API, server)  |
+---------------+      +---------------------+     +----------------+
```

## Module Breakdown

- **`shared/types.ts`**: Shared TypeScript contracts covering teams, players, innings, balls, prediction analytics, leaderboard entries, chat messages, and WebSocket events.
- **`server/store.ts`**: Persistent relational-shaped store with atomic write-and-rename persistence (`krikbuzz.db.json`), unique `(matchId, seq)` ball idempotency guard, `scrypt` per-user salted password hashing, HMAC-SHA256 JWT token signing/verification, and seeded matches (`demo`, `eng-rsa-odi`, `nz-pak-t20`).
- **`server/predictions.ts`**: Transparent deterministic DLS-inspired win-probability calculator combining wickets-in-hand resource curve, par score comparison, required run rate pressure, and last-18-ball momentum.
- **`server/simulator.ts`**: Server-authoritative background cricket engine emitting one valid delivery every 3 seconds for match `demo`, independently of connected browsers.
- **`server/ws.ts`**: Native WebSocket hub attached to the same HTTP server on port 3000. Tracks active viewer presence, room subscriptions, heartbeat pings, and missed-ball recovery via `lastSeq`.
- **`server/gemini.ts`**: Server-only Google Gemini integration (`gemini-helium`) using `ai.interactions.create` with `store: false`, timeouts, structured JSON moderation schema, and safe rule-based fallbacks for non-blocking background features.
- **`server.ts`**: Express server uniting REST routes, CSRF/auth verification, rate limiting, Vite dev middleware, static production serving (`dist/`), WebSocket server, and simulator startup.

## Reconnection & Missed-Ball Recovery

1. Client connects to `/ws?matchId=demo&lastSeq=<lastSeen>`.
2. Server responds with `connected` containing the current match snapshot and any `missedBalls` where `seq > lastSeq`.
3. Client deduplicates all incoming ball events using a `Set<string>` of ball IDs.
4. On unexpected sequence gaps during live streaming, the client calls `GET /api/matches/:matchId/balls?after_seq=<lastSeq>` to backfill cleanly.
5. On disconnect, the client reconnects automatically with capped exponential backoff.

## Security & Reliability Design

- Gemini API key is accessed strictly server-side (`process.env.GEMINI_API_KEY`) and never bundled into client assets.
- Passwords hashed with Node `crypto.scryptSync` + per-user random 16-byte salt and verified via `crypto.timingSafeEqual`.
- Auth tokens are issued as `HttpOnly; Secure; SameSite=None; Partitioned` cookies (with `X-Requested-With` / `Origin` CSRF validation on state-changing routes) plus optional in-memory `Authorization: Bearer` headers.
- All user inputs are validated with Zod schemas and rendered safely as React text (no raw HTML injection).
- Chat messages are bounded to 400 characters and moderated through Gemini JSON output with a rule-based fallback.
