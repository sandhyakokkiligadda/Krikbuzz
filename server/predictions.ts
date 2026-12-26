import type {
  BallEvent,
  InningsState,
  MatchPredictionAnalytics,
  MatchRecord,
  WinProbPoint,
} from '../shared/types.ts';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Simplified DLS-inspired resource curve estimating remaining batting resource
 * based on wickets in hand and overs remaining.
 */
function remainingResource(wicketsLost: number, ballsRemaining: number, totalBalls: number): number {
  const overRatio = clamp(ballsRemaining / Math.max(1, totalBalls), 0, 1);
  const wicketsInHand = clamp(10 - wicketsLost, 0, 10);
  // Concave wicket curve: losing early wickets hurts less than losing the last 3
  const wicketFactor = Math.pow(wicketsInHand / 10, 0.72);
  // Slightly superlinear over curve for white-ball acceleration potential
  const overFactor = Math.pow(overRatio, 0.85);
  return clamp(wicketFactor * overFactor, 0, 1);
}

/**
 * Computes transparent deterministic win probabilities, momentum, par score, and projected total.
 * Strictly uses stored match statistics — never fabricated AI numbers.
 */
export function computeMatchAnalytics(
  match: MatchRecord,
  allBalls: BallEvent[],
  previousHistory: WinProbPoint[] = [],
  existingExplanation?: { text: string; source: 'ai' | 'analytical'; updatedAt: string },
): MatchPredictionAnalytics {
  const totalBalls = match.totalOvers * 6;
  const activeInnings: InningsState =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];
  const firstInnings = match.innings[0];
  const isTeamABatting = activeInnings.battingTeamId === match.teamA.id;
  const isTeamAFirst = firstInnings.battingTeamId === match.teamA.id;

  const ballsBowled = activeInnings.legalBalls;
  const ballsRemaining = Math.max(0, totalBalls - ballsBowled);
  const wicketsInHand = Math.max(0, 10 - activeInnings.wickets);
  const crr = activeInnings.runRate;
  const rrr = activeInnings.requiredRunRate;

  // Compute momentum from last 18 deliveries of the current innings
  const recent = allBalls
    .filter((b) => b.inningsNumber === activeInnings.inningsNumber)
    .slice(-18);
  const recentRuns = recent.reduce((acc, b) => acc + b.totalRuns, 0);
  const recentWickets = recent.filter((b) => b.isWicket).length;
  const recentBoundaries = recent.filter((b) => b.category === 'boundary').length;
  const expectedRunPace = match.format === 'ODI' ? 5.6 : 8.4;
  const recentLegalBalls = Math.max(1, recent.filter((b) => b.isLegal).length);
  const recentRR = (recentRuns / recentLegalBalls) * 6;

  // Batting momentum delta (-100 to +100 relative to batting side)
  const rawBattingMomentum = (recentRR - expectedRunPace) * 10 + recentBoundaries * 5 - recentWickets * 22;
  const battingMomentum = clamp(Math.round(rawBattingMomentum), -100, 100);
  const teamAMomentum = isTeamABatting ? battingMomentum : -battingMomentum;

  // Par score & projected score
  const baseParRate = match.format === 'ODI' ? 5.6 : 8.6;
  const resourceUsed = 1 - remainingResource(activeInnings.wickets, ballsRemaining, totalBalls);
  let parScore: number;
  let projectedScore: number;

  if (activeInnings.inningsNumber === 2 && activeInnings.target !== null) {
    parScore = Math.round((activeInnings.target - 1) * resourceUsed);
    const dynamicPace = crr * 0.55 + recentRR * 0.45;
    const projectedRaw =
      activeInnings.runs +
      (ballsRemaining / 6) * clamp(dynamicPace * (0.65 + 0.35 * (wicketsInHand / 10)), 4, 14);
    projectedScore = Math.round(Math.min(activeInnings.target + 12, projectedRaw));
  } else {
    parScore = Math.round(baseParRate * match.totalOvers * resourceUsed);
    const resourceLeft = remainingResource(activeInnings.wickets, ballsRemaining, totalBalls);
    const expectedAccel = (baseParRate * 1.15) * (match.totalOvers) * resourceLeft * 0.92;
    projectedScore = Math.round(activeInnings.runs + expectedAccel * (ballsRemaining > 0 ? 1 : 0));
  }

  let battingWinProb = 50;
  let matchSituation = '';

  if (match.status === 'completed') {
    if (match.resultText?.includes(match.teamA.name)) {
      battingWinProb = isTeamABatting ? 100 : 0;
    } else if (match.resultText?.includes(match.teamB.name)) {
      battingWinProb = isTeamABatting ? 0 : 100;
    } else {
      battingWinProb = 50;
    }
    matchSituation = match.resultText ?? 'Match completed.';
  } else if (activeInnings.inningsNumber === 2 && activeInnings.target !== null) {
    const runsNeeded = Math.max(0, activeInnings.target - activeInnings.runs);
    if (runsNeeded === 0) {
      battingWinProb = 100;
      matchSituation = 'Target achieved.';
    } else if (wicketsInHand === 0 || ballsRemaining === 0) {
      battingWinProb = 0;
      matchSituation = 'Chase concluded short of the target.';
    } else {
      const reqRate = (runsNeeded / ballsRemaining) * 6;
      const diffFromPar = activeInnings.runs - parScore;
      const wicketBonus = (wicketsInHand - 5) * 0.24;
      const momentumBias = battingMomentum / 160;
      const ratePressure = (baseParRate + 0.4 - reqRate) * 0.46;
      const logit = ratePressure + wicketBonus + diffFromPar * 0.042 + momentumBias;
      battingWinProb = clamp(Math.round((1 / (1 + Math.exp(-logit))) * 100), 3, 97);

      const battingTeam = isTeamABatting ? match.teamA.name : match.teamB.name;
      if (reqRate > 12.5) {
        matchSituation = `High pressure chase: ${battingTeam} needs ${runsNeeded} off ${ballsRemaining} balls (RRR ${reqRate.toFixed(2)}).`;
      } else if (reqRate <= 7.5 && wicketsInHand >= 5) {
        matchSituation = `${battingTeam} controls the chase, needing ${runsNeeded} off ${ballsRemaining} balls with ${wicketsInHand} wickets in hand.`;
      } else if (wicketsInHand <= 3) {
        matchSituation = `Finely balanced at the death: ${battingTeam} needs ${runsNeeded} off ${ballsRemaining} balls with tail exposed.`;
      } else {
        matchSituation = `Competitive chase: ${battingTeam} requires ${runsNeeded} from ${ballsRemaining} balls (${wicketsInHand} wickets left).`;
      }
    }
  } else {
    // 1st innings win probability based on projected total vs par total
    const parTotal = baseParRate * match.totalOvers;
    const logit = (projectedScore - parTotal) * 0.048 + battingMomentum / 220;
    battingWinProb = clamp(Math.round((1 / (1 + Math.exp(-logit))) * 100), 15, 85);
    const battingTeam = isTeamABatting ? match.teamA.name : match.teamB.name;
    matchSituation = `First innings: ${battingTeam} projecting ${projectedScore} (par ~${Math.round(parTotal)}).`;
  }

  const teamAProb = isTeamABatting ? battingWinProb : 100 - battingWinProb;
  const teamBProb = 100 - teamAProb;

  const momentumAbs = Math.abs(teamAMomentum);
  const momentumLabel =
    momentumAbs < 12
      ? 'Balanced contest'
      : teamAMomentum > 0
        ? momentumAbs > 40
          ? `${match.teamA.shortCode} surging`
          : `${match.teamA.shortCode} edging ahead`
        : momentumAbs > 40
          ? `${match.teamB.shortCode} surging`
          : `${match.teamB.shortCode} edging ahead`;

  // Update history array (max 36 recent points to keep chart crisp)
  const history = [...previousHistory];
  const lastBall = allBalls[allBalls.length - 1];
  const lastSeq = lastBall ? lastBall.seq : match.lastSeq;
  const lastPoint = history[history.length - 1];
  if (!lastPoint || lastPoint.seq !== lastSeq) {
    history.push({
      seq: lastSeq,
      overLabel: activeInnings.overs,
      teamAProb,
      teamBProb,
      event: lastBall?.isWicket
        ? `W: ${lastBall.dismissedBatterName ?? 'Wicket'}`
        : lastBall && lastBall.runsOffBat >= 4
          ? `${lastBall.runsOffBat} runs`
          : undefined,
    });
  }
  while (history.length > 40) {
    history.shift();
  }

  // Build over-by-over scoring progression (Worm + Run Rate)
  const maxOvers = Math.max(
    match.innings[0].completedOvers.length + (match.innings[0].legalBalls % 6 > 0 ? 1 : 0),
    match.innings[1]
      ? match.innings[1].completedOvers.length + (match.innings[1].legalBalls % 6 > 0 ? 1 : 0)
      : 0,
    1,
  );
  const scoringProgression: MatchPredictionAnalytics['scoringProgression'] = [];
  for (let over = 1; over <= Math.min(match.totalOvers, maxOvers); over += 1) {
    const inn1Over = match.innings[0].completedOvers.find((o) => o.over === over);
    const inn2Over = match.innings[1]?.completedOvers.find((o) => o.over === over);

    const inn1Runs =
      inn1Over?.cumulativeRuns ??
      (over === match.innings[0].completedOvers.length + 1 && match.innings[0].legalBalls % 6 > 0
        ? match.innings[0].runs
        : null);
    const inn1RR =
      inn1Over?.runRate ??
      (over === match.innings[0].completedOvers.length + 1 && match.innings[0].legalBalls % 6 > 0
        ? round1(match.innings[0].runRate)
        : null);

    const inn2Runs =
      inn2Over?.cumulativeRuns ??
      (match.innings[1] &&
      over === match.innings[1].completedOvers.length + 1 &&
      match.innings[1].legalBalls % 6 > 0
        ? match.innings[1].runs
        : null);
    const inn2RR =
      inn2Over?.runRate ??
      (match.innings[1] &&
      over === match.innings[1].completedOvers.length + 1 &&
      match.innings[1].legalBalls % 6 > 0
        ? round1(match.innings[1].runRate)
        : null);

    scoringProgression.push({
      over,
      teamA: isTeamAFirst ? inn1Runs : inn2Runs,
      teamB: isTeamAFirst ? inn2Runs : inn1Runs,
      teamARR: isTeamAFirst ? inn1RR : inn2RR,
      teamBRR: isTeamAFirst ? inn2RR : inn1RR,
    });
  }

  const defaultExplanation =
    activeInnings.inningsNumber === 2 && activeInnings.target !== null
      ? `${match.teamA.name} (${teamAProb}%) vs ${match.teamB.name} (${teamBProb}%) based on ${activeInnings.runs}/${activeInnings.wickets} in ${activeInnings.overs} overs, par score ${parScore}, required rate ${rrr !== null ? rrr.toFixed(2) : '—'}, and recent scoring rate of ${recentRR.toFixed(2)} runs/over.`
      : `${match.teamA.name} (${teamAProb}%) vs ${match.teamB.name} (${teamBProb}%) calculated from current scoring rate ${crr.toFixed(2)}, ${wicketsInHand} wickets in hand, and a projected total of ${projectedScore}.`;

  return {
    matchId: match.id,
    teamAProb,
    teamBProb,
    momentum: teamAMomentum,
    momentumLabel,
    projectedScore,
    currentRunRate: round1(crr),
    requiredRunRate: rrr !== null ? round1(rrr) : null,
    parScore,
    matchSituation,
    explanation: existingExplanation?.text ?? defaultExplanation,
    explanationSource: existingExplanation?.source ?? 'analytical',
    updatedAt: new Date().toISOString(),
    winProbHistory: history,
    scoringProgression,
    modelDisclaimer: 'Estimated probability derived from live resource & run-rate modeling, not a guaranteed outcome.',
  };
}

