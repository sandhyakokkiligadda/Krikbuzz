import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  BallEvent,
  BattingLine,
  BowlingLine,
  ChatMessage,
  InningsState,
  LeaderboardEntry,
  MatchRecord,
  Player,
  PredictionEntry,
  Team,
  UserPublic,
} from '../shared/types.ts';
import { buildMatchInsightSummary, computeMatchAnalytics } from './predictions.ts';

const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_FILE = path.join(DATA_DIR, 'krikbuzz.db.json');

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export interface StoredUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  avatarUrl: string | null;
  favoriteTeam: string;
  points: number;
  weeklyPoints: number;
  totalPredictions: number;
  correctPredictions: number;
  createdAt: string;
}

interface DatabaseSchema {
  version: number;
  users: StoredUser[];
  teams: Team[];
  players: Player[];
  matches: MatchRecord[];
  balls: BallEvent[];
  predictions: PredictionEntry[];
  chatMessages: ChatMessage[];
}

// Helper utilities
export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Math.round((runs / (legalBalls / 6)) * 100) / 100;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  let normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  while (normalized.length % 4 !== 0) normalized += '=';
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signJwt(payload: { sub: string; username: string; email: string }): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + 60 * 60 * 24 * 7, // 7 days
    }),
  );
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifyJwt(token: string): { sub: string; username: string; email: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const data = `${header}.${body}`;
    const expectedSig = base64UrlEncode(crypto.createHmac('sha256', JWT_SECRET).update(data).digest());
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(base64UrlDecode(body)) as {
      sub: string;
      username: string;
      email: string;
      exp: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { sub: parsed.sub, username: parsed.username, email: parsed.email };
  } catch {
    return null;
  }
}

// Seed rosters
const TEAMS: Team[] = [
  { id: 'ind', name: 'India', shortCode: 'IND', primaryColor: '#1E6FD9', secondaryColor: '#00D68F', flagCode: 'IN' },
  { id: 'aus', name: 'Australia', shortCode: 'AUS', primaryColor: '#EAB308', secondaryColor: '#16A34A', flagCode: 'AU' },
  { id: 'eng', name: 'England', shortCode: 'ENG', primaryColor: '#E11D48', secondaryColor: '#1D4ED8', flagCode: 'EN' },
  { id: 'rsa', name: 'South Africa', shortCode: 'RSA', primaryColor: '#15803D', secondaryColor: '#FACC15', flagCode: 'ZA' },
  { id: 'nz', name: 'New Zealand', shortCode: 'NZ', primaryColor: '#CBD5E1', secondaryColor: '#475569', flagCode: 'NZ' },
  { id: 'pak', name: 'Pakistan', shortCode: 'PAK', primaryColor: '#059669', secondaryColor: '#B8F45A', flagCode: 'PK' },
];

const PLAYERS: Player[] = [
  // India
  { id: 'ind-1', teamId: 'ind', name: 'Rohit Sharma', shortName: 'R. Sharma', role: 'batter' },
  { id: 'ind-2', teamId: 'ind', name: 'Yashasvi Jaiswal', shortName: 'Y. Jaiswal', role: 'batter' },
  { id: 'ind-3', teamId: 'ind', name: 'Virat Kohli', shortName: 'V. Kohli', role: 'batter' },
  { id: 'ind-4', teamId: 'ind', name: 'Suryakumar Yadav', shortName: 'S. Yadav', role: 'batter' },
  { id: 'ind-5', teamId: 'ind', name: 'Rishabh Pant', shortName: 'R. Pant', role: 'wicket_keeper' },
  { id: 'ind-6', teamId: 'ind', name: 'Hardik Pandya', shortName: 'H. Pandya', role: 'all_rounder' },
  { id: 'ind-7', teamId: 'ind', name: 'Ravindra Jadeja', shortName: 'R. Jadeja', role: 'all_rounder' },
  { id: 'ind-8', teamId: 'ind', name: 'Axar Patel', shortName: 'A. Patel', role: 'all_rounder' },
  { id: 'ind-9', teamId: 'ind', name: 'Kuldeep Yadav', shortName: 'K. Yadav', role: 'bowler' },
  { id: 'ind-10', teamId: 'ind', name: 'Jasprit Bumrah', shortName: 'J. Bumrah', role: 'bowler' },
  { id: 'ind-11', teamId: 'ind', name: 'Arshdeep Singh', shortName: 'A. Singh', role: 'bowler' },
  // Australia
  { id: 'aus-1', teamId: 'aus', name: 'Travis Head', shortName: 'T. Head', role: 'batter' },
  { id: 'aus-2', teamId: 'aus', name: 'David Warner', shortName: 'D. Warner', role: 'batter' },
  { id: 'aus-3', teamId: 'aus', name: 'Mitchell Marsh', shortName: 'M. Marsh', role: 'all_rounder' },
  { id: 'aus-4', teamId: 'aus', name: 'Glenn Maxwell', shortName: 'G. Maxwell', role: 'all_rounder' },
  { id: 'aus-5', teamId: 'aus', name: 'Marcus Stoinis', shortName: 'M. Stoinis', role: 'all_rounder' },
  { id: 'aus-6', teamId: 'aus', name: 'Josh Inglis', shortName: 'J. Inglis', role: 'wicket_keeper' },
  { id: 'aus-7', teamId: 'aus', name: 'Tim David', shortName: 'T. David', role: 'batter' },
  { id: 'aus-8', teamId: 'aus', name: 'Pat Cummins', shortName: 'P. Cummins', role: 'bowler' },
  { id: 'aus-9', teamId: 'aus', name: 'Mitchell Starc', shortName: 'M. Starc', role: 'bowler' },
  { id: 'aus-10', teamId: 'aus', name: 'Adam Zampa', shortName: 'A. Zampa', role: 'bowler' },
  { id: 'aus-11', teamId: 'aus', name: 'Josh Hazlewood', shortName: 'J. Hazlewood', role: 'bowler' },
  // England
  { id: 'eng-1', teamId: 'eng', name: 'Jos Buttler', shortName: 'J. Buttler', role: 'wicket_keeper' },
  { id: 'eng-2', teamId: 'eng', name: 'Phil Salt', shortName: 'P. Salt', role: 'batter' },
  { id: 'eng-3', teamId: 'eng', name: 'Joe Root', shortName: 'J. Root', role: 'batter' },
  { id: 'eng-4', teamId: 'eng', name: 'Harry Brook', shortName: 'H. Brook', role: 'batter' },
  { id: 'eng-5', teamId: 'eng', name: 'Ben Stokes', shortName: 'B. Stokes', role: 'all_rounder' },
  { id: 'eng-6', teamId: 'eng', name: 'Jofra Archer', shortName: 'J. Archer', role: 'bowler' },
  // South Africa
  { id: 'rsa-1', teamId: 'rsa', name: 'Quinton de Kock', shortName: 'Q. de Kock', role: 'wicket_keeper' },
  { id: 'rsa-2', teamId: 'rsa', name: 'Aiden Markram', shortName: 'A. Markram', role: 'all_rounder' },
  { id: 'rsa-3', teamId: 'rsa', name: 'Heinrich Klaasen', shortName: 'H. Klaasen', role: 'batter' },
  { id: 'rsa-4', teamId: 'rsa', name: 'David Miller', shortName: 'D. Miller', role: 'batter' },
  { id: 'rsa-5', teamId: 'rsa', name: 'Kagiso Rabada', shortName: 'K. Rabada', role: 'bowler' },
  // New Zealand
  { id: 'nz-1', teamId: 'nz', name: 'Kane Williamson', shortName: 'K. Williamson', role: 'batter' },
  { id: 'nz-2', teamId: 'nz', name: 'Rachin Ravindra', shortName: 'R. Ravindra', role: 'all_rounder' },
  { id: 'nz-3', teamId: 'nz', name: 'Trent Boult', shortName: 'T. Boult', role: 'bowler' },
  // Pakistan
  { id: 'pak-1', teamId: 'pak', name: 'Babar Azam', shortName: 'B. Azam', role: 'batter' },
  { id: 'pak-2', teamId: 'pak', name: 'Mohammad Rizwan', shortName: 'M. Rizwan', role: 'wicket_keeper' },
  { id: 'pak-3', teamId: 'pak', name: 'Shaheen Afridi', shortName: 'S. Afridi', role: 'bowler' },
];

