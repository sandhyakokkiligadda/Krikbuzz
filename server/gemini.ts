import { GoogleGenAI } from '@google/genai';
import type { AskMessage, BallEvent, MatchPredictionAnalytics, MatchRecord } from '../shared/types.ts';

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      maxRetries: 1,
    } as ConstructorParameters<typeof GoogleGenAI>[0]);
  }
  return cachedClient;
}

const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-helium';

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  if (status === 429 || raw.includes('429') || raw.toLowerCase().includes('rate limit') || raw.toLowerCase().includes('quota')) {
    return 'Gemini API daily rate limit reached on the current key. Please wait a bit or select a billing-enabled API key in Settings > Secrets.';
  }
  if (status === 403 || status === 401 || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return 'The configured Gemini API key was rejected. Please check it in Settings > Secrets.';
  }
  if (raw.toLowerCase().includes('timed out')) {
    return 'The AI assistant took too long to respond. Please try asking again.';
  }
  return raw || 'Unable to reach Gemini right now.';
}

async function runInteractionWithFallback(
  ai: GoogleGenAI,
  params: {
    system_instruction: string;
    input: string;
    thinking_level?: 'minimal' | 'low' | 'medium' | 'high';
  },
  timeoutMs: number,
  label: string,
): Promise<string | undefined> {
  const models = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown;
  for (const model of models) {
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          system_instruction: params.system_instruction,
          input: params.input,
          generation_config: { thinking_level: params.thinking_level ?? 'minimal' },
          store: false,
        }),
        timeoutMs,
        label,
      );
      return interaction.output_text?.trim();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthErr = msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403');
      if (isAuthErr) break;
      console.warn(`${label} failed on ${model}:`, msg);
    }
  }
  throw lastErr;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function buildGroundedMatchContext(match: MatchRecord, recentBalls: BallEvent[]): string {
  const inn1 = match.innings[0];
  const inn2 = match.innings[1];
  const active = match.currentInningsNumber === 2 && inn2 ? inn2 : inn1;
  const team1 = inn1.battingTeamId === match.teamA.id ? match.teamA : match.teamB;
  const team2 = inn2 ? (inn2.battingTeamId === match.teamA.id ? match.teamA : match.teamB) : null;

  const lines: string[] = [
    `MATCH: ${match.title} (${match.format})`,
    `TOURNAMENT: ${match.tournament}`,
    `VENUE: ${match.venue}, ${match.city}`,
    `TOSS: ${match.toss}`,
    `STATUS: ${match.status}${match.resultText ? ` — ${match.resultText}` : ''}`,
    `INNINGS 1 (${team1.name}): ${inn1.runs}/${inn1.wickets} in ${inn1.overs} overs (RR ${inn1.runRate.toFixed(2)}, Extras ${inn1.extras.total})`,
  ];

  if (inn2 && team2) {
    const runsNeeded = inn2.target !== null ? Math.max(0, inn2.target - inn2.runs) : null;
    const ballsLeft = Math.max(0, match.totalOvers * 6 - inn2.legalBalls);
    lines.push(
      `INNINGS 2 (${team2.name}): ${inn2.runs}/${inn2.wickets} in ${inn2.overs} overs (RR ${inn2.runRate.toFixed(2)}, Target ${inn2.target ?? 'N/A'}, RRR ${inn2.requiredRunRate?.toFixed(2) ?? 'N/A'}, Extras ${inn2.extras.total})`,
    );
    if (runsNeeded !== null && match.status === 'live') {
      lines.push(`CHASE REQUIREMENT: ${team2.name} needs ${runsNeeded} runs off ${ballsLeft} legal balls.`);
    }
  }

  lines.push(`CURRENT PARTNERSHIP: ${active.partnershipRuns} runs off ${active.partnershipBalls} balls.`);
  lines.push(
    `WIN PROBABILITY MODEL (ESTIMATE): ${match.teamA.name} ${match.analytics.teamAProb}%, ${match.teamB.name} ${match.analytics.teamBProb}%. Projected Score: ${match.analytics.projectedScore}. Par Score: ${match.analytics.parScore}. Momentum: ${match.analytics.momentumLabel}.`,
  );

  lines.push('\nCURRENT INNINGS BATTING SCORECARD:');
  for (const b of active.battingCard) {
    const mark = b.isOnStrike ? ' (on strike)' : b.isNonStrike ? ' (non-strike)' : '';
    const status = b.isOut ? b.dismissal ?? 'out' : 'not out';
    lines.push(`- ${b.name}${mark}: ${b.runs} (${b.balls}b, ${b.fours}x4, ${b.sixes}x6, SR ${b.strikeRate.toFixed(1)}) — ${status}`);
  }

  lines.push('\nCURRENT INNINGS BOWLING SCORECARD:');
  for (const bw of active.bowlingCard) {
    const cur = bw.isCurrent ? ' (current bowler)' : '';
    lines.push(`- ${bw.name}${cur}: ${bw.overs} ov, ${bw.maidens}m, ${bw.runs}r, ${bw.wickets}w (Econ ${bw.economy.toFixed(2)})`);
  }

  if (inn1 !== active) {
    lines.push('\nFIRST INNINGS TOP BATTERS:');
    for (const b of [...inn1.battingCard].sort((a, b) => b.runs - a.runs).slice(0, 4)) {
      lines.push(`- ${b.name}: ${b.runs} (${b.balls}b, ${b.fours}x4, ${b.sixes}x6)`);
    }
    lines.push('FIRST INNINGS TOP BOWLERS:');
    for (const bw of [...inn1.bowlingCard].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs).slice(0, 4)) {
      lines.push(`- ${bw.name}: ${bw.wickets}/${bw.runs} in ${bw.overs} ov`);
    }
  }

  if (recentBalls.length > 0) {
    lines.push('\nRECENT DELIVERIES:');
    for (const ball of recentBalls.slice(-8)) {
      lines.push(`- ${ball.overLabel}: [${ball.outcomeCode}] ${ball.batterName} vs ${ball.bowlerName} — ${ball.commentary} (Score: ${ball.scoreSnapshot})`);
    }
  }

  return lines.join('\n');
}

