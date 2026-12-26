import type { BallCategory, BallEvent, ExtraType, InningsState, MatchRecord, WicketType } from '../shared/types.ts';
import { buildMatchInsightSummary, computeMatchAnalytics } from './predictions.ts';
import { calcRunRate, createInitialInnings, db, formatOvers } from './store.ts';
import { wsHub } from './ws.ts';

const SIM_INTERVAL_MS = Math.max(2000, Number(process.env.SIMULATOR_INTERVAL_MS || '3000'));

interface DeliveryOutcome {
  runsOffBat: number;
  extraRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  outcomeCode: string;
  category: BallCategory;
}

function pickDelivery(inn: InningsState, totalOvers: number): DeliveryOutcome {
  const r = Math.random();
  const isDeath = inn.legalBalls >= (totalOvers - 4) * 6;
  const wicketBase = inn.freeHit ? 0.0 : isDeath ? 0.085 : 0.055;

  if (r < wicketBase) {
    const types: WicketType[] = ['caught', 'bowled', 'lbw', 'caught', 'run_out', 'stumped'];
    const wicketType = types[Math.floor(Math.random() * types.length)];
    return {
      runsOffBat: 0,
      extraRuns: 0,
      extraType: 'none',
      isLegal: true,
      isWicket: true,
      wicketType,
      outcomeCode: 'W',
      category: 'wicket',
    };
  }

  // Extras (~6.5%)
  if (r < wicketBase + 0.032) {
    return {
      runsOffBat: 0,
      extraRuns: 1,
      extraType: 'wide',
      isLegal: false,
      isWicket: false,
      wicketType: null,
      outcomeCode: 'Wd',
      category: 'extra',
    };
  }
  if (r < wicketBase + 0.044) {
    const bonus = Math.random() < 0.3 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return {
      runsOffBat: bonus,
      extraRuns: 1,
      extraType: 'no_ball',
      isLegal: false,
      isWicket: false,
      wicketType: null,
      outcomeCode: bonus > 0 ? `${bonus}nb` : 'Nb',
      category: 'extra',
    };
  }
  if (r < wicketBase + 0.062) {
    const extraType: ExtraType = Math.random() < 0.5 ? 'leg_bye' : 'bye';
    const extraRuns = Math.random() < 0.8 ? 1 : 2;
    return {
      runsOffBat: 0,
      extraRuns,
      extraType,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      outcomeCode: `${extraRuns}${extraType === 'leg_bye' ? 'lb' : 'b'}`,
      category: 'extra',
    };
  }

  // Normal legal scoring outcomes
  const roll = Math.random();
  const sixThresh = isDeath ? 0.14 : 0.08;
  const fourThresh = sixThresh + (isDeath ? 0.17 : 0.13);
  const twoThresh = fourThresh + 0.14;
  const singleThresh = twoThresh + 0.34;
  const threeThresh = singleThresh + 0.025;

  if (roll < sixThresh) {
    return {
      runsOffBat: 6, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, outcomeCode: '6', category: 'boundary',
    };
  }
  if (roll < fourThresh) {
    return {
      runsOffBat: 4, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, outcomeCode: '4', category: 'boundary',
    };
  }
  if (roll < twoThresh) {
    return {
      runsOffBat: 2, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, outcomeCode: '2', category: 'run',
    };
  }
  if (roll < singleThresh) {
    return {
      runsOffBat: 1, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, outcomeCode: '1', category: 'run',
    };
  }
  if (roll < threeThresh) {
    return {
      runsOffBat: 3, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
      wicketType: null, outcomeCode: '3', category: 'run',
    };
  }
  return {
    runsOffBat: 0, extraRuns: 0, extraType: 'none', isLegal: true, isWicket: false,
    wicketType: null, outcomeCode: '0', category: 'dot',
  };
}