export function createInitialInnings(
  inningsNumber: 1 | 2,
  battingTeamId: string,
  bowlingTeamId: string,
  players: Player[],
  target: number | null = null,
): InningsState {
  const battingOrder = players.filter((p) => p.teamId === battingTeamId);
  const bowlers = players.filter(
    (p) => p.teamId === bowlingTeamId && (p.role === 'bowler' || p.role === 'all_rounder'),
  );
  const bowlingOrderIds = bowlers.slice(-5).map((b) => b.id);
  const battingOrderIds = battingOrder.map((p) => p.id);

  const opener1 = battingOrder[0];
  const opener2 = battingOrder[1];
  const firstBowler = bowlers[bowlers.length - 1] ?? players.find((p) => p.teamId === bowlingTeamId)!;

  const battingCard: BattingLine[] = [
    {
      playerId: opener1.id,
      name: opener1.name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      dismissal: null,
      isOut: false,
      isOnStrike: true,
      isNonStrike: false,
    },
    {
      playerId: opener2.id,
      name: opener2.name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      dismissal: null,
      isOut: false,
      isOnStrike: false,
      isNonStrike: true,
    },
  ];

  const bowlingCard: BowlingLine[] = [
    {
      playerId: firstBowler.id,
      name: firstBowler.name,
      overs: '0.0',
      legalBalls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
      isCurrent: true,
    },
  ];

  return {
    inningsNumber,
    battingTeamId,
    bowlingTeamId,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    runRate: 0,
    target,
    requiredRunRate: target !== null ? calcRunRate(target, 120) : null,
    partnershipRuns: 0,
    partnershipBalls: 0,
    strikerId: opener1.id,
    nonStrikerId: opener2.id,
    currentBowlerId: firstBowler.id,
    previousBowlerId: null,
    freeHit: false,
    nextBatterIndex: 2,
    battingOrderIds,
    bowlingOrderIds: bowlingOrderIds.length > 0 ? bowlingOrderIds : [firstBowler.id],
    battingCard,
    bowlingCard,
    completedOvers: [],
    fallOfWickets: [],
  };
}