export async function generateMatchInsight(match: MatchRecord, recentBalls: BallEvent[]): Promise<{
  summary: string;
  source: 'ai' | 'analytical';
}> {
  const ai = getClient();
  if (!ai) {
    return {
      summary: match.aiInsight.summary,
      source: 'analytical',
    };
  }

  try {
    const context = buildGroundedMatchContext(match, recentBalls);
    const text = await runInteractionWithFallback(
      ai,
      {
        system_instruction:
          'You are a concise, sharp international cricket broadcast analyst. Write exactly 2 crisp sentences summarizing the current match momentum and tactical turning point using ONLY the provided data. Never invent stats or future outcomes.',
        input: context,
        thinking_level: 'minimal',
      },
      10000,
      'Match insight',
    );
    if (text) {
      return { summary: text, source: 'ai' };
    }
  } catch (err) {
    console.warn('Gemini match insight unavailable, keeping analytical summary:', err instanceof Error ? err.message : err);
  }
  return { summary: match.aiInsight.summary, source: 'analytical' };
}

export async function generatePredictionExplanation(
  match: MatchRecord,
  analytics: MatchPredictionAnalytics,
  recentBalls: BallEvent[],
): Promise<{ explanation: string; source: 'ai' | 'analytical' }> {
  const ai = getClient();
  if (!ai) {
    return { explanation: analytics.explanation, source: 'analytical' };
  }

  try {
    const context = buildGroundedMatchContext(match, recentBalls);
    const text = await runInteractionWithFallback(
      ai,
      {
        system_instruction:
          'You are a sports data analyst explaining a mathematical win-probability estimate. Use the EXACT probabilities provided. Write 2-3 clear sentences explaining why the numbers lean this way (wickets in hand, required rate, par score, recent over momentum). State clearly it is an estimate.',
        input: context,
        thinking_level: 'minimal',
      },
      10000,
      'Prediction explanation',
    );
    if (text) {
      return { explanation: text, source: 'ai' };
    }
  } catch (err) {
    console.warn('Gemini prediction explanation unavailable:', err instanceof Error ? err.message : err);
  }
  return { explanation: analytics.explanation, source: 'analytical' };
}

