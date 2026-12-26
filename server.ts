import 'dotenv/config';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  askTheMatch,
  generateMatchInsight,
  generatePredictionExplanation,
  moderateChatMessage,
} from './server/gemini.ts';
import { simulator } from './server/simulator.ts';
import { db, signJwt, verifyJwt, verifyPassword } from './server/store.ts';
import { wsHub } from './server/ws.ts';

const PORT = Number(process.env.PORT || '3000');
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));
app.use(cookieParser());

// Basic security headers (avoid X-Frame-Options since AI Studio renders in an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// In-memory rate limiter for auth and AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${req.ip || 'anon'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    next();
  };
}

interface AuthRequest extends Request {
  authUser?: { sub: string; username: string; email: string };
  usedCookieAuth?: boolean;
}

function attachAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifyJwt(token);
    if (verified) {
      req.authUser = verified;
      req.usedCookieAuth = false;
      return next();
    }
  }
  const cookieToken = req.cookies?.kb_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    const verified = verifyJwt(cookieToken);
    if (verified) {
      req.authUser = verified;
      req.usedCookieAuth = true;
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }
  // CSRF defense on cookie-authenticated mutations
  if (req.usedCookieAuth && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const requestedWith = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    const originMatches =
      origin && host
        ? (() => {
            try {
              return new URL(origin).host === host;
            } catch {
              return false;
            }
          })()
        : false;
    if (!requestedWith && !originMatches) {
      return res.status(403).json({ error: 'Request origin could not be verified.' });
    }
  }
  next();
}

app.use(attachAuth);

function setAuthCookie(res: Response, token: string): void {
  res.cookie('kb_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res: Response): void {
  res.clearCookie('kb_token', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Krikbuzz Live',
    onlineClients: wsHub.getOnlineCount(),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

// ========================
// AUTH ENDPOINTS
// ========================
const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(24, 'Username must be 24 characters or fewer')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores'),
  email: z.string().trim().email('Please enter a valid email address'),
  displayName: z.string().trim().min(2, 'Display name is required').max(40),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  favoriteTeam: z.string().trim().max(32).optional().default('India'),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'),
});

app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
  }
  const { username, email, displayName, password, favoriteTeam } = parsed.data;
  if (db.getUserByEmailOrUsername(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  if (db.getUserByEmailOrUsername(username)) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }
  const user = db.createUser({ username, email, displayName, password, favoriteTeam });
  const token = signJwt({ sub: user.id, username: user.username, email: user.email });
  setAuthCookie(res, token);
  res.status(201).json({ token, user: db.toPublicUser(user) });
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }
  const user = db.getUserByEmailOrUsername(parsed.data.identifier);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt)) {
    return res.status(401).json({ error: 'Invalid email/username or password.' });
  }
  const token = signJwt({ sub: user.id, username: user.username, email: user.email });
  setAuthCookie(res, token);
  res.json({ token, user: db.toPublicUser(user) });
});

app.post('/api/auth/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req: AuthRequest, res) => {
  if (!req.authUser) {
    return res.json({ user: null });
  }
  const user = db.getUserById(req.authUser.sub);
  if (!user) {
    return res.json({ user: null });
  }
  res.json({ user: db.toPublicUser(user) });
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(40).optional(),
  favoriteTeam: z.string().trim().min(2).max(32).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

app.patch('/api/auth/profile', requireAuth, (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
  }
  const existing = db.getUserById(req.authUser!.sub);
  if (!existing) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  if (parsed.data.newPassword) {
    if (
      !parsed.data.currentPassword ||
      !verifyPassword(parsed.data.currentPassword, existing.passwordHash, existing.passwordSalt)
    ) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
  }
  const updated = db.updateUserProfile(existing.id, {
    displayName: parsed.data.displayName,
    favoriteTeam: parsed.data.favoriteTeam,
    newPassword: parsed.data.newPassword,
  });
  res.json({ user: updated ? db.toPublicUser(updated) : null });
});

// ========================
// MATCHES & BALL HISTORY
// ========================
app.get('/api/matches', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim().toLowerCase();
  let matches = db.getMatches();
  if (q) {
    matches = matches.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.tournament.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q) ||
        m.teamA.name.toLowerCase().includes(q) ||
        m.teamB.name.toLowerCase().includes(q),
    );
  }
  if (status && status !== 'all') {
    matches = matches.filter((m) => m.status === status);
  }
  res.json({ matches, onlineClients: wsHub.getOnlineCount() });
});

