export type MatchFormat = 'T20I' | 'ODI' | 'T20';
export type MatchStatus = 'live' | 'innings_break' | 'completed' | 'upcoming';
export type ExtraType = 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye';
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped';
export type BallCategory = 'dot' | 'run' | 'boundary' | 'wicket' | 'extra';

export interface Team {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  flagCode: 'IN' | 'AU' | 'EN' | 'ZA' | 'NZ' | 'PK';
}

export interface Player {
  id: string;
  teamId: string;
  name: string;
  shortName: string;
  role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';
}

export interface BattingLine {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string | null;
  isOut: boolean;
  isOnStrike: boolean;
  isNonStrike: boolean;
}

export interface BowlingLine {
  playerId: string;
  name: string;
  overs: string;
  legalBalls: number;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  isCurrent: boolean;
}

export interface InningsState {
  inningsNumber: 1 | 2;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
  runRate: number;
  target: number | null;
  requiredRunRate: number | null;
  partnershipRuns: number;
  partnershipBalls: number;
  strikerId: string;
  nonStrikerId: string;
  currentBowlerId: string;
  previousBowlerId: string | null;
  freeHit: boolean;
  nextBatterIndex: number;
  battingOrderIds: string[];
  bowlingOrderIds: string[];
  battingCard: BattingLine[];
  bowlingCard: BowlingLine[];
  completedOvers: Array<{
    over: number;
    runs: number;
    wickets: number;
    cumulativeRuns: number;
    runRate: number;
  }>;
  fallOfWickets: Array<{
    wicketNumber: number;
    runs: number;
    overs: string;
    playerName: string;
  }>;
}

export interface BallEvent {
  id: string;
  matchId: string;
  seq: number;
  inningsNumber: 1 | 2;
  overNumber: number;
  ballInOver: number;
  overLabel: string;
  batterId: string;
  batterName: string;
  bowlerId: string;
  bowlerName: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  dismissedBatterName: string | null;
  outcomeCode: string;
  category: BallCategory;
  commentary: string;
  aiEnhanced: boolean;
  scoreSnapshot: string;
  timestamp: string;
}

export interface WinProbPoint {
  seq: number;
  overLabel: string;
  teamAProb: number;
  teamBProb: number;
  event?: string;
}

export interface MatchPredictionAnalytics {
  matchId: string;
  teamAProb: number;
  teamBProb: number;
  momentum: number; // -100 (Team B) to +100 (Team A)
  momentumLabel: string;
  projectedScore: number;
  currentRunRate: number;
  requiredRunRate: number | null;
  parScore: number;
  matchSituation: string;
  explanation: string;
  explanationSource: 'ai' | 'analytical';
  updatedAt: string;
  winProbHistory: WinProbPoint[];
  scoringProgression: Array<{
    over: number;
    teamA: number | null;
    teamB: number | null;
    teamARR: number | null;
    teamBRR: number | null;
  }>;
  modelDisclaimer: string;
}

export interface MatchRecord {
  id: string;
  title: string;
  tournament: string;
  format: MatchFormat;
  totalOvers: number;
  venue: string;
  city: string;
  toss: string;
  status: MatchStatus;
  resultText: string | null;
  teamA: Team;
  teamB: Team;
  currentInningsNumber: 1 | 2;
  innings: [InningsState] | [InningsState, InningsState];
  lastSeq: number;
  recentBalls: BallEvent[];
  cycleCount: number;
  aiInsight: {
    summary: string;
    source: 'ai' | 'analytical';
    updatedAt: string;
  };
  analytics: MatchPredictionAnalytics;
  startedAt: string;
  updatedAt: string;
}

export interface UserPublic {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  favoriteTeam: string;
  points: number;
  weeklyPoints: number;
  totalPredictions: number;
  correctPredictions: number;
  accuracy: number;
  rank: number;
  createdAt: string;
}

export interface PredictionEntry {
  id: string;
  userId: string;
  username: string;
  matchId: string;
  market: 'match_winner' | 'next_over_runs' | 'wicket_next_12';
  selection: string;
  label: string;
  pointsWager: number;
  targetOver: number | null;
  targetSeq: number | null;
  baselineWickets: number | null;
  status: 'pending' | 'won' | 'lost';
  pointsAwarded: number;
  createdAt: string;
  resolvedAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  favoriteTeam: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
  isCurrentUser: boolean;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  message: string;
  moderatedBy: 'gemini' | 'rules';
  flagged: boolean;
  createdAt: string;
}

export interface AskMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  error?: boolean;
}

export interface WsServerPayload {
  type:
    | 'connected'
    | 'ball:new'
    | 'match:update'
    | 'match:reset'
    | 'commentary:updated'
    | 'chat:message'
    | 'presence'
    | 'prediction:resolved'
    | 'pong'
    | 'error';
  matchId?: string;
  ball?: BallEvent;
  match?: MatchRecord;
  chatMessage?: ChatMessage;
  onlineCount?: number;
  missedBalls?: BallEvent[];
  commentary?: { ballId: string; seq: number; text: string };
  prediction?: PredictionEntry;
  message?: string;
}
