import {
  ArrowLeft,
  BarChart3,
  ClipboardList,
  LineChart as LineChartIcon,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BallEvent, MatchRecord } from '../../shared/types.ts';
import type { ConnectionState } from '../lib/useMatchSocket.ts';
import { BallStrip, getBallOutcomeStyle } from './BallStrip.tsx';
import { CreaseDuelCard, LiveWagonWheel, ManhattanChart } from './BroadcastWidgets.tsx';
import { TeamFlag } from './TeamFlag.tsx';

const HERO_ACTION = '/src/assets/images/hero_cricket_action_1798267181107.jpg';

interface LiveMatchPageProps {
  matches: MatchRecord[];
  activeMatch: MatchRecord;
  balls: BallEvent[];
  connectionState: ConnectionState;
  compactTables: boolean;
  onSelectMatch: (matchId: string) => void;
  onBackHome?: () => void;
}

type CommentaryFilter = 'all' | 'boundaries' | 'wickets' | 'extras';
type CentreTab = 'scorecard' | 'commentary' | 'stats' | 'graphs';

export function LiveMatchPage({
  matches,
  activeMatch,
  balls,
  connectionState,
  compactTables,
  onSelectMatch,
  onBackHome,
}: LiveMatchPageProps) {
  const [activeSubTab, setActiveSubTab] = useState<CentreTab>('scorecard');
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(activeMatch.currentInningsNumber);
  const [commentaryFilter, setCommentaryFilter] = useState<CommentaryFilter>('all');

  const inningsData =
    selectedInnings === 2 && activeMatch.innings[1]
      ? activeMatch.innings[1]
      : activeMatch.innings[0];
  const liveInn =
    activeMatch.currentInningsNumber === 2 && activeMatch.innings[1]
      ? activeMatch.innings[1]
      : activeMatch.innings[0];

  const teamAInn =
    activeMatch.innings[0].battingTeamId === activeMatch.teamA.id
      ? activeMatch.innings[0]
      : activeMatch.innings[1];
  const teamBInn =
    activeMatch.innings[0].battingTeamId === activeMatch.teamB.id
      ? activeMatch.innings[0]
      : activeMatch.innings[1];

  const battingTeam =
    inningsData.battingTeamId === activeMatch.teamA.id ? activeMatch.teamA : activeMatch.teamB;
  const bowlingTeam =
    inningsData.bowlingTeamId === activeMatch.teamA.id ? activeMatch.teamA : activeMatch.teamB;

  const filteredBalls = useMemo(() => {
    const sorted = [...balls].sort((a, b) => b.seq - a.seq);
    if (commentaryFilter === 'boundaries') return sorted.filter((b) => b.category === 'boundary');
    if (commentaryFilter === 'wickets') return sorted.filter((b) => b.isWicket);
    if (commentaryFilter === 'extras') return sorted.filter((b) => b.category === 'extra');
    return sorted;
  }, [balls, commentaryFilter]);

  const recentFeed = useMemo(() => [...balls].sort((a, b) => b.seq - a.seq).slice(0, 8), [balls]);
  const cellPad = compactTables ? 'py-2 px-3' : 'py-2.5 px-3';

  const tabs: Array<{ id: CentreTab; label: string; icon: typeof ClipboardList }> = [
    { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
    { id: 'commentary', label: 'Commentary', icon: MessageSquareText },
    { id: 'stats', label: 'Statistics', icon: BarChart3 },
    { id: 'graphs', label: 'Graphs', icon: LineChartIcon },
  ];

  const renderBallTitle = (ball: BallEvent) => {
    if (ball.isWicket) return 'Wicket!';
    if (ball.runsOffBat === 6) return 'SIX!';
    if (ball.runsOffBat === 4) return 'FOUR!';
    if (ball.extraType !== 'none') return ball.extraType.replace('_', ' ');
    if (ball.runsOffBat === 0) return 'Dot Ball';
    return `${ball.totalRuns} run${ball.totalRuns !== 1 ? 's' : ''}`;
  };

  return (
    <div className="space-y-4">
      {/* Top Bar matching Live Match Centre mockup */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBackHome && (
            <button
              onClick={onBackHome}
              aria-label="Back to Home"
              className="w-9 h-9 rounded-xl bg-[#101A33] border border-white/[0.1] flex items-center justify-center text-[#F8FAFC] hover:border-[#00E676]/50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <h1 className="text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-tight">
            Live Match Centre
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A1122] border border-white/[0.08] overflow-x-auto max-w-full">
            {matches.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  onSelectMatch(m.id);
                  setSelectedInnings(m.currentInningsNumber);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  m.id === activeMatch.id
                    ? 'bg-[#162344] text-[#00E676]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {m.teamA.shortCode} vs {m.teamB.shortCode}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00E676]/15 border border-[#00E676]/40 text-xs font-bold text-[#00E676]">
            <span
              className={`w-2 h-2 rounded-full bg-[#00E676] ${
                connectionState === 'connected' ? 'animate-pulse-live' : ''
              }`}
            />
            {activeMatch.status === 'live' ? 'LIVE' : activeMatch.status === 'innings_break' ? 'BREAK' : 'FINAL'}
          </span>
        </div>
      </div>

      {/* Stadium-lit Compact Hero Scoreboard */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0A1122] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.85)]">
        <img
          src={HERO_ACTION}
          alt="Stadium floodlights"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060B18]/75 via-[#091532]/58 to-[#060B18]/92 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#2F80ED]/35 via-transparent to-[#00E676]/15 pointer-events-none" />

        <div className="relative p-5 sm:p-7">
          <div className="text-center text-xs sm:text-sm text-[#CBD5E1] font-medium mb-4">
            {activeMatch.format} · {activeMatch.tournament}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-6">
            {/* Team A */}
            <div className="flex items-center gap-4">
              <div className="ring-2 ring-[#00E676]/45 rounded-full p-0.5 shrink-0">
                <TeamFlag flagCode={activeMatch.teamA.flagCode} size="xl" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-bold tracking-wider uppercase text-[#F8FAFC]">
                  {activeMatch.teamA.name}
                </div>
                {teamAInn ? (
                  <>
                    <div className="font-display text-5xl font-bold text-[#00E676] leading-none mt-1 tabular-nums drop-shadow-[0_0_20px_rgba(0,230,118,0.45)]">
                      {teamAInn.runs}/{teamAInn.wickets}
                    </div>
                    <div className="text-xs text-[#CBD5E1] font-mono mt-1 tabular-nums">
                      {teamAInn.overs} Overs
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[#94A3B8] mt-1">Yet to bat</div>
                )}
              </div>
            </div>

            {/* VS */}
            <div className="flex items-center justify-center">
              <div className="relative px-4 py-2">
                <div className="absolute inset-0 rounded-full bg-[#2F80ED]/40 blur-xl" aria-hidden="true" />
                <span className="relative font-display italic text-4xl font-bold text-[#E0F2FE] tracking-widest drop-shadow-[0_0_18px_rgba(56,189,248,0.95)]">
                  VS
                </span>
              </div>
            </div>

            {/* Team B */}
            <div className="flex items-center md:justify-end gap-4 md:flex-row-reverse">
              <div className="ring-2 ring-[#38BDF8]/45 rounded-full p-0.5 shrink-0">
                <TeamFlag flagCode={activeMatch.teamB.flagCode} size="xl" />
              </div>
              <div className="md:text-right">
                <div className="text-xs sm:text-sm font-bold tracking-wider uppercase text-[#F8FAFC]">
                  {activeMatch.teamB.name}
                </div>
                {teamBInn ? (
                  <>
                    <div className="font-display text-5xl font-bold text-[#F8FAFC] leading-none mt-1 tabular-nums">
                      {teamBInn.runs}/{teamBInn.wickets}
                    </div>
                    <div className="text-xs text-[#CBD5E1] font-mono mt-1 tabular-nums">
                      {liveInn.target ? `Target: ${liveInn.target}` : `${teamBInn.overs} Overs`}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[#94A3B8] mt-1">Yet to bat</div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/[0.1] flex flex-wrap items-center justify-between gap-3">
            <BallStrip balls={activeMatch.recentBalls} max={6} />
            <div className="text-xs font-mono text-[#CBD5E1] tabular-nums">
              CRR <strong className="text-[#F8FAFC]">{liveInn.runRate.toFixed(2)}</strong> · RRR{' '}
              <strong className="text-[#F8FAFC]">
                {liveInn.requiredRunRate !== null ? liveInn.requiredRunRate.toFixed(2) : '—'}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Rounded 4-Tab Bar matching mockup */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-[#0A1122] border border-white/[0.1]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'kb-btn-primary'
                  : 'text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeSubTab === 'scorecard' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 7 cols: Batting & Bowling Scorecard */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0A1122] border border-white/[0.08] w-fit">
              {activeMatch.innings.map((inn) => {
                const team =
                  inn.battingTeamId === activeMatch.teamA.id
                    ? activeMatch.teamA
                    : activeMatch.teamB;
                return (
                  <button
                    key={inn.inningsNumber}
                    onClick={() => setSelectedInnings(inn.inningsNumber)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                      selectedInnings === inn.inningsNumber
                        ? 'bg-[#00E676] text-[#051310] font-bold'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {team.shortCode} ({inn.runs}/{inn.wickets})
                  </button>
                );
              })}
            </div>

            <section className="kb-card rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  {battingTeam.name} — Batting
                </h2>
                <span className="text-xs font-mono text-[#00E676] tabular-nums">
                  {inningsData.runs}/{inningsData.wickets} ({inningsData.overs})
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                      <th className={`${cellPad} font-medium`}>Batter</th>
                      <th className={`${cellPad} font-medium text-right`}>R</th>
                      <th className={`${cellPad} font-medium text-right`}>B</th>
                      <th className={`${cellPad} font-medium text-right`}>4s</th>
                      <th className={`${cellPad} font-medium text-right`}>6s</th>
                      <th className={`${cellPad} font-medium text-right`}>SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {inningsData.battingCard.map((batter) => (
                      <tr key={batter.playerId} className="hover:bg-white/[0.04]">
                        <td className={`${cellPad} min-w-[160px]`}>
                          <div className="font-medium text-[#F8FAFC]">
                            {batter.name}
                            {batter.isOnStrike && <span className="text-[#00E676] ml-1">*</span>}
                          </div>
                          {batter.dismissal && (
                            <div className="text-[11px] text-[#94A3B8] mt-0.5">
                              {batter.dismissal}
                            </div>
                          )}
                        </td>
                        <td className={`${cellPad} text-right font-mono font-bold text-[#F8FAFC] tabular-nums`}>
                          {batter.runs}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#94A3B8] tabular-nums`}>
                          {batter.balls}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#94A3B8] tabular-nums`}>
                          {batter.fours}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#94A3B8] tabular-nums`}>
                          {batter.sixes}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#00E676] tabular-nums`}>
                          {batter.strikeRate.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="kb-card rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08]">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  {bowlingTeam.name} — Bowling
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                      <th className={`${cellPad} font-medium`}>Bowler</th>
                      <th className={`${cellPad} font-medium text-right`}>O</th>
                      <th className={`${cellPad} font-medium text-right`}>M</th>
                      <th className={`${cellPad} font-medium text-right`}>R</th>
                      <th className={`${cellPad} font-medium text-right`}>W</th>
                      <th className={`${cellPad} font-medium text-right`}>Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {inningsData.bowlingCard.map((bw) => (
                      <tr key={bw.playerId} className="hover:bg-white/[0.04]">
                        <td className={`${cellPad} font-medium text-[#F8FAFC] min-w-[140px]`}>
                          {bw.name}
                          {bw.isCurrent && (
                            <span className="text-[#FACC15] ml-1.5 text-[11px]">bowling</span>
                          )}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#94A3B8] tabular-nums`}>
                          {bw.overs}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#94A3B8] tabular-nums`}>
                          {bw.maidens}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#94A3B8] tabular-nums`}>
                          {bw.runs}
                        </td>
                        <td className={`${cellPad} text-right font-mono font-bold text-[#00E676] tabular-nums`}>
                          {bw.wickets}
                        </td>
                        <td className={`${cellPad} text-right font-mono text-[#F8FAFC] tabular-nums`}>
                          {bw.economy.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Right 5 cols: Live Commentary Feed matching mockup */}
          <section className="lg:col-span-5 kb-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-white/[0.08]">
              <h2 className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#00E676] animate-pulse-live" />
                Live Commentary
              </h2>
              <button
                onClick={() => setActiveSubTab('commentary')}
                className="text-xs text-[#00E676] hover:text-[#34F79C] cursor-pointer"
              >
                All balls →
              </button>
            </div>

            {recentFeed.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#94A3B8]">
                Switch to India vs Australia for the live ball-by-ball stream.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-[540px] overflow-y-auto pr-1">
                {recentFeed.map((ball, idx) => (
                  <div
                    key={ball.id}
                    className={`py-3 flex items-start gap-3 ${idx === 0 ? 'animate-ball-pop' : ''}`}
                  >
                    <span className="font-mono text-xs text-[#94A3B8] w-9 pt-1.5 shrink-0 tabular-nums">
                      {ball.overLabel}
                    </span>
                    <div
                      className={`w-8 h-8 rounded-full border flex items-center justify-center font-mono text-xs shrink-0 ${getBallOutcomeStyle(ball)}`}
                    >
                      {ball.outcomeCode}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#F8FAFC]">
                        {renderBallTitle(ball)}{' '}
                        <span className="font-normal text-[#94A3B8] ml-1">
                          {ball.scoreSnapshot}
                        </span>
                      </div>
                      <p className="text-xs text-[#CBD5E1] mt-0.5 leading-snug">
                        {ball.commentary}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeSubTab === 'commentary' && (
        <section className="kb-card rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Ball-by-Ball Commentary</h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Real-time timeline synchronized over WebSockets
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A1122] border border-white/[0.08] overflow-x-auto">
              {(['all', 'boundaries', 'wickets', 'extras'] as CommentaryFilter[]).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCommentaryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                    commentaryFilter === cat
                      ? 'bg-[#162344] text-[#00E676]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredBalls.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8]">
              {balls.length === 0
                ? 'No ball-by-ball records saved for this fixture yet.'
                : 'No deliveries match this filter yet.'}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-[540px] overflow-y-auto pr-1">
              {filteredBalls.map((ball, idx) => (
                <div
                  key={ball.id}
                  className={`py-3.5 px-2.5 flex items-start gap-3.5 rounded-xl ${
                    commentaryFilter === 'all' && idx === 0
                      ? 'bg-[#00E676]/[0.06] animate-ball-pop'
                      : ''
                  }`}
                >
                  <div className="flex flex-col items-center shrink-0 w-12">
                    <span className="font-mono text-xs font-semibold text-[#F8FAFC] tabular-nums">
                      {ball.overLabel}
                    </span>
                    <div
                      className={`w-8 h-8 mt-1.5 rounded-full border flex items-center justify-center font-mono text-xs tabular-nums ${getBallOutcomeStyle(ball)}`}
                    >
                      {ball.outcomeCode}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F8FAFC]">
                        {ball.bowlerName} to {ball.batterName}
                      </span>
                      <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                        Score {ball.scoreSnapshot}
                      </span>
                    </div>
                    <p className="text-sm text-[#E2E8F0] mt-1 leading-relaxed">{ball.commentary}</p>
                    {ball.aiEnhanced && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#00E676] mt-1">
                        <ShieldCheck className="w-3 h-3" /> Gemini commentary
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeSubTab === 'stats' && (
        <div className="space-y-4">
          {activeMatch.status === 'live' && <CreaseDuelCard match={activeMatch} />}
          <section className="kb-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-[#94A3B8]">Toss</div>
              <div className="text-[#F8FAFC] font-medium mt-1">{activeMatch.toss}</div>
            </div>
            <div>
              <div className="text-[#94A3B8]">Extras ({battingTeam.shortCode})</div>
              <div className="text-[#F8FAFC] font-mono tabular-nums mt-1">
                {inningsData.extras.total}{' '}
                <span className="text-[#94A3B8]">
                  (wd {inningsData.extras.wides}, nb {inningsData.extras.noBalls}, b{' '}
                  {inningsData.extras.byes}, lb {inningsData.extras.legByes})
                </span>
              </div>
            </div>
            <div>
              <div className="text-[#94A3B8]">Format</div>
              <div className="text-[#F8FAFC] font-medium mt-1">
                {activeMatch.format} · {activeMatch.totalOvers} overs/side
              </div>
            </div>
            <div>
              <div className="text-[#94A3B8]">Venue</div>
              <div className="text-[#F8FAFC] font-medium mt-1">
                {activeMatch.venue}, {activeMatch.city}
              </div>
            </div>
          </section>

          {inningsData.fallOfWickets.length > 0 && (
            <section className="kb-card rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-[#F8FAFC] mb-2">Fall of Wickets</h2>
              <div className="flex flex-wrap gap-2 text-xs font-mono text-[#CBD5E1] tabular-nums">
                {inningsData.fallOfWickets.map((f) => (
                  <span
                    key={f.wicketNumber}
                    className="px-2.5 py-1 rounded-lg bg-[#0A1122] border border-white/[0.08]"
                  >
                    {f.wicketNumber}-{f.runs} ({f.playerName.split(' ').slice(-1)[0]}, {f.overs})
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeSubTab === 'graphs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LiveWagonWheel balls={balls} match={activeMatch} />
          <ManhattanChart innings={inningsData} teamShort={battingTeam.shortCode} />
        </div>
      )}
    </div>
  );
}
