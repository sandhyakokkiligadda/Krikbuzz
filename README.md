# Krikbuzz Live

**Every Ball. Every Moment. Every Insight.**

Krikbuzz Live is a real-time, AI-powered cricket match centre combining a live sports analytics dashboard, autonomous ball-by-ball cricket simulator, WebSocket broadcasting with missed-ball recovery, transparent win-probability modeling, interactive predictions & leaderboard, moderated fan community chat, and a grounded **Ask the Match** AI assistant.

## Features

- **Home Dashboard (`Overview`)**: Featured India vs Australia live scoreboard over stadium floodlight photography, 6 key match metrics, recent 6 delivery indicators, AI match insight card, win-probability area chart, and latest commentary preview.
- **Live Match Centre (`Live Matches`)**: Switch between fixtures, inspect full Batting & Bowling scorecards, Fall of Wickets, Extras breakdown, Toss/Venue summary, and real-time filtered commentary (`All`, `Boundaries`, `Wickets`, `Extras`).
- **AI Match Predictions (`Predictions`)**: Transparent DLS-inspired win probability calculation with animated probability bars, Win Probability History chart, Scoring Progression (Worm) chart, Run-Rate comparison chart, Gemini AI natural-language explanations, and an interactive prediction slip.
- **Leaderboard (`Leaderboard`)**: Overall and Weekly standings, Top 3 podium highlights, personal rank banner, accuracy percentages, and automatic point settlement when live predictions resolve.
- **Fan Community (`Fan Community`)**: Real-time WebSocket chat room backed by persistent storage with Gemini moderation and rule-based fallback protection.
- **Ask the Match (`Ask the Match`)**: Conversational cricket analyst powered by Google Gemini (`@google/genai` Interactions API), grounded strictly in the server's live database match snapshot.
- **Authentication, Profile & Settings**: Registration, login, logout, `scrypt` password hashing, HMAC-SHA256 JWT sessions (`HttpOnly; Secure; SameSite=None; Partitioned` cookies + Bearer token support), profile editing, password updates, compact scorecard toggle, and live wicket/settlement alert preferences.

## Technology Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Axios, Recharts, Lucide React, Native WebSocket client.
- **Backend**: Node.js, Express, TypeScript (`tsx`), `ws` WebSocket server, Zod validation.
- **Persistence**: Atomic file-backed persistent server store (`./data/krikbuzz.db.json`) with unique `(matchId, seq)` idempotency constraints and automatic flush. *(Designed for drop-in PostgreSQL migration if hosted SQL is later enabled.)*
- **AI**: Google Gemini API via `@google/genai` Interactions API (`gemini-helium`), strictly server-side.

## Environment Configuration

Copy `.env.example` to `.env` and fill in values as needed:

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
PORT="3000"
JWT_SECRET=""
SIMULATOR_INTERVAL_MS="3000"
DATA_DIR="./data"
```

## Running Locally

```bash
npm install
npm run dev
```

The Express API server, Vite middleware, autonomous cricket simulator (`match_id = "demo"`), and WebSocket server all run together on `http://localhost:3000`.

### Production Build

```bash
npm run build
npm run start
```

## Demo Credentials

- **Email**: `aarav@krikbuzz.live`
- **Password**: `Krikbuzz!2026`

## REST API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status, online WS viewers, AI availability |
| `POST` | `/api/auth/register` | Create user account (scrypt password hash + JWT) |
| `POST` | `/api/auth/login` | Sign in with email/username and password |
| `POST` | `/api/auth/logout` | Clear authentication cookie |
| `GET` | `/api/auth/me` | Fetch authenticated user profile |
| `PATCH` | `/api/auth/profile` | Update display name, favorite team, or password |
| `GET` | `/api/matches` | List/search matches (`?q=&status=`) |
| `GET` | `/api/matches/:matchId` | Full match snapshot with analytics |
| `GET` | `/api/matches/:matchId/scoreboard` | Lightweight scoreboard & recent balls |
| `GET` | `/api/matches/:matchId/balls` | Ball history & missed-ball recovery (`?after_seq=&limit=&category=`) |
| `POST` | `/api/matches/:matchId/insight` | Refresh Gemini AI match summary |
| `GET` | `/api/matches/:matchId/analytics` | Win probability, momentum, progression |
| `POST` | `/api/matches/:matchId/analytics/explain` | Generate Gemini explanation for live win odds |
| `GET` | `/api/predictions` | Retrieve prediction entries (`?matchId=&mine=true`) |
| `POST` | `/api/predictions` | Submit authenticated live prediction |
| `GET` | `/api/leaderboard` | Rankings (`?period=overall|weekly`) |
| `GET` | `/api/chat/:roomId` | Load chat history |
| `POST` | `/api/chat/:roomId` | Moderate via Gemini and broadcast new chat message |
| `POST` | `/api/matches/:matchId/ask` | Grounded Ask the Match AI Q&A |

## WebSocket Protocol (`/ws`)

Connect with `ws(s)://<host>/ws?matchId=demo&chatRoom=demo&lastSeq=<n>`.

- `connected`: Returns full snapshot, `missedBalls` newer than `lastSeq`, and `onlineCount`.
- `ball:new`: Pushed every time the simulator commits a new delivery.
- `match:reset`: Broadcast on innings break transition or match cycle restart.
- `commentary:updated`: Live Gemini commentary enhancement for wickets and sixes.
- `chat:message`: Real-time moderated fan chat broadcast.
- `prediction:resolved`: Delivered directly to the owning user when a prediction settles.

## Simulator Behaviour

The autonomous background simulator starts automatically with the server and targets `match_id = "demo"` (India vs Australia T20I). It generates a valid delivery every 3 seconds with strict cricket rules:

- Dot balls, singles, doubles, triples, fours, sixes
- Bowled, caught, LBW, run-out, and stumped dismissals (honoring free-hit protection)
- Wides & no-balls (do not increment legal ball count, award extra runs, trigger free hit on no-ball)
- Byes & leg-byes (legal delivery, credited to extras only)
- Over changes, maiden tracking, strike rotation, non-consecutive bowler rotation
- Automatic innings transitions, target calculation, match results, and looping restart cycle