export function buildMatchInsightSummary(match: MatchRecord): string {
  const inn =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];
  const battingTeam = inn.battingTeamId === match.teamA.id ? match.teamA.name : match.teamB.name;
  const bowlingTeam = inn.bowlingTeamId === match.teamA.id ? match.teamA.name : match.teamB.name;
  const topBatter = [...inn.battingCard].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...inn.bowlingCard].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];

  if (match.status === 'completed') {
    return `${match.resultText ?? 'Match completed.'} ${topBatter ? `${topBatter.name} led with ${topBatter.runs} (${topBatter.balls})` : ''}${topBowler ? ` while ${topBowler.name} returned ${topBowler.wickets}/${topBowler.runs}.` : '.'}`;
  }

  if (inn.inningsNumber === 2 && inn.target !== null) {
    const runsNeeded = Math.max(0, inn.target - inn.runs);
    const ballsLeft = Math.max(0, match.totalOvers * 6 - inn.legalBalls);
    const rrr = inn.requiredRunRate ?? 0;
    const paceNote =
      inn.runRate >= rrr
        ? `${battingTeam} is ahead of the required pace at ${inn.runRate.toFixed(2)} rpo`
        : `${battingTeam} trails the required rate (${rrr.toFixed(2)} rpo) and needs to lift the tempo`;
    return `${paceNote}, needing ${runsNeeded} off ${ballsLeft} balls. ${topBatter ? `${topBatter.name} (${topBatter.runs}* off ${topBatter.balls})` : 'The crease pair'} anchors the chase against ${bowlingTeam}.`;
  }

  return `${battingTeam} stands at ${inn.runs}/${inn.wickets} after ${inn.overs} overs (RR ${inn.runRate.toFixed(2)}), projecting ${match.analytics.projectedScore}. ${topBatter ? `${topBatter.name} leads with ${topBatter.runs} off ${topBatter.balls}.` : ''}`;
}