app.get('/api/matches/:matchId', (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  res.json({ match, onlineClients: wsHub.getOnlineCount() });
});

app.get('/api/matches/:matchId/scoreboard', (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  res.json({
    matchId: match.id,
    status: match.status,
    resultText: match.resultText,
    currentInningsNumber: match.currentInningsNumber,
    innings: match.innings,
    recentBalls: match.recentBalls,
    lastSeq: match.lastSeq,
    updatedAt: match.updatedAt,
  });
});

app.get('/api/matches/:matchId/balls', (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  const afterSeq = Math.max(0, Number(req.query.after_seq || '0') || 0);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || '80') || 80));
  const category = String(req.query.category || 'all').toLowerCase();

  let balls = db.getBalls(match.id, afterSeq, limit);
  if (category !== 'all') {
    if (category === 'boundaries') balls = balls.filter((b) => b.category === 'boundary');
    else if (category === 'wickets') balls = balls.filter((b) => b.isWicket);
    else if (category === 'extras') balls = balls.filter((b) => b.category === 'extra');
  }
  res.json({
    matchId: match.id,
    afterSeq,
    lastSeq: match.lastSeq,
    balls,
  });
});

app.post('/api/matches/:matchId/insight', rateLimit(12, 60_000), async (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  const recentBalls = db.getBalls(match.id, 0, 12);
  const insight = await generateMatchInsight(match, recentBalls);
  match.aiInsight = {
    summary: insight.summary,
    source: insight.source,
    updatedAt: new Date().toISOString(),
  };
  db.updateMatch(match);
  res.json({ aiInsight: match.aiInsight });
});

// ========================
// ANALYTICS & PREDICTIONS
// ========================
app.get('/api/matches/:matchId/analytics', (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  res.json({ analytics: match.analytics });
});

app.post('/api/matches/:matchId/analytics/explain', rateLimit(10, 60_000), async (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  const recentBalls = db.getBalls(match.id, 0, 12);
  const result = await generatePredictionExplanation(match, match.analytics, recentBalls);
  match.analytics.explanation = result.explanation;
  match.analytics.explanationSource = result.source;
  match.analytics.updatedAt = new Date().toISOString();
  db.updateMatch(match);
  res.json({ analytics: match.analytics });
});

const createPredictionSchema = z.object({
  matchId: z.string().min(1),
  market: z.enum(['match_winner', 'next_over_runs', 'wicket_next_12']),
  selection: z.string().min(1).max(32),
  pointsWager: z.number().int().min(10).max(500).default(100),
});

app.get('/api/predictions', (req: AuthRequest, res) => {
  const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : undefined;
  const mineOnly = req.query.mine === 'true';
  if (mineOnly && !req.authUser) {
    return res.status(401).json({ error: 'Sign in to view your predictions.' });
  }
  const predictions = db.getPredictions({
    userId: mineOnly ? req.authUser?.sub : undefined,
    matchId,
  });
  res.json({ predictions });
});