function buildFallbackCommentary(
  batter: string,
  bowler: string,
  outcome: DeliveryOutcome,
  freeHit: boolean,
): string {
  const shortBatter = batter.split(' ').slice(-1)[0];
  const shortBowler = bowler.split(' ').slice(-1)[0];

  if (outcome.isWicket) {
    switch (outcome.wicketType) {
      case 'bowled':
        return `Timber! ${shortBowler} crashes through ${shortBatter}'s defense and flattens off stump!`;
      case 'lbw':
        return `Huge appeal and up goes the finger! ${shortBatter} trapped right in front by ${shortBowler}.`;
      case 'stumped':
        return `Beaten in the flight! Quick glovework completes a sharp stumping to remove ${shortBatter}.`;
      case 'run_out':
        return `Direct hit! Mix-up in the middle and ${shortBatter} is well short of the crease.`;
      default:
        return `In the air and taken! ${shortBowler} breaks through as ${shortBatter} departs.`;
    }
  }
  if (outcome.extraType === 'wide') {
    return `${shortBowler} drifts down the leg side, called wide by the umpire.`;
  }
  if (outcome.extraType === 'no_ball') {
    return `Overstepped by ${shortBowler}! No-ball called${outcome.runsOffBat > 0 ? ` and ${outcome.runsOffBat} off the bat` : ''} — free hit coming up.`;
  }
  if (outcome.extraType === 'leg_bye' || outcome.extraType === 'bye') {
    return `Beats the bat and sneaks away for ${outcome.extraRuns} ${outcome.extraType === 'leg_bye' ? 'leg bye' : 'bye'}${outcome.extraRuns > 1 ? 's' : ''}.`;
  }
  if (outcome.runsOffBat === 6) {
    const lines = [
      `Launched deep into the second tier! ${shortBatter} clears the rope cleanly off ${shortBowler}.`,
      `Maximum! ${shortBatter} gets right underneath it and deposits ${shortBowler} over long-on.`,
      `Massive strike from ${shortBatter}${freeHit ? ' on the free hit' : ''}! Crowd at the MCG erupts.`,
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (outcome.runsOffBat === 4) {
    const lines = [
      `Cracked through the covers! ${shortBatter} finds the gap with precision for four.`,
      `Crunched past point — blistering timing from ${shortBatter} off ${shortBowler}.`,
      `Flicked effortlessly off the pads and racing to the fine-leg boundary for four.`,
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (outcome.runsOffBat === 3) {
    return `Driven into the wide outfield gap; sharp running earns ${shortBatter} three runs.`;
  }
  if (outcome.runsOffBat === 2) {
    return `Tucked into space on the leg side, comfortable brace back to the striker's end.`;
  }
  if (outcome.runsOffBat === 1) {
    return `Rotated calmly into the gap for a quick single to keep the scoreboard ticking.`;
  }
  return `Hard length from ${shortBowler}, ${shortBatter} defends watchfully for a dot ball.`;
}

function getOrAddBatterLine(inn: InningsState, playerId: string) {
  let line = inn.battingCard.find((b) => b.playerId === playerId);
  if (!line) {
    const player = db.getPlayers().find((p) => p.id === playerId);
    line = {
      playerId,
      name: player?.name ?? 'Batter',
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      dismissal: null,
      isOut: false,
      isOnStrike: false,
      isNonStrike: false,
    };
    inn.battingCard.push(line);
  }
  return line;
}

function getOrAddBowlerLine(inn: InningsState, playerId: string) {
  let line = inn.bowlingCard.find((b) => b.playerId === playerId);
  if (!line) {
    const player = db.getPlayers().find((p) => p.id === playerId);
    line = {
      playerId,
      name: player?.name ?? 'Bowler',
      overs: '0.0',
      legalBalls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
      isCurrent: true,
    };
    inn.bowlingCard.push(line);
  }
  return line;
}

class LiveCricketSimulator {
  private timer: NodeJS.Timeout | null = null;
  private resetCountdown = 0;
  private currentOverRuns = 0;
  private currentOverWickets = 0;
  private isRunning = false;

  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log(`Live cricket simulator started for match "demo" (${SIM_INTERVAL_MS}ms interval).`);
    this.timer = setInterval(() => {
      this.tick().catch((err) => console.error('Simulator tick error:', err));
    }, SIM_INTERVAL_MS);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
  }

  private async tick(): Promise<void> {
    const match = db.getMatch('demo');
    if (!match) return;

    // Handle post-match celebration pause before automatically looping a new live match
    if (match.status === 'completed') {
      this.resetCountdown += 1;
      if (this.resetCountdown >= 4) {
        this.resetCountdown = 0;
        this.currentOverRuns = 0;
        this.currentOverWickets = 0;
        const fresh = db.resetDemoMatch();
        wsHub.broadcastMatchReset('demo', fresh);
      }
      return;
    }

    // Handle innings break pause
    if (match.status === 'innings_break') {
      this.resetCountdown += 1;
      if (this.resetCountdown >= 3) {
        this.resetCountdown = 0;
        this.currentOverRuns = 0;
        this.currentOverWickets = 0;
        const firstInn = match.innings[0];
        const target = firstInn.runs + 1;
        const inn2 = createInitialInnings(
          2,
          firstInn.bowlingTeamId,
          firstInn.battingTeamId,
          db.getPlayers(),
          target,
        );
        match.innings = [firstInn, inn2];
        match.currentInningsNumber = 2;
        match.status = 'live';
        match.updatedAt = new Date().toISOString();
        const allBalls = db.getAllBallsForMatch('demo');
        match.analytics = computeMatchAnalytics(match, allBalls, match.analytics.winProbHistory);
        match.aiInsight = {
          summary: buildMatchInsightSummary(match),
          source: 'analytical',
          updatedAt: new Date().toISOString(),
        };
        db.updateMatch(match);
        wsHub.broadcastMatchReset('demo', match);
      }
      return;
    }

    const activeInnings =
      match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];

    const outcome = pickDelivery(activeInnings, match.totalOvers);
    const batter = getOrAddBatterLine(activeInnings, activeInnings.strikerId);
    const bowler = getOrAddBowlerLine(activeInnings, activeInnings.currentBowlerId);
    const wasFreeHit = activeInnings.freeHit;

    const totalRuns = outcome.runsOffBat + outcome.extraRuns;
    const preOver = Math.floor(activeInnings.legalBalls / 6);
    const preBallInOver = (activeInnings.legalBalls % 6) + (outcome.isLegal ? 1 : 0);
    const overLabel = outcome.isLegal
      ? `${preOver}.${preBallInOver}`
      : `${preOver}.${Math.max(1, activeInnings.legalBalls % 6)}`;

    // Apply scoring state transactionally
    activeInnings.runs += totalRuns;
    this.currentOverRuns += totalRuns;
    activeInnings.partnershipRuns += totalRuns;

    if (outcome.extraType === 'wide') activeInnings.extras.wides += outcome.extraRuns;
    if (outcome.extraType === 'no_ball') activeInnings.extras.noBalls += outcome.extraRuns;
    if (outcome.extraType === 'bye') activeInnings.extras.byes += outcome.extraRuns;
    if (outcome.extraType === 'leg_bye') activeInnings.extras.legByes += outcome.extraRuns;
    activeInnings.extras.total += outcome.extraRuns;

    // Batter stats
    if (outcome.extraType !== 'wide') {
      batter.balls += 1;
      activeInnings.partnershipBalls += 1;
    }
    if (outcome.runsOffBat > 0) {
      batter.runs += outcome.runsOffBat;
      if (outcome.runsOffBat === 4) batter.fours += 1;
      if (outcome.runsOffBat === 6) batter.sixes += 1;
    }
    batter.strikeRate = batter.balls > 0 ? Math.round((batter.runs / batter.balls) * 1000) / 10 : 0;

    // Bowler stats
    if (outcome.extraType !== 'bye' && outcome.extraType !== 'leg_bye') {
      bowler.runs += totalRuns;
    }
    if (outcome.isLegal) {
      activeInnings.legalBalls += 1;
      bowler.legalBalls += 1;
      bowler.overs = formatOvers(bowler.legalBalls);
      activeInnings.overs = formatOvers(activeInnings.legalBalls);
      activeInnings.freeHit = false;
    } else if (outcome.extraType === 'no_ball') {
      activeInnings.freeHit = true;
    }
    bowler.economy =
      bowler.legalBalls > 0 ? Math.round((bowler.runs / (bowler.legalBalls / 6)) * 100) / 100 : 0;

    // Wicket handling
    let dismissedBatterName: string | null = null;
    if (outcome.isWicket) {
      activeInnings.wickets += 1;
      this.currentOverWickets += 1;
      batter.isOut = true;
      batter.isOnStrike = false;
      const bowlerShort = bowler.name.split(' ').slice(-1)[0];
      batter.dismissal =
        outcome.wicketType === 'bowled'
          ? `b ${bowlerShort}`
          : outcome.wicketType === 'lbw'
            ? `lbw b ${bowlerShort}`
            : outcome.wicketType === 'stumped'
              ? `st wk b ${bowlerShort}`
              : outcome.wicketType === 'run_out'
                ? 'run out'
                : `c field b ${bowlerShort}`;
      dismissedBatterName = batter.name;

      if (outcome.wicketType !== 'run_out') {
        bowler.wickets += 1;
      }

      activeInnings.fallOfWickets.push({
        wicketNumber: activeInnings.wickets,
        runs: activeInnings.runs,
        overs: activeInnings.overs,
        playerName: batter.name,
      });

      activeInnings.partnershipRuns = 0;
      activeInnings.partnershipBalls = 0;

      if (activeInnings.wickets < 10 && activeInnings.nextBatterIndex < activeInnings.battingOrderIds.length) {
        const nextId = activeInnings.battingOrderIds[activeInnings.nextBatterIndex];
        activeInnings.nextBatterIndex += 1;
        activeInnings.strikerId = nextId;
        getOrAddBatterLine(activeInnings, nextId);
      }
    } else {
      // Strike rotation on odd runs (runsOffBat or bye/leg-bye)
      const runningRuns =
        outcome.extraType === 'bye' || outcome.extraType === 'leg_bye'
          ? outcome.extraRuns
          : outcome.runsOffBat;
      if (runningRuns % 2 === 1) {
        const tmp = activeInnings.strikerId;
        activeInnings.strikerId = activeInnings.nonStrikerId;
        activeInnings.nonStrikerId = tmp;
      }
    }

    // Complete over check
    if (outcome.isLegal && activeInnings.legalBalls % 6 === 0) {
      const completedOverNum = activeInnings.legalBalls / 6;
      activeInnings.completedOvers.push({
        over: completedOverNum,
        runs: this.currentOverRuns,
        wickets: this.currentOverWickets,
        cumulativeRuns: activeInnings.runs,
        runRate: Math.round(calcRunRate(activeInnings.runs, activeInnings.legalBalls) * 100) / 100,
      });
      if (this.currentOverRuns === 0) {
        bowler.maidens += 1;
      }
      this.currentOverRuns = 0;
      this.currentOverWickets = 0;

      // Rotate strike at end of over
      const tmp = activeInnings.strikerId;
      activeInnings.strikerId = activeInnings.nonStrikerId;
      activeInnings.nonStrikerId = tmp;

      // Rotate bowler (never bowl consecutive overs)
      if (activeInnings.legalBalls < match.totalOvers * 6 && activeInnings.wickets < 10) {
        const eligibleBowlers = activeInnings.bowlingOrderIds.filter(
          (id) => id !== activeInnings.currentBowlerId,
        );
        const nextBowlerId =
          eligibleBowlers[completedOverNum % eligibleBowlers.length] ?? activeInnings.currentBowlerId;
        activeInnings.previousBowlerId = activeInnings.currentBowlerId;
        activeInnings.currentBowlerId = nextBowlerId;
        for (const bw of activeInnings.bowlingCard) bw.isCurrent = false;
        const nextBw = getOrAddBowlerLine(activeInnings, nextBowlerId);
        nextBw.isCurrent = true;
      }
    }

    // Refresh strike flags
    for (const b of activeInnings.battingCard) {
      b.isOnStrike = !b.isOut && b.playerId === activeInnings.strikerId;
      b.isNonStrike = !b.isOut && b.playerId === activeInnings.nonStrikerId;
    }

    // Update run rates
    activeInnings.runRate = calcRunRate(activeInnings.runs, activeInnings.legalBalls);
    if (activeInnings.inningsNumber === 2 && activeInnings.target !== null) {
      const runsRemaining = Math.max(0, activeInnings.target - activeInnings.runs);
      const ballsRemaining = Math.max(0, match.totalOvers * 6 - activeInnings.legalBalls);
      activeInnings.requiredRunRate =
        ballsRemaining > 0 && runsRemaining > 0 ? calcRunRate(runsRemaining, ballsRemaining) : 0;
    }

    // Check innings / match end
    const maxBalls = match.totalOvers * 6;
    const battingTeam =
      activeInnings.battingTeamId === match.teamA.id ? match.teamA : match.teamB;
    const bowlingTeam =
      activeInnings.bowlingTeamId === match.teamA.id ? match.teamA : match.teamB;

    if (activeInnings.inningsNumber === 2 && activeInnings.target !== null) {
      if (activeInnings.runs >= activeInnings.target) {
        match.status = 'completed';
        const wicketsLeft = 10 - activeInnings.wickets;
        match.resultText = `${battingTeam.name} won by ${wicketsLeft} wicket${wicketsLeft !== 1 ? 's' : ''}`;
      } else if (activeInnings.legalBalls >= maxBalls || activeInnings.wickets >= 10) {
        match.status = 'completed';
        if (activeInnings.runs === activeInnings.target - 1) {
          match.resultText = 'Match tied!';
        } else {
          const margin = activeInnings.target - 1 - activeInnings.runs;
          match.resultText = `${bowlingTeam.name} won by ${margin} run${margin !== 1 ? 's' : ''}`;
        }
      }
    } else if (activeInnings.legalBalls >= maxBalls || activeInnings.wickets >= 10) {
      match.status = 'innings_break';
      this.resetCountdown = 0;
    }

    const nextSeq = match.lastSeq + 1;
    const scoreSnapshot = `${activeInnings.runs}/${activeInnings.wickets}`;
    const commentary = buildFallbackCommentary(batter.name, bowler.name, outcome, wasFreeHit);

    const ballEvent: BallEvent = {
      id: `demo-b-${match.cycleCount}-${nextSeq}`,
      matchId: 'demo',
      seq: nextSeq,
      inningsNumber: activeInnings.inningsNumber,
      overNumber: preOver,
      ballInOver: outcome.isLegal ? (activeInnings.legalBalls % 6 === 0 ? 6 : activeInnings.legalBalls % 6) : Math.max(1, activeInnings.legalBalls % 6),
      overLabel,
      batterId: batter.playerId,
      batterName: batter.name,
      bowlerId: bowler.playerId,
      bowlerName: bowler.name,
      runsOffBat: outcome.runsOffBat,
      extraRuns: outcome.extraRuns,
      totalRuns,
      extraType: outcome.extraType,
      isLegal: outcome.isLegal,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType,
      dismissedBatterName,
      outcomeCode: outcome.outcomeCode,
      category: outcome.category,
      commentary,
      aiEnhanced: false,
      scoreSnapshot,
      timestamp: new Date().toISOString(),
    };

    const inserted = db.insertBall(ballEvent);
    if (!inserted) return;

    match.lastSeq = nextSeq;
    match.recentBalls = [...match.recentBalls, ballEvent].slice(-6);
    match.updatedAt = new Date().toISOString();

    const allBalls = db.getAllBallsForMatch('demo');
    match.analytics = computeMatchAnalytics(match, allBalls, match.analytics.winProbHistory, {
      text: match.analytics.explanation,
      source: match.analytics.explanationSource,
      updatedAt: match.analytics.updatedAt,
    });
    match.aiInsight.summary = buildMatchInsightSummary(match);
    match.aiInsight.updatedAt = new Date().toISOString();

    // Settle pending user predictions
    const settled = db.settlePredictionsForMatch(match, ballEvent);
    for (const pred of settled) {
      wsHub.broadcastPredictionResolved(pred);
    }

    db.updateMatch(match);
    wsHub.broadcastBall('demo', ballEvent, match);
  }
}

export const simulator = new LiveCricketSimulator();