function seedDemoMatch(): { match: MatchRecord; balls: BallEvent[] } {
  const ind = TEAMS.find((t) => t.id === 'ind')!;
  const aus = TEAMS.find((t) => t.id === 'aus')!;

  // First innings completed: Australia 179/6 (20.0 overs)
  const inn1: InningsState = {
    inningsNumber: 1,
    battingTeamId: 'aus',
    bowlingTeamId: 'ind',
    runs: 179,
    wickets: 6,
    legalBalls: 120,
    overs: '20.0',
    extras: { wides: 5, noBalls: 1, byes: 2, legByes: 4, total: 12 },
    runRate: 8.95,
    target: null,
    requiredRunRate: null,
    partnershipRuns: 18,
    partnershipBalls: 11,
    strikerId: 'aus-7',
    nonStrikerId: 'aus-8',
    currentBowlerId: 'ind-10',
    previousBowlerId: 'ind-11',
    freeHit: false,
    nextBatterIndex: 8,
    battingOrderIds: PLAYERS.filter((p) => p.teamId === 'aus').map((p) => p.id),
    bowlingOrderIds: ['ind-10', 'ind-11', 'ind-9', 'ind-8', 'ind-6'],
    battingCard: [
      { playerId: 'aus-1', name: 'Travis Head', runs: 48, balls: 29, fours: 6, sixes: 2, strikeRate: 165.5, dismissal: 'c Pant b Bumrah', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'aus-2', name: 'David Warner', runs: 22, balls: 17, fours: 3, sixes: 0, strikeRate: 129.4, dismissal: 'lbw b Arshdeep', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'aus-3', name: 'Mitchell Marsh', runs: 37, balls: 26, fours: 3, sixes: 1, strikeRate: 142.3, dismissal: 'c Kohli b Kuldeep', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'aus-4', name: 'Glenn Maxwell', runs: 19, balls: 14, fours: 1, sixes: 1, strikeRate: 135.7, dismissal: 'b Axar', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'aus-5', name: 'Marcus Stoinis', runs: 16, balls: 12, fours: 1, sixes: 1, strikeRate: 133.3, dismissal: 'c Yadav b Hardik', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'aus-6', name: 'Josh Inglis', runs: 9, balls: 8, fours: 1, sixes: 0, strikeRate: 112.5, dismissal: 'c Sharma b Bumrah', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'aus-7', name: 'Tim David', runs: 12, balls: 9, fours: 0, sixes: 1, strikeRate: 133.3, dismissal: null, isOut: false, isOnStrike: true, isNonStrike: false },
      { playerId: 'aus-8', name: 'Pat Cummins', runs: 4, balls: 5, fours: 0, sixes: 0, strikeRate: 80.0, dismissal: null, isOut: false, isOnStrike: false, isNonStrike: true },
    ],
    bowlingCard: [
      { playerId: 'ind-10', name: 'Jasprit Bumrah', overs: '4.0', legalBalls: 24, maidens: 0, runs: 24, wickets: 2, economy: 6.0, isCurrent: true },
      { playerId: 'ind-11', name: 'Arshdeep Singh', overs: '4.0', legalBalls: 24, maidens: 0, runs: 36, wickets: 1, economy: 9.0, isCurrent: false },
      { playerId: 'ind-9', name: 'Kuldeep Yadav', overs: '4.0', legalBalls: 24, maidens: 0, runs: 32, wickets: 1, economy: 8.0, isCurrent: false },
      { playerId: 'ind-8', name: 'Axar Patel', overs: '4.0', legalBalls: 24, maidens: 0, runs: 35, wickets: 1, economy: 8.75, isCurrent: false },
      { playerId: 'ind-6', name: 'Hardik Pandya', overs: '4.0', legalBalls: 24, maidens: 0, runs: 46, wickets: 1, economy: 11.5, isCurrent: false },
    ],
    completedOvers: [
      { over: 1, runs: 7, wickets: 0, cumulativeRuns: 7, runRate: 7.0 },
      { over: 2, runs: 11, wickets: 0, cumulativeRuns: 18, runRate: 9.0 },
      { over: 3, runs: 9, wickets: 0, cumulativeRuns: 27, runRate: 9.0 },
      { over: 4, runs: 12, wickets: 0, cumulativeRuns: 39, runRate: 9.75 },
      { over: 5, runs: 6, wickets: 1, cumulativeRuns: 45, runRate: 9.0 },
      { over: 6, runs: 13, wickets: 0, cumulativeRuns: 58, runRate: 9.67 },
      { over: 7, runs: 7, wickets: 0, cumulativeRuns: 65, runRate: 9.29 },
      { over: 8, runs: 8, wickets: 1, cumulativeRuns: 73, runRate: 9.13 },
      { over: 9, runs: 9, wickets: 0, cumulativeRuns: 82, runRate: 9.11 },
      { over: 10, runs: 6, wickets: 0, cumulativeRuns: 88, runRate: 8.8 },
      { over: 11, runs: 10, wickets: 0, cumulativeRuns: 98, runRate: 8.91 },
      { over: 12, runs: 11, wickets: 1, cumulativeRuns: 109, runRate: 9.08 },
      { over: 13, runs: 8, wickets: 0, cumulativeRuns: 117, runRate: 9.0 },
      { over: 14, runs: 12, wickets: 0, cumulativeRuns: 129, runRate: 9.21 },
      { over: 15, runs: 7, wickets: 1, cumulativeRuns: 136, runRate: 9.07 },
      { over: 16, runs: 9, wickets: 0, cumulativeRuns: 145, runRate: 9.06 },
      { over: 17, runs: 10, wickets: 1, cumulativeRuns: 155, runRate: 9.12 },
      { over: 18, runs: 8, wickets: 0, cumulativeRuns: 163, runRate: 9.06 },
      { over: 19, runs: 10, wickets: 1, cumulativeRuns: 173, runRate: 9.11 },
      { over: 20, runs: 6, wickets: 0, cumulativeRuns: 179, runRate: 8.95 },
    ],
    fallOfWickets: [
      { wicketNumber: 1, runs: 42, overs: '4.4', playerName: 'David Warner' },
      { wicketNumber: 2, runs: 70, overs: '7.3', playerName: 'Travis Head' },
      { wicketNumber: 3, runs: 108, overs: '11.5', playerName: 'Mitchell Marsh' },
      { wicketNumber: 4, runs: 133, overs: '14.3', playerName: 'Glenn Maxwell' },
      { wicketNumber: 5, runs: 152, overs: '16.4', playerName: 'Marcus Stoinis' },
      { wicketNumber: 6, runs: 161, overs: '18.2', playerName: 'Josh Inglis' },
    ],
  };

  // Second innings in progress: India 118/3 (13.2 ov), Target 180
  const inn2: InningsState = {
    inningsNumber: 2,
    battingTeamId: 'ind',
    bowlingTeamId: 'aus',
    runs: 118,
    wickets: 3,
    legalBalls: 80, // 13.2 overs
    overs: '13.2',
    extras: { wides: 3, noBalls: 0, byes: 1, legByes: 2, total: 6 },
    runRate: 8.85,
    target: 180,
    requiredRunRate: 9.3,
    partnershipRuns: 39,
    partnershipBalls: 24,
    strikerId: 'ind-3',
    nonStrikerId: 'ind-4',
    currentBowlerId: 'aus-8',
    previousBowlerId: 'aus-10',
    freeHit: false,
    nextBatterIndex: 5,
    battingOrderIds: PLAYERS.filter((p) => p.teamId === 'ind').map((p) => p.id),
    bowlingOrderIds: ['aus-9', 'aus-11', 'aus-8', 'aus-10', 'aus-5'],
    battingCard: [
      { playerId: 'ind-1', name: 'Rohit Sharma', runs: 31, balls: 18, fours: 4, sixes: 1, strikeRate: 172.2, dismissal: 'c Head b Hazlewood', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'ind-2', name: 'Yashasvi Jaiswal', runs: 22, balls: 16, fours: 3, sixes: 0, strikeRate: 137.5, dismissal: 'b Starc', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'ind-3', name: 'Virat Kohli', runs: 38, balls: 26, fours: 4, sixes: 1, strikeRate: 146.2, dismissal: null, isOut: false, isOnStrike: true, isNonStrike: false },
      { playerId: 'ind-5', name: 'Rishabh Pant', runs: 11, balls: 10, fours: 1, sixes: 0, strikeRate: 110.0, dismissal: 'lbw b Zampa', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'ind-4', name: 'Suryakumar Yadav', runs: 10, balls: 10, fours: 1, sixes: 0, strikeRate: 100.0, dismissal: null, isOut: false, isOnStrike: false, isNonStrike: true },
    ],
    bowlingCard: [
      { playerId: 'aus-9', name: 'Mitchell Starc', overs: '3.0', legalBalls: 18, maidens: 0, runs: 28, wickets: 1, economy: 9.33, isCurrent: false },
      { playerId: 'aus-11', name: 'Josh Hazlewood', overs: '3.0', legalBalls: 18, maidens: 0, runs: 22, wickets: 1, economy: 7.33, isCurrent: false },
      { playerId: 'aus-8', name: 'Pat Cummins', overs: '2.2', legalBalls: 14, maidens: 0, runs: 21, wickets: 0, economy: 9.0, isCurrent: true },
      { playerId: 'aus-10', name: 'Adam Zampa', overs: '3.0', legalBalls: 18, maidens: 0, runs: 25, wickets: 1, economy: 8.33, isCurrent: false },
      { playerId: 'aus-5', name: 'Marcus Stoinis', overs: '2.0', legalBalls: 12, maidens: 0, runs: 19, wickets: 0, economy: 9.5, isCurrent: false },
    ],
    completedOvers: [
      { over: 1, runs: 8, wickets: 0, cumulativeRuns: 8, runRate: 8.0 },
      { over: 2, runs: 10, wickets: 0, cumulativeRuns: 18, runRate: 9.0 },
      { over: 3, runs: 12, wickets: 1, cumulativeRuns: 30, runRate: 10.0 },
      { over: 4, runs: 9, wickets: 0, cumulativeRuns: 39, runRate: 9.75 },
      { over: 5, runs: 11, wickets: 0, cumulativeRuns: 50, runRate: 10.0 },
      { over: 6, runs: 8, wickets: 1, cumulativeRuns: 58, runRate: 9.67 },
      { over: 7, runs: 6, wickets: 0, cumulativeRuns: 64, runRate: 9.14 },
      { over: 8, runs: 9, wickets: 0, cumulativeRuns: 73, runRate: 9.13 },
      { over: 9, runs: 6, wickets: 1, cumulativeRuns: 79, runRate: 8.78 },
      { over: 10, runs: 10, wickets: 0, cumulativeRuns: 89, runRate: 8.9 },
      { over: 11, runs: 8, wickets: 0, cumulativeRuns: 97, runRate: 8.82 },
      { over: 12, runs: 11, wickets: 0, cumulativeRuns: 108, runRate: 9.0 },
      { over: 13, runs: 8, wickets: 0, cumulativeRuns: 116, runRate: 8.92 },
    ],
    fallOfWickets: [
      { wicketNumber: 1, runs: 28, overs: '2.5', playerName: 'Yashasvi Jaiswal' },
      { wicketNumber: 2, runs: 56, overs: '5.4', playerName: 'Rohit Sharma' },
      { wicketNumber: 3, runs: 79, overs: '8.6', playerName: 'Rishabh Pant' },
    ],
  };

  const now = Date.now();
  const seedBalls: BallEvent[] = [
    {
      id: 'demo-b-1', matchId: 'demo', seq: 1, inningsNumber: 2, overNumber: 12, ballInOver: 1, overLabel: '12.1',
      batterId: 'ind-3', batterName: 'Virat Kohli', bowlerId: 'aus-10', bowlerName: 'Adam Zampa',
      runsOffBat: 1, extraRuns: 0, totalRuns: 1, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '1', category: 'run',
      commentary: 'Zampa floats it outside off, Kohli eases a single down to long-on.',
      aiEnhanced: false, scoreSnapshot: '109/3', timestamp: new Date(now - 30000).toISOString(),
    },
    {
      id: 'demo-b-2', matchId: 'demo', seq: 2, inningsNumber: 2, overNumber: 12, ballInOver: 2, overLabel: '12.2',
      batterId: 'ind-4', batterName: 'Suryakumar Yadav', bowlerId: 'aus-10', bowlerName: 'Adam Zampa',
      runsOffBat: 4, extraRuns: 0, totalRuns: 4, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '4', category: 'boundary',
      commentary: 'Classic sweep behind square! Yadav splits deep backward square and fine leg for four.',
      aiEnhanced: false, scoreSnapshot: '113/3', timestamp: new Date(now - 24000).toISOString(),
    },
    {
      id: 'demo-b-3', matchId: 'demo', seq: 3, inningsNumber: 2, overNumber: 12, ballInOver: 3, overLabel: '12.3',
      batterId: 'ind-4', batterName: 'Suryakumar Yadav', bowlerId: 'aus-10', bowlerName: 'Adam Zampa',
      runsOffBat: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '0', category: 'dot',
      commentary: 'Googly on a tight line, defended solidly back toward the bowler.',
      aiEnhanced: false, scoreSnapshot: '113/3', timestamp: new Date(now - 18000).toISOString(),
    },
    {
      id: 'demo-b-4', matchId: 'demo', seq: 4, inningsNumber: 2, overNumber: 12, ballInOver: 4, overLabel: '12.4',
      batterId: 'ind-4', batterName: 'Suryakumar Yadav', bowlerId: 'aus-10', bowlerName: 'Adam Zampa',
      runsOffBat: 1, extraRuns: 0, totalRuns: 1, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '1', category: 'run',
      commentary: 'Worked off the pads to deep mid-wicket to rotate the strike.',
      aiEnhanced: false, scoreSnapshot: '114/3', timestamp: new Date(now - 14000).toISOString(),
    },
    {
      id: 'demo-b-5', matchId: 'demo', seq: 5, inningsNumber: 2, overNumber: 12, ballInOver: 5, overLabel: '12.5',
      batterId: 'ind-3', batterName: 'Virat Kohli', bowlerId: 'aus-10', bowlerName: 'Adam Zampa',
      runsOffBat: 2, extraRuns: 0, totalRuns: 2, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '2', category: 'run',
      commentary: 'Punched crisply through extra cover; crisp running between the wickets for a brace.',
      aiEnhanced: false, scoreSnapshot: '116/3', timestamp: new Date(now - 10000).toISOString(),
    },
    {
      id: 'demo-b-6', matchId: 'demo', seq: 6, inningsNumber: 2, overNumber: 13, ballInOver: 1, overLabel: '13.1',
      batterId: 'ind-3', batterName: 'Virat Kohli', bowlerId: 'aus-8', bowlerName: 'Pat Cummins',
      runsOffBat: 1, extraRuns: 0, totalRuns: 1, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '1', category: 'run',
      commentary: 'Cummins hits a hard length, Kohli drops it into the off side for a quick single.',
      aiEnhanced: false, scoreSnapshot: '117/3', timestamp: new Date(now - 6000).toISOString(),
    },
    {
      id: 'demo-b-7', matchId: 'demo', seq: 7, inningsNumber: 2, overNumber: 13, ballInOver: 2, overLabel: '13.2',
      batterId: 'ind-4', batterName: 'Suryakumar Yadav', bowlerId: 'aus-8', bowlerName: 'Pat Cummins',
      runsOffBat: 1, extraRuns: 0, totalRuns: 1, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, dismissedBatterName: null, outcomeCode: '1', category: 'run',
      commentary: 'Steered down to third man; India stays in touch as the death overs approach.',
      aiEnhanced: false, scoreSnapshot: '118/3', timestamp: new Date(now - 3000).toISOString(),
    },
  ];

  const baseMatch: MatchRecord = {
    id: 'demo',
    title: 'India vs Australia',
    tournament: 'ICC Champions T20 Series · Final',
    format: 'T20I',
    totalOvers: 20,
    venue: 'Melbourne Cricket Ground',
    city: 'Melbourne, AUS',
    toss: 'Australia won the toss and elected to bat',
    status: 'live',
    resultText: null,
    teamA: ind,
    teamB: aus,
    currentInningsNumber: 2,
    innings: [inn1, inn2],
    lastSeq: seedBalls.length,
    recentBalls: seedBalls.slice(-6),
    cycleCount: 1,
    aiInsight: {
      summary: 'India is maintaining steady tempo at 8.85 rpo while needing 62 runs off 40 balls. Kohli and Yadav are building a key fourth-wicket stand heading into the death overs.',
      source: 'analytical',
      updatedAt: new Date(now).toISOString(),
    },
    analytics: {
      matchId: 'demo',
      teamAProb: 54,
      teamBProb: 46,
      momentum: 18,
      momentumLabel: 'IND edging ahead',
      projectedScore: 179,
      currentRunRate: 8.85,
      requiredRunRate: 9.3,
      parScore: 112,
      matchSituation: 'Competitive chase: India requires 62 from 40 balls (7 wickets left).',
      explanation: 'India leads slightly on resources in hand with 7 wickets left at 118/3 in 13.2 overs.',
      explanationSource: 'analytical',
      updatedAt: new Date(now).toISOString(),
      winProbHistory: [
        { seq: 1, overLabel: '3.0', teamAProb: 48, teamBProb: 52 },
        { seq: 2, overLabel: '6.0', teamAProb: 44, teamBProb: 56, event: 'W: R. Sharma' },
        { seq: 3, overLabel: '9.0', teamAProb: 39, teamBProb: 61, event: 'W: R. Pant' },
        { seq: 4, overLabel: '11.0', teamAProb: 46, teamBProb: 54 },
        { seq: 5, overLabel: '12.2', teamAProb: 52, teamBProb: 48, event: '4 runs' },
        { seq: 6, overLabel: '13.1', teamAProb: 53, teamBProb: 47 },
        { seq: 7, overLabel: '13.2', teamAProb: 54, teamBProb: 46 },
      ],
      scoringProgression: [],
      modelDisclaimer: 'Estimated probability derived from live resource & run-rate modeling, not a guaranteed outcome.',
    },
    startedAt: new Date(now - 95 * 60 * 1000).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };

  baseMatch.analytics = computeMatchAnalytics(baseMatch, seedBalls, baseMatch.analytics.winProbHistory);
  baseMatch.aiInsight.summary = buildMatchInsightSummary(baseMatch);
  return { match: baseMatch, balls: seedBalls };
}

