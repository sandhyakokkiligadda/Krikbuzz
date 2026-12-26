import { Crosshair, Flame, Trophy, Zap } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BallEvent, InningsState, MatchRecord } from '../../shared/types.ts';
import { TeamFlag } from './TeamFlag.tsx';

const PITCH_AERIAL = '/src/assets/images/pitch_aerial_dark_1798267182531.jpg';

/* 1. Dual Circular Win Probability Rings flanking a Trophy (matches Match Predictions mockup card) */
export function DualWinProbRings({ match }: { match: MatchRecord }) {
  const probA = Math.max(0, Math.min(100, match.analytics.teamAProb));
  const probB = 100 - probA;
  const r = 46;
  const c = 2 * Math.PI * r;
  const offsetA = c - (probA / 100) * c;
  const offsetB = c - (probB / 100) * c;

  return (
    <div className="flex items-center justify-between gap-2 sm:gap-5 py-2">
      {/* Team A Ring */}
      <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id="ringEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00E676" />
              <stop offset="100%" stopColor="#2F80ED" />
            </linearGradient>
          </defs>
          <circle cx="56" cy="56" r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="9" />
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke="url(#ringEmerald)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offsetA}
            style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.16,1,0.3,1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-display text-3xl font-bold text-[#F8FAFC] leading-none tabular-nums">
            {probA}%
          </span>
          <span className="text-[11px] font-medium text-[#00E676] mt-1">
            {match.teamA.name}
          </span>
          <span className="text-[10px] text-[#94A3B8]">Win</span>
        </div>
      </div>

      {/* Center Trophy Emblem */}
      <div className="flex flex-col items-center justify-center shrink-0">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#FACC15]/25 to-[#D97706]/10 border border-[#FACC15]/40 flex items-center justify-center shadow-[0_0_24px_-4px_rgba(250,204,21,0.45)]">
          <Trophy className="w-6 h-6 text-[#FACC15]" />
        </div>
      </div>

      {/* Team B Ring */}
      <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id="ringSlate" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#60A5FA" />
            </linearGradient>
          </defs>
          <circle cx="56" cy="56" r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="9" />
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke="url(#ringSlate)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offsetB}
            style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.16,1,0.3,1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-display text-3xl font-bold text-[#F8FAFC] leading-none tabular-nums">
            {probB}%
          </span>
          <span className="text-[11px] font-medium text-[#CBD5E1] mt-1">
            {match.teamB.name}
          </span>
          <span className="text-[10px] text-[#94A3B8]">Win</span>
        </div>
      </div>
    </div>
  );
}

/* 2. Semi-circular Broadcast Win Probability Arc Gauge */
export function WinProbGauge({ match }: { match: MatchRecord }) {
  return <DualWinProbRings match={match} />;
}

/* 3. Interactive Aerial Shot Map / Wagon-Wheel driven by real live deliveries */
export function LiveWagonWheel({ balls, match }: { balls: BallEvent[]; match: MatchRecord }) {
  const scoringOrWicket = balls.slice(-18).filter((b) => b.totalRuns > 0 || b.isWicket);

  const hashAngle = (seed: number): number => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return (x - Math.floor(x)) * 360 * (Math.PI / 180);
  };

  const count4 = balls.filter((b) => b.runsOffBat === 4).length;
  const count6 = balls.filter((b) => b.runsOffBat === 6).length;
  const countW = balls.filter((b) => b.isWicket).length;

  return (
    <section className="kb-card rounded-2xl overflow-hidden flex flex-col">
      <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-[#00E676]" />
            Live Shot Map
          </h2>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            Recent scoring rays &amp; wickets at {match.venue}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums shrink-0">
          <span className="text-[#00E676]">{count4}×4</span>
          <span className="text-[#38BDF8]">{count6}×6</span>
          <span className="text-[#FF3B6B]">{countW}W</span>
        </div>
      </div>

      <div className="relative h-56 sm:h-60 w-full bg-[#060B18] overflow-hidden">
        <img
          src={PITCH_AERIAL}
          alt="Aerial stadium pitch oval"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060B18]/80 via-transparent to-[#060B18]/40 pointer-events-none" />

        <svg
          viewBox="0 0 400 240"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {scoringOrWicket.map((ball, i) => {
            const angle = hashAngle(ball.seq * 3 + ball.runsOffBat);
            const dist = ball.isWicket
              ? 18
              : ball.runsOffBat === 6
                ? 102
                : ball.runsOffBat === 4
                  ? 86
                  : ball.totalRuns >= 2
                    ? 56
                    : 36;
            const cx = 200;
            const cy = 120;
            const x2 = cx + Math.cos(angle) * dist * 1.15;
            const y2 = cy + Math.sin(angle) * dist * 0.85;
            const stroke = ball.isWicket
              ? '#FF3B6B'
              : ball.runsOffBat === 6
                ? '#38BDF8'
                : ball.runsOffBat === 4
                  ? '#00E676'
                  : 'rgba(248,250,252,0.45)';
            const isLatest = i === scoringOrWicket.length - 1;
            return (
              <g key={ball.id}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={x2}
                  y2={y2}
                  stroke={stroke}
                  strokeWidth={ball.runsOffBat >= 4 || isLatest ? 2.6 : 1.3}
                  strokeLinecap="round"
                  opacity={ball.runsOffBat >= 4 || ball.isWicket ? 0.92 : 0.45}
                  className={isLatest ? 'animate-shot-draw' : ''}
                />
                <circle
                  cx={x2}
                  cy={y2}
                  r={ball.isWicket ? 5 : ball.runsOffBat >= 4 ? 4 : 2.2}
                  fill={stroke}
                />
              </g>
            );
          })}
          <circle cx="200" cy="120" r="3.5" fill="#FACC15" stroke="#060B18" strokeWidth="1.2" />
        </svg>

        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-[#F8FAFC]/85">
          <span>Direction arcs from live deliveries</span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#00E676]" /> 4s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#38BDF8]" /> 6s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#FF3B6B]" /> W
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 4. Over-by-Over Manhattan Runs Skyline */
export function ManhattanChart({ innings, teamShort }: { innings: InningsState; teamShort: string }) {
  const data = innings.completedOvers.slice(-14).map((o) => ({
    over: `Ov ${o.over}`,
    runs: o.runs,
    wickets: o.wickets,
  }));

  return (
    <section className="kb-card rounded-2xl p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#00E676]" />
            Over-by-Over Runs ({teamShort})
          </h2>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            Green = 12+ run surge · Red = wicket over
          </p>
        </div>
        <span className="text-xs font-mono text-[#94A3B8] tabular-nums">
          Last {data.length} ov
        </span>
      </div>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-[#94A3B8]">
          Completed overs will plot here automatically.
        </div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <XAxis
                dataKey="over"
                tick={{ fill: '#94A3B8', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#94A3B8', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={26}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  backgroundColor: '#0A1122',
                  borderColor: 'rgba(148,163,184,0.2)',
                  borderRadius: 12,
                  fontSize: 12,
                  color: '#F8FAFC',
                }}
              />
              <Bar dataKey="runs" name="Runs" radius={[6, 6, 0, 0]} maxBarSize={28}>
                {data.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={
                      entry.wickets > 0
                        ? '#FF3B6B'
                        : entry.runs >= 12
                          ? '#00E676'
                          : entry.runs >= 8
                            ? '#2F80ED'
                            : '#6366F1'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

/* 5. Live Crease Head-to-Head Duel Card (Striker vs Bowler) */
export function CreaseDuelCard({ match }: { match: MatchRecord }) {
  const inn =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];
  const striker = inn.battingCard.find((b) => b.isOnStrike) ?? inn.battingCard[0];
  const nonStriker = inn.battingCard.find((b) => b.isNonStrike);
  const bowler = inn.bowlingCard.find((bw) => bw.isCurrent) ?? inn.bowlingCard[0];

  if (!striker || !bowler) return null;

  const srBar = Math.min(100, Math.round((striker.strikeRate / 200) * 100));
  const econBar = Math.min(100, Math.round((Math.max(0, 14 - bowler.economy) / 14) * 100));

  return (
    <section className="kb-card rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
          <Zap className="w-4 h-4 text-[#FACC15]" />
          Live Crease Duel
        </h2>
        <span className="text-xs font-mono text-[#00E676] tabular-nums">
          Partnership {inn.partnershipRuns} ({inn.partnershipBalls}b)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-4 items-center">
        {/* Striker */}
        <div className="rounded-xl bg-[#0A1122] p-3.5 border border-[#00E676]/25">
          <div className="flex items-center justify-between text-[11px] text-[#00E676] mb-1">
            <span className="inline-flex items-center gap-1.5">
              <TeamFlag
                flagCode={inn.battingTeamId === match.teamA.id ? match.teamA.flagCode : match.teamB.flagCode}
                size="sm"
              />
              On Strike *
            </span>
            <span className="font-mono tabular-nums">SR {striker.strikeRate.toFixed(0)}</span>
          </div>
          <div className="text-base font-semibold text-[#F8FAFC] truncate">{striker.name}</div>
          <div className="flex items-baseline gap-2 mt-1 font-mono tabular-nums">
            <span className="font-display text-3xl font-bold text-[#00E676] leading-none">
              {striker.runs}
            </span>
            <span className="text-xs text-[#94A3B8]">
              ({striker.balls}b) · {striker.fours}×4 · {striker.sixes}×6
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] mt-2.5 overflow-hidden">
            <div className="h-full bg-[#00E676] rounded-full transition-all duration-500" style={{ width: `${srBar}%` }} />
          </div>
          {nonStriker && (
            <div className="text-[11px] text-[#94A3B8] mt-2 truncate">
              Partner: <span className="text-[#F8FAFC] font-medium">{nonStriker.name}</span>{' '}
              <span className="font-mono tabular-nums">{nonStriker.runs}({nonStriker.balls})</span>
            </div>
          )}
        </div>

        <div className="hidden sm:flex flex-col items-center justify-center px-1">
          <div className="w-9 h-9 rounded-full bg-[#0A1122] border border-[#2F80ED]/45 flex items-center justify-center font-display text-sm font-bold italic text-[#38BDF8] shadow-[0_0_16px_rgba(47,128,237,0.35)]">
            VS
          </div>
        </div>

        {/* Bowler */}
        <div className="rounded-xl bg-[#0A1122] p-3.5 border border-[#2F80ED]/25">
          <div className="flex items-center justify-between text-[11px] text-[#38BDF8] mb-1">
            <span className="inline-flex items-center gap-1.5">
              <TeamFlag
                flagCode={inn.bowlingTeamId === match.teamA.id ? match.teamA.flagCode : match.teamB.flagCode}
                size="sm"
              />
              Bowling Now
            </span>
            <span className="font-mono tabular-nums">Econ {bowler.economy.toFixed(2)}</span>
          </div>
          <div className="text-base font-semibold text-[#F8FAFC] truncate">{bowler.name}</div>
          <div className="flex items-baseline gap-2 mt-1 font-mono tabular-nums">
            <span className="font-display text-3xl font-bold text-[#F8FAFC] leading-none">
              {bowler.wickets}/{bowler.runs}
            </span>
            <span className="text-xs text-[#94A3B8]">({bowler.overs} ov) · {bowler.maidens}M</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] mt-2.5 overflow-hidden">
            <div className="h-full bg-[#2F80ED] rounded-full transition-all duration-500" style={{ width: `${econBar}%` }} />
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-2">
            Control rating from live economy
          </div>
        </div>
      </div>
    </section>
  );
}