app.post('/api/predictions', requireAuth, rateLimit(20, 60_000), (req: AuthRequest, res) => {
  const parsed = createPredictionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid prediction.' });
  }
  const match = db.getMatch(parsed.data.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  if (match.status === 'completed') {
    return res.status(400).json({ error: 'Predictions are closed for completed matches.' });
  }

  const user = db.getUserById(req.authUser!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const inn =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];

  let label = '';
  let targetOver: number | null = null;
  let targetSeq: number | null = null;
  let baselineWickets: number | null = null;

  if (parsed.data.market === 'match_winner') {
    if (parsed.data.selection === match.teamA.id) label = `${match.teamA.name} to win`;
    else if (parsed.data.selection === match.teamB.id) label = `${match.teamB.name} to win`;
    else return res.status(400).json({ error: 'Invalid team selection.' });
  } else if (parsed.data.market === 'next_over_runs') {
    const nextOver = Math.floor(inn.legalBalls / 6) + 1;
    if (nextOver > match.totalOvers) {
      return res.status(400).json({ error: 'No more overs remaining in this innings.' });
    }
    if (!['0-6', '7-11', '12+'].includes(parsed.data.selection)) {
      return res.status(400).json({ error: 'Invalid runs range selection.' });
    }
    targetOver = nextOver;
    label = `Over ${nextOver}: ${parsed.data.selection} runs`;
  } else if (parsed.data.market === 'wicket_next_12') {
    if (!['yes', 'no'].includes(parsed.data.selection)) {
      return res.status(400).json({ error: 'Invalid wicket selection.' });
    }
    targetSeq = match.lastSeq + 12;
    baselineWickets = inn.wickets;
    label =
      parsed.data.selection === 'yes'
        ? 'Wicket in next 12 balls: Yes'
        : 'Wicket in next 12 balls: No';
  }

  const entry = db.createPrediction({
    id: `pred-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    username: user.username,
    matchId: match.id,
    market: parsed.data.market,
    selection: parsed.data.selection,
    label,
    pointsWager: parsed.data.pointsWager,
    targetOver,
    targetSeq,
    baselineWickets,
    status: 'pending',
    pointsAwarded: 0,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
  });

  res.status(201).json({ prediction: entry, user: db.toPublicUser(user) });
});

// ========================
// LEADERBOARD
// ========================
app.get('/api/leaderboard', (req: AuthRequest, res) => {
  const period = req.query.period === 'weekly' ? 'weekly' : 'overall';
  const entries = db.getLeaderboard(period, req.authUser?.sub);
  const myRank = entries.find((e) => e.isCurrentUser) ?? null;
  res.json({ period, entries, myRank });
});

// ========================
// FAN COMMUNITY CHAT
// ========================
const chatSchema = z.object({
  roomId: z.string().trim().min(1).max(32).default('demo'),
  message: z.string().trim().min(2, 'Write a message before sending.').max(400, 'Max 400 characters.'),
});

app.get('/api/chat/:roomId', (req, res) => {
  const roomId = req.params.roomId || 'demo';
  const messages = db.getChatMessages(roomId, 80);
  res.json({ roomId, messages, onlineClients: wsHub.getOnlineCount() });
});

app.post('/api/chat/:roomId', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res) => {
  const roomId = req.params.roomId || 'demo';
  const parsed = chatSchema.safeParse({ roomId, message: req.body?.message });
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
  }
  const user = db.getUserById(req.authUser!.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const moderation = await moderateChatMessage(parsed.data.message, user.username);
  if (!moderation.allowed) {
    return res.status(400).json({
      error: moderation.reason || 'Message could not be posted under community guidelines.',
      moderatedBy: moderation.moderatedBy,
    });
  }

  const chatMessage = db.addChatMessage({
    id: `chat-${crypto.randomUUID().slice(0, 8)}`,
    roomId,
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    message: parsed.data.message,
    moderatedBy: moderation.moderatedBy,
    flagged: false,
    createdAt: new Date().toISOString(),
  });

  wsHub.broadcastChatMessage(roomId, chatMessage);
  res.status(201).json({ message: chatMessage });
});

// ========================
// ASK THE MATCH (AI)
// ========================
const askSchema = z.object({
  question: z.string().trim().min(2, 'Please type a question about the match.').max(350),
  history: z
    .array(
      z.object({
        id: z.string(),
        role: z.enum(['user', 'assistant']),
        content: z.string(),
        timestamp: z.string(),
      }),
    )
    .max(12)
    .optional()
    .default([]),
});

app.post('/api/matches/:matchId/ask', rateLimit(15, 60_000), async (req, res) => {
  const match = db.getMatch(req.params.matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });

  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question.' });
  }

  try {
    const recentBalls = db.getBalls(match.id, 0, 14);
    const answer = await askTheMatch(
      match,
      recentBalls,
      parsed.data.question,
      parsed.data.history,
      db.getMatches(),
    );
    res.json({
      answer,
      matchId: match.id,
      snapshotAt: match.updatedAt,
      score: `${match.currentInningsNumber === 2 && match.innings[1] ? `${match.innings[1].runs}/${match.innings[1].wickets}` : `${match.innings[0].runs}/${match.innings[0].wickets}`}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
    const status = msg.includes('not configured')
      ? 503
      : msg.toLowerCase().includes('rate limit')
        ? 429
        : 502;
    res.status(status).json({ error: msg });
  }
});

// ========================
// BOOTSTRAP HTTP + WS + VITE
// ========================
async function start() {
  const server = http.createServer(app);
  wsHub.attach(server);

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Fallback JSON error handler for API routes
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    if (req.path.startsWith('/api')) {
      return res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
    res.status(500).send('Internal Server Error');
  });

  simulator.start();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Krikbuzz Live server running on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Krikbuzz Live server:', err);
  process.exit(1);
});