function seedSecondaryMatches(): MatchRecord[] {
  const eng = TEAMS.find((t) => t.id === 'eng')!;
  const rsa = TEAMS.find((t) => t.id === 'rsa')!;
  const nz = TEAMS.find((t) => t.id === 'nz')!;
  const pak = TEAMS.find((t) => t.id === 'pak')!;
  const now = new Date().toISOString();

  const engInn: InningsState = {
    inningsNumber: 1,
    battingTeamId: 'eng',
    bowlingTeamId: 'rsa',
    runs: 286,
    wickets: 7,
    legalBalls: 300,
    overs: '50.0',
    extras: { wides: 8, noBalls: 1, byes: 3, legByes: 5, total: 17 },
    runRate: 5.72,
    target: null,
    requiredRunRate: null,
    partnershipRuns: 34,
    partnershipBalls: 25,
    strikerId: 'eng-5',
    nonStrikerId: 'eng-6',
    currentBowlerId: 'rsa-5',
    previousBowlerId: 'rsa-2',
    freeHit: false,
    nextBatterIndex: 9,
    battingOrderIds: ['eng-1', 'eng-2', 'eng-3', 'eng-4', 'eng-5', 'eng-6'],
    bowlingOrderIds: ['rsa-5', 'rsa-2'],
    battingCard: [
      { playerId: 'eng-1', name: 'Jos Buttler', runs: 64, balls: 58, fours: 7, sixes: 2, strikeRate: 110.3, dismissal: 'c de Kock b Rabada', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'eng-3', name: 'Joe Root', runs: 92, balls: 104, fours: 8, sixes: 0, strikeRate: 88.5, dismissal: 'c Miller b Markram', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'eng-4', name: 'Harry Brook', runs: 54, balls: 42, fours: 5, sixes: 2, strikeRate: 128.6, dismissal: 'b Rabada', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'eng-5', name: 'Ben Stokes', runs: 41, balls: 38, fours: 3, sixes: 1, strikeRate: 107.9, dismissal: null, isOut: false, isOnStrike: true, isNonStrike: false },
    ],
    bowlingCard: [
      { playerId: 'rsa-5', name: 'Kagiso Rabada', overs: '10.0', legalBalls: 60, maidens: 1, runs: 51, wickets: 3, economy: 5.1, isCurrent: true },
      { playerId: 'rsa-2', name: 'Aiden Markram', overs: '8.0', legalBalls: 48, maidens: 0, runs: 44, wickets: 2, economy: 5.5, isCurrent: false },
    ],
    completedOvers: [
      { over: 10, runs: 54, wickets: 1, cumulativeRuns: 54, runRate: 5.4 },
      { over: 20, runs: 52, wickets: 1, cumulativeRuns: 106, runRate: 5.3 },
      { over: 30, runs: 58, wickets: 1, cumulativeRuns: 164, runRate: 5.47 },
      { over: 40, runs: 56, wickets: 2, cumulativeRuns: 220, runRate: 5.5 },
      { over: 50, runs: 66, wickets: 2, cumulativeRuns: 286, runRate: 5.72 },
    ],
    fallOfWickets: [],
  };

  const rsaInn: InningsState = {
    inningsNumber: 2,
    battingTeamId: 'rsa',
    bowlingTeamId: 'eng',
    runs: 214,
    wickets: 5,
    legalBalls: 228,
    overs: '38.0',
    extras: { wides: 6, noBalls: 0, byes: 1, legByes: 4, total: 11 },
    runRate: 5.63,
    target: 287,
    requiredRunRate: 6.08,
    partnershipRuns: 48,
    partnershipBalls: 41,
    strikerId: 'rsa-3',
    nonStrikerId: 'rsa-4',
    currentBowlerId: 'eng-6',
    previousBowlerId: 'eng-5',
    freeHit: false,
    nextBatterIndex: 7,
    battingOrderIds: ['rsa-1', 'rsa-2', 'rsa-3', 'rsa-4'],
    bowlingOrderIds: ['eng-6', 'eng-5'],
    battingCard: [
      { playerId: 'rsa-1', name: 'Quinton de Kock', runs: 71, balls: 68, fours: 8, sixes: 1, strikeRate: 104.4, dismissal: 'c Buttler b Archer', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'rsa-2', name: 'Aiden Markram', runs: 36, balls: 42, fours: 4, sixes: 0, strikeRate: 85.7, dismissal: 'lbw b Stokes', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'rsa-3', name: 'Heinrich Klaasen', runs: 58, balls: 44, fours: 5, sixes: 3, strikeRate: 131.8, dismissal: null, isOut: false, isOnStrike: true, isNonStrike: false },
      { playerId: 'rsa-4', name: 'David Miller', runs: 32, balls: 29, fours: 3, sixes: 1, strikeRate: 110.3, dismissal: null, isOut: false, isOnStrike: false, isNonStrike: true },
    ],
    bowlingCard: [
      { playerId: 'eng-6', name: 'Jofra Archer', overs: '8.0', legalBalls: 48, maidens: 1, runs: 42, wickets: 2, economy: 5.25, isCurrent: true },
      { playerId: 'eng-5', name: 'Ben Stokes', overs: '7.0', legalBalls: 42, maidens: 0, runs: 39, wickets: 1, economy: 5.57, isCurrent: false },
    ],
    completedOvers: [
      { over: 10, runs: 49, wickets: 1, cumulativeRuns: 49, runRate: 4.9 },
      { over: 20, runs: 58, wickets: 1, cumulativeRuns: 107, runRate: 5.35 },
      { over: 30, runs: 57, wickets: 2, cumulativeRuns: 164, runRate: 5.47 },
      { over: 38, runs: 50, wickets: 1, cumulativeRuns: 214, runRate: 5.63 },
    ],
    fallOfWickets: [],
  };

  const nzInn: InningsState = {
    inningsNumber: 1,
    battingTeamId: 'nz',
    bowlingTeamId: 'pak',
    runs: 168,
    wickets: 6,
    legalBalls: 120,
    overs: '20.0',
    extras: { wides: 4, noBalls: 0, byes: 1, legByes: 2, total: 7 },
    runRate: 8.4,
    target: null,
    requiredRunRate: null,
    partnershipRuns: 24,
    partnershipBalls: 15,
    strikerId: 'nz-1',
    nonStrikerId: 'nz-2',
    currentBowlerId: 'pak-3',
    previousBowlerId: 'pak-3',
    freeHit: false,
    nextBatterIndex: 7,
    battingOrderIds: ['nz-1', 'nz-2', 'nz-3'],
    bowlingOrderIds: ['pak-3'],
    battingCard: [
      { playerId: 'nz-1', name: 'Kane Williamson', runs: 62, balls: 46, fours: 6, sixes: 1, strikeRate: 134.8, dismissal: 'c Rizwan b Afridi', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'nz-2', name: 'Rachin Ravindra', runs: 49, balls: 34, fours: 5, sixes: 2, strikeRate: 144.1, dismissal: null, isOut: false, isOnStrike: true, isNonStrike: false },
    ],
    bowlingCard: [
      { playerId: 'pak-3', name: 'Shaheen Afridi', overs: '4.0', legalBalls: 24, maidens: 0, runs: 29, wickets: 3, economy: 7.25, isCurrent: true },
    ],
    completedOvers: [],
    fallOfWickets: [],
  };

  const pakInn: InningsState = {
    inningsNumber: 2,
    battingTeamId: 'pak',
    bowlingTeamId: 'nz',
    runs: 159,
    wickets: 8,
    legalBalls: 120,
    overs: '20.0',
    extras: { wides: 5, noBalls: 1, byes: 0, legByes: 3, total: 9 },
    runRate: 7.95,
    target: 169,
    requiredRunRate: null,
    partnershipRuns: 8,
    partnershipBalls: 6,
    strikerId: 'pak-1',
    nonStrikerId: 'pak-2',
    currentBowlerId: 'nz-3',
    previousBowlerId: 'nz-3',
    freeHit: false,
    nextBatterIndex: 9,
    battingOrderIds: ['pak-1', 'pak-2', 'pak-3'],
    bowlingOrderIds: ['nz-3'],
    battingCard: [
      { playerId: 'pak-1', name: 'Babar Azam', runs: 54, balls: 41, fours: 5, sixes: 1, strikeRate: 131.7, dismissal: 'b Boult', isOut: true, isOnStrike: false, isNonStrike: false },
      { playerId: 'pak-2', name: 'Mohammad Rizwan', runs: 43, balls: 36, fours: 4, sixes: 0, strikeRate: 119.4, dismissal: 'c Williamson b Boult', isOut: true, isOnStrike: false, isNonStrike: false },
    ],
    bowlingCard: [
      { playerId: 'nz-3', name: 'Trent Boult', overs: '4.0', legalBalls: 24, maidens: 0, runs: 26, wickets: 3, economy: 6.5, isCurrent: true },
    ],
    completedOvers: [],
    fallOfWickets: [],
  };

  const engSa: MatchRecord = {
    id: 'eng-rsa-odi',
    title: 'England vs South Africa',
    tournament: 'Bilateral ODI Series · 2nd ODI',
    format: 'ODI',
    totalOvers: 50,
    venue: "Lord's Cricket Ground",
    city: 'London, ENG',
    toss: 'England won the toss and elected to bat',
    status: 'innings_break',
    resultText: null,
    teamA: eng,
    teamB: rsa,
    currentInningsNumber: 2,
    innings: [engInn, rsaInn],
    lastSeq: 0,
    recentBalls: [],
    cycleCount: 1,
    aiInsight: {
      summary: 'Klaasen and Miller have steadied South Africa after the middle-order wobble. With 73 needed off 72 balls, the final powerplay favors the batting pair.',
      source: 'analytical',
      updatedAt: now,
    },
    analytics: {
      matchId: 'eng-rsa-odi',
      teamAProb: 41,
      teamBProb: 59,
      momentum: -22,
      momentumLabel: 'RSA edging ahead',
      projectedScore: 288,
      currentRunRate: 5.63,
      requiredRunRate: 6.08,
      parScore: 204,
      matchSituation: 'South Africa needs 73 from 72 balls with Klaasen and Miller set.',
      explanation: 'South Africa holds a 59% win estimate thanks to a settled sixth-wicket stand ahead of par.',
      explanationSource: 'analytical',
      updatedAt: now,
      winProbHistory: [
        { seq: 1, overLabel: '10.0', teamAProb: 54, teamBProb: 46 },
        { seq: 2, overLabel: '20.0', teamAProb: 49, teamBProb: 51 },
        { seq: 3, overLabel: '30.0', teamAProb: 52, teamBProb: 48 },
        { seq: 4, overLabel: '38.0', teamAProb: 41, teamBProb: 59 },
      ],
      scoringProgression: [],
      modelDisclaimer: 'Estimated probability derived from live resource & run-rate modeling, not a guaranteed outcome.',
    },
    startedAt: now,
    updatedAt: now,
  };

  const nzPak: MatchRecord = {
    id: 'nz-pak-t20',
    title: 'New Zealand vs Pakistan',
    tournament: 'Pacific Tri-Series · Match 4',
    format: 'T20',
    totalOvers: 20,
    venue: 'Eden Park',
    city: 'Auckland, NZ',
    toss: 'New Zealand won the toss and elected to bat',
    status: 'completed',
    resultText: 'New Zealand won by 9 runs',
    teamA: nz,
    teamB: pak,
    currentInningsNumber: 2,
    innings: [nzInn, pakInn],
    lastSeq: 0,
    recentBalls: [],
    cycleCount: 1,
    aiInsight: {
      summary: 'New Zealand defended 168 on a tricky deck as Trent Boult removed both set openers in the powerplay and death.',
      source: 'analytical',
      updatedAt: now,
    },
    analytics: {
      matchId: 'nz-pak-t20',
      teamAProb: 100,
      teamBProb: 0,
      momentum: 68,
      momentumLabel: 'NZ surging',
      projectedScore: 159,
      currentRunRate: 7.95,
      requiredRunRate: null,
      parScore: 168,
      matchSituation: 'New Zealand won by 9 runs',
      explanation: 'Final result recorded after completion of both innings.',
      explanationSource: 'analytical',
      updatedAt: now,
      winProbHistory: [
        { seq: 1, overLabel: '5.0', teamAProb: 51, teamBProb: 49 },
        { seq: 2, overLabel: '12.0', teamAProb: 63, teamBProb: 37 },
        { seq: 3, overLabel: '18.0', teamAProb: 82, teamBProb: 18 },
        { seq: 4, overLabel: '20.0', teamAProb: 100, teamBProb: 0 },
      ],
      scoringProgression: [],
      modelDisclaimer: 'Estimated probability derived from live resource & run-rate modeling, not a guaranteed outcome.',
    },
    startedAt: now,
    updatedAt: now,
  };

  return [engSa, nzPak];
}