export async function generateBallCommentary(
  match: MatchRecord,
  ball: BallEvent,
): Promise<string | null> {
  const ai = getClient();
  if (!ai) return null;

  try {
    const prompt = `Match: ${match.title} (${match.format}). Ball ${ball.overLabel}: ${ball.bowlerName} to ${ball.batterName}. Outcome: ${ball.outcomeCode} (${ball.isWicket ? `WICKET ${ball.wicketType} - ${ball.dismissedBatterName}` : `${ball.totalRuns} runs, extra: ${ball.extraType}`}). Updated score: ${ball.scoreSnapshot}. Write one punchy cricket commentary sentence (max 22 words).`;
    const interaction = await withTimeout(
      ai.interactions.create({
        model: PRIMARY_MODEL,
        system_instruction:
          'You are a live cricket ball-by-ball commentator. Write vivid, accurate one-sentence commentary without inventing fielders not mentioned.',
        input: prompt,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      6000,
      'Ball commentary',
    );
    return interaction.output_text?.trim() || null;
  } catch {
    return null;
  }
}

const BLOCKED_TERMS = [
  'slur',
  'kill yourself',
  'kys',
  'scam link',
  'free crypto',
  'bit.ly/',
  't.me/',
  'hate speech',
  'stupid idiot',
];

function ruleBasedModeration(text: string): { allowed: boolean; reason: string } {
  const trimmed = text.trim();
  if (trimmed.length < 2) return { allowed: false, reason: 'Message is too short.' };
  if (trimmed.length > 400) return { allowed: false, reason: 'Message exceeds the 400-character limit.' };
  const lower = trimmed.toLowerCase();
  for (const term of BLOCKED_TERMS) {
    if (lower.includes(term)) {
      return { allowed: false, reason: 'Message violates community guidelines.' };
    }
  }
  const capsLetters = trimmed.replace(/[^A-Za-z]/g, '');
  if (capsLetters.length > 20 && capsLetters === capsLetters.toUpperCase()) {
    return { allowed: false, reason: 'Please avoid posting messages entirely in uppercase.' };
  }
  return { allowed: true, reason: '' };
}

export async function moderateChatMessage(
  text: string,
  username: string,
): Promise<{ allowed: boolean; reason: string; moderatedBy: 'gemini' | 'rules' }> {
  const localCheck = ruleBasedModeration(text);
  if (!localCheck.allowed) {
    return { ...localCheck, moderatedBy: 'rules' };
  }

  const ai = getClient();
  if (!ai) {
    return { allowed: true, reason: '', moderatedBy: 'rules' };
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: PRIMARY_MODEL,
        system_instruction:
          'You moderate a live sports fan chat room. Allow spirited friendly cricket banter, team cheering, and tactical discussion. Block harassment, hate speech, profanity, spam/links, threats, or personal attacks.',
        input: `User "${username}" sent: "${text}"`,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              allowed: { type: 'boolean' },
              reason: { type: 'string' },
            },
            required: ['allowed', 'reason'],
          },
        },
        store: false,
      }),
      5000,
      'Chat moderation',
    );
    const raw = interaction.output_text?.trim();
    if (raw) {
      const parsed = JSON.parse(raw) as { allowed: boolean; reason?: string };
      return {
        allowed: Boolean(parsed.allowed),
        reason: parsed.reason || 'Message flagged by moderation.',
        moderatedBy: 'gemini',
      };
    }
  } catch (err) {
    console.warn('Gemini moderation fallback to rules:', err instanceof Error ? err.message : err);
  }
  return { allowed: true, reason: '', moderatedBy: 'rules' };
}

export async function askTheMatch(
  match: MatchRecord,
  recentBalls: BallEvent[],
  question: string,
  history: AskMessage[],
  allMatches: MatchRecord[] = [],
): Promise<string> {
  const ai = getClient();
  if (!ai) {
    throw new Error('Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable Ask the Match.');
  }

  const context = buildGroundedMatchContext(match, recentBalls);
  const scheduleSummary =
    allMatches.length > 0
      ? [
          'ALL MATCHES IN KRIKBUZZ LIVE TODAY:',
          ...allMatches.map((m) => {
            const active = m.currentInningsNumber === 2 && m.innings[1] ? m.innings[1] : m.innings[0];
            return `- ${m.title} (${m.format}, ${m.venue}): status=${m.status}, score=${active.runs}/${active.wickets} (${active.overs} ov)${m.resultText ? `, result="${m.resultText}"` : ''}`;
          }),
        ].join('\n')
      : '';

  const recentHistory = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Fan' : 'Analyst'}: ${m.content}`)
    .join('\n');

  const prompt = [
    scheduleSummary,
    'CURRENT LIVE MATCH SNAPSHOT (Authoritative Source of Truth):',
    context,
    recentHistory ? `\nCONVERSATION HISTORY:\n${recentHistory}` : '',
    `\nFAN QUESTION: ${question}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const text = await runInteractionWithFallback(
      ai,
      {
        system_instruction:
          'You are "Ask the Match", the intelligent cricket analyst inside Krikbuzz Live. Answer concisely, accurately, and naturally using ONLY the match data provided in the snapshot and schedule list. Cite exact figures (runs, balls, overs, SR, economy, win probability estimates). If asked who will win, share the current win-probability estimate clearly as an estimate rather than a guaranteed winner. If a requested stat is not in the snapshot, say so clearly—never fabricate statistics, dismissals, or future results. Format cleanly in short plain-text paragraphs.',
        input: prompt,
        thinking_level: 'minimal',
      },
      12000,
      'Ask the Match',
    );

    if (!text) {
      throw new Error('No response was returned from Gemini for this question.');
    }
    return text;
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}