function createSeedDatabase(): DatabaseSchema {
  const demo = seedDemoMatch();
  const secondary = seedSecondaryMatches();

  const pw1 = hashPassword('Krikbuzz!2026');
  const pw2 = hashPassword('CricketPro#99');
  const pw3 = hashPassword('SpinMaster#77');
  const now = Date.now();

  const users: StoredUser[] = [
    {
      id: 'user-aarav',
      username: 'aarav_stats',
      email: 'aarav@krikbuzz.live',
      displayName: 'Aarav Mehta',
      passwordHash: pw1.hash,
      passwordSalt: pw1.salt,
      avatarUrl: '/src/assets/images/avatar_fan_one_1798216978413.jpg',
      favoriteTeam: 'India',
      points: 1840,
      weeklyPoints: 420,
      totalPredictions: 24,
      correctPredictions: 19,
      createdAt: new Date(now - 21 * 86400000).toISOString(),
    },
    {
      id: 'user-maya',
      username: 'maya_analytics',
      email: 'maya@krikbuzz.live',
      displayName: 'Maya Chen',
      passwordHash: pw2.hash,
      passwordSalt: pw2.salt,
      avatarUrl: '/src/assets/images/avatar_fan_two_1798216979841.jpg',
      favoriteTeam: 'India',
      points: 1690,
      weeklyPoints: 390,
      totalPredictions: 22,
      correctPredictions: 17,
      createdAt: new Date(now - 18 * 86400000).toISOString(),
    },
    {
      id: 'user-liam',
      username: 'liam_mcg',
      email: 'liam@krikbuzz.live',
      displayName: 'Liam Turner',
      passwordHash: pw3.hash,
      passwordSalt: pw3.salt,
      avatarUrl: '/src/assets/images/avatar_fan_three_1798216978395.jpg',
      favoriteTeam: 'Australia',
      points: 1520,
      weeklyPoints: 310,
      totalPredictions: 21,
      correctPredictions: 15,
      createdAt: new Date(now - 15 * 86400000).toISOString(),
    },
    {
      id: 'user-rohan',
      username: 'rohan_yorker',
      email: 'rohan@krikbuzz.live',
      displayName: 'Rohan Nair',
      passwordHash: pw1.hash,
      passwordSalt: pw1.salt,
      avatarUrl: null,
      favoriteTeam: 'India',
      points: 1290,
      weeklyPoints: 265,
      totalPredictions: 19,
      correctPredictions: 12,
      createdAt: new Date(now - 12 * 86400000).toISOString(),
    },
    {
      id: 'user-claire',
      username: 'claire_pitch',
      email: 'claire@krikbuzz.live',
      displayName: 'Claire Hughes',
      passwordHash: pw2.hash,
      passwordSalt: pw2.salt,
      avatarUrl: null,
      favoriteTeam: 'England',
      points: 1140,
      weeklyPoints: 240,
      totalPredictions: 18,
      correctPredictions: 11,
      createdAt: new Date(now - 10 * 86400000).toISOString(),
    },
  ];

  const chatMessages: ChatMessage[] = [
    {
      id: 'chat-1',
      roomId: 'demo',
      userId: 'user-aarav',
      username: 'aarav_stats',
      displayName: 'Aarav Mehta',
      avatarUrl: '/src/assets/images/avatar_fan_one_1798216978413.jpg',
      message: 'Kohli and Yadav rotating strike smoothly here. Crucial to keep wickets intact until the 17th.',
      moderatedBy: 'rules',
      flagged: false,
      createdAt: new Date(now - 240000).toISOString(),
    },
    {
      id: 'chat-2',
      roomId: 'demo',
      userId: 'user-liam',
      username: 'liam_mcg',
      displayName: 'Liam Turner',
      avatarUrl: '/src/assets/images/avatar_fan_three_1798216978395.jpg',
      message: 'Cummins and Hazlewood still have overs left at the MCG. One quick wicket flips the win probability.',
      moderatedBy: 'rules',
      flagged: false,
      createdAt: new Date(now - 150000).toISOString(),
    },
    {
      id: 'chat-3',
      roomId: 'demo',
      userId: 'user-maya',
      username: 'maya_analytics',
      displayName: 'Maya Chen',
      avatarUrl: '/src/assets/images/avatar_fan_two_1798216979841.jpg',
      message: 'India sits right above the DLS par score right now. Two boundaries in the next over would push them past 60%.',
      moderatedBy: 'rules',
      flagged: false,
      createdAt: new Date(now - 65000).toISOString(),
    },
  ];

  const predictions: PredictionEntry[] = [
    {
      id: 'pred-1',
      userId: 'user-aarav',
      username: 'aarav_stats',
      matchId: 'nz-pak-t20',
      market: 'match_winner',
      selection: 'nz',
      label: 'New Zealand to win',
      pointsWager: 100,
      targetOver: null,
      targetSeq: null,
      baselineWickets: null,
      status: 'won',
      pointsAwarded: 190,
      createdAt: new Date(now - 86400000).toISOString(),
      resolvedAt: new Date(now - 43200000).toISOString(),
    },
    {
      id: 'pred-2',
      userId: 'user-maya',
      username: 'maya_analytics',
      matchId: 'demo',
      market: 'match_winner',
      selection: 'ind',
      label: 'India to win',
      pointsWager: 100,
      targetOver: null,
      targetSeq: null,
      baselineWickets: null,
      status: 'pending',
      pointsAwarded: 0,
      createdAt: new Date(now - 1200000).toISOString(),
      resolvedAt: null,
    },
  ];

  return {
    version: 1,
    users,
    teams: TEAMS,
    players: PLAYERS,
    matches: [demo.match, ...secondary],
    balls: demo.balls,
    predictions,
    chatMessages,
  };
}

class PersistentStore {
  private data: DatabaseSchema;
  private saveTimer: NodeJS.Timeout | null = null;
  private ballKeys = new Set<string>();

  constructor() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    this.data = this.loadOrSeed();
    for (const b of this.data.balls) {
      this.ballKeys.add(`${b.matchId}:${b.seq}`);
    }
  }

  private loadOrSeed(): DatabaseSchema {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (parsed && Array.isArray(parsed.matches) && parsed.matches.some((m) => m.id === 'demo')) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read persisted database file, reseeding:', err);
    }
    const seeded = createSeedDatabase();
    this.flushImmediate(seeded);
    return seeded;
  }

  private flushImmediate(snapshot: DatabaseSchema = this.data): void {
    try {
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Database persistence write failed:', err);
    }
  }

  public scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushImmediate();
    }, 350);
  }

  public getTeams(): Team[] {
    return this.data.teams;
  }

  public getPlayers(teamId?: string): Player[] {
    return teamId ? this.data.players.filter((p) => p.teamId === teamId) : this.data.players;
  }

  public getMatches(): MatchRecord[] {
    return this.data.matches;
  }

  public getMatch(matchId: string): MatchRecord | undefined {
    return this.data.matches.find((m) => m.id === matchId);
  }

  public updateMatch(match: MatchRecord): void {
    const idx = this.data.matches.findIndex((m) => m.id === match.id);
    if (idx !== -1) {
      this.data.matches[idx] = match;
    } else {
      this.data.matches.push(match);
    }
    this.scheduleSave();
  }

  public getBalls(matchId: string, afterSeq = 0, limit = 120): BallEvent[] {
    return this.data.balls
      .filter((b) => b.matchId === matchId && b.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq)
      .slice(-limit);
  }

  public getAllBallsForMatch(matchId: string): BallEvent[] {
    return this.data.balls
      .filter((b) => b.matchId === matchId)
      .sort((a, b) => a.seq - b.seq);
  }

  /**
   * Idempotent ball append guarding unique (matchId, seq).
   */
  public insertBall(ball: BallEvent): boolean {
    const key = `${ball.matchId}:${ball.seq}`;
    if (this.ballKeys.has(key)) {
      return false;
    }
    this.ballKeys.add(key);
    this.data.balls.push(ball);
    // Bound historical ball log to keep file size fast over long-running loops
    const matchBalls = this.data.balls.filter((b) => b.matchId === ball.matchId);
    if (matchBalls.length > 400) {
      const oldest = matchBalls.sort((a, b) => a.seq - b.seq)[0];
      this.ballKeys.delete(`${oldest.matchId}:${oldest.seq}`);
      this.data.balls = this.data.balls.filter((b) => b.id !== oldest.id);
    }
    this.scheduleSave();
    return true;
  }

  public updateBallCommentary(ballId: string, text: string, aiEnhanced: boolean): BallEvent | null {
    const ball = this.data.balls.find((b) => b.id === ballId);
    if (!ball) return null;
    ball.commentary = text;
    ball.aiEnhanced = aiEnhanced;
    // Also reflect in match.recentBalls
    const match = this.getMatch(ball.matchId);
    if (match) {
      const rBall = match.recentBalls.find((b) => b.id === ballId);
      if (rBall) {
        rBall.commentary = text;
        rBall.aiEnhanced = aiEnhanced;
      }
    }
    this.scheduleSave();
    return ball;
  }

  public resetDemoMatch(): MatchRecord {
    const existing = this.getMatch('demo');
    const nextCycle = (existing?.cycleCount ?? 1) + 1;
    // Remove old demo balls so fresh sequence starts cleanly for the new cycle
    for (const b of this.data.balls) {
      if (b.matchId === 'demo') {
        this.ballKeys.delete(`${b.matchId}:${b.seq}`);
      }
    }
    this.data.balls = this.data.balls.filter((b) => b.matchId !== 'demo');

    const fresh = seedDemoMatch();
    fresh.match.cycleCount = nextCycle;
    for (const b of fresh.balls) {
      this.insertBall(b);
    }
    this.updateMatch(fresh.match);
    this.flushImmediate();
    return fresh.match;
  }

  // Users
  public getUserById(id: string): StoredUser | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  public getUserByEmailOrUsername(identifier: string): StoredUser | undefined {
    const clean = identifier.trim().toLowerCase();
    return this.data.users.find(
      (u) => u.email.toLowerCase() === clean || u.username.toLowerCase() === clean,
    );
  }

  public createUser(input: {
    username: string;
    email: string;
    displayName: string;
    password: string;
    favoriteTeam: string;
  }): StoredUser {
    const { hash, salt } = hashPassword(input.password);
    const user: StoredUser = {
      id: `user-${crypto.randomUUID().slice(0, 8)}`,
      username: input.username.trim(),
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      passwordHash: hash,
      passwordSalt: salt,
      avatarUrl: null,
      favoriteTeam: input.favoriteTeam.trim() || 'India',
      points: 500, // Starter prediction bankroll points
      weeklyPoints: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(user);
    this.scheduleSave();
    return user;
  }

  public updateUserProfile(
    userId: string,
    patch: { displayName?: string; favoriteTeam?: string; newPassword?: string },
  ): StoredUser | null {
    const user = this.getUserById(userId);
    if (!user) return null;
    if (patch.displayName) user.displayName = patch.displayName.trim();
    if (patch.favoriteTeam) user.favoriteTeam = patch.favoriteTeam.trim();
    if (patch.newPassword) {
      const { hash, salt } = hashPassword(patch.newPassword);
      user.passwordHash = hash;
      user.passwordSalt = salt;
    }
    this.scheduleSave();
    return user;
  }

  public toPublicUser(user: StoredUser): UserPublic {
    const sorted = [...this.data.users].sort((a, b) => b.points - a.points);
    const rank = sorted.findIndex((u) => u.id === user.id) + 1;
    const accuracy =
      user.totalPredictions > 0
        ? Math.round((user.correctPredictions / user.totalPredictions) * 1000) / 10
        : 0;
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      favoriteTeam: user.favoriteTeam,
      points: user.points,
      weeklyPoints: user.weeklyPoints,
      totalPredictions: user.totalPredictions,
      correctPredictions: user.correctPredictions,
      accuracy,
      rank: rank > 0 ? rank : this.data.users.length,
      createdAt: user.createdAt,
    };
  }

  public getLeaderboard(period: 'overall' | 'weekly', currentUserId?: string): LeaderboardEntry[] {
    const key = period === 'weekly' ? 'weeklyPoints' : 'points';
    return [...this.data.users]
      .sort((a, b) => b[key] - a[key] || b.correctPredictions - a.correctPredictions)
      .map((u, i) => ({
        rank: i + 1,
        userId: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        favoriteTeam: u.favoriteTeam,
        points: u[key],
        correctPredictions: u.correctPredictions,
        totalPredictions: u.totalPredictions,
        accuracy:
          u.totalPredictions > 0
            ? Math.round((u.correctPredictions / u.totalPredictions) * 1000) / 10
            : 0,
        isCurrentUser: Boolean(currentUserId && u.id === currentUserId),
      }));
  }

  // Predictions
  public getPredictions(filters?: { userId?: string; matchId?: string }): PredictionEntry[] {
    return this.data.predictions
      .filter((p) => {
        if (filters?.userId && p.userId !== filters.userId) return false;
        if (filters?.matchId && p.matchId !== filters.matchId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public createPrediction(entry: PredictionEntry): PredictionEntry {
    this.data.predictions.unshift(entry);
    const user = this.getUserById(entry.userId);
    if (user) {
      user.totalPredictions += 1;
    }
    this.scheduleSave();
    return entry;
  }

  public settlePredictionsForMatch(match: MatchRecord, latestBall: BallEvent): PredictionEntry[] {
    const resolved: PredictionEntry[] = [];
    const inn =
      match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];

    for (const pred of this.data.predictions) {
      if (pred.matchId !== match.id || pred.status !== 'pending') continue;

      let won: boolean | null = null;

      if (pred.market === 'match_winner' && match.status === 'completed') {
        const winnerIsA = match.resultText?.includes(match.teamA.name) ?? false;
        const winnerIsB = match.resultText?.includes(match.teamB.name) ?? false;
        if (winnerIsA || winnerIsB) {
          won =
            (pred.selection === match.teamA.id && winnerIsA) ||
            (pred.selection === match.teamB.id && winnerIsB);
        }
      } else if (pred.market === 'wicket_next_12' && pred.targetSeq !== null && pred.baselineWickets !== null) {
        if (inn.wickets > pred.baselineWickets) {
          won = pred.selection === 'yes';
        } else if (latestBall.seq >= pred.targetSeq || match.status === 'completed') {
          won = pred.selection === 'no';
        }
      } else if (pred.market === 'next_over_runs' && pred.targetOver !== null) {
        const completed = inn.completedOvers.find((o) => o.over === pred.targetOver);
        if (completed) {
          const runs = completed.runs;
          if (pred.selection === '0-6') won = runs <= 6;
          else if (pred.selection === '7-11') won = runs >= 7 && runs <= 11;
          else if (pred.selection === '12+') won = runs >= 12;
        }
      }

      if (won !== null) {
        pred.status = won ? 'won' : 'lost';
        pred.resolvedAt = new Date().toISOString();
        const multiplier = pred.market === 'next_over_runs' ? 2.4 : 1.9;
        pred.pointsAwarded = won ? Math.round(pred.pointsWager * multiplier) : 0;

        const user = this.getUserById(pred.userId);
        if (user && won) {
          user.points += pred.pointsAwarded;
          user.weeklyPoints += pred.pointsAwarded;
          user.correctPredictions += 1;
        }
        resolved.push(pred);
      }
    }

    if (resolved.length > 0) {
      this.scheduleSave();
    }
    return resolved;
  }

  // Chat
  public getChatMessages(roomId = 'demo', limit = 60): ChatMessage[] {
    return this.data.chatMessages
      .filter((m) => m.roomId === roomId)
      .slice(-limit);
  }

  public addChatMessage(msg: ChatMessage): ChatMessage {
    this.data.chatMessages.push(msg);
    if (this.data.chatMessages.length > 250) {
      this.data.chatMessages = this.data.chatMessages.slice(-250);
    }
    this.scheduleSave();
    return msg;
  }
}

export const db = new PersistentStore();
