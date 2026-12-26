import {
  ArrowRight,
  ChevronRight,
  Clock,
  Flame,
  Gauge,
  Handshake,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BallEvent, LeaderboardEntry, MatchRecord } from '../../shared/types.ts';
import { apiClient, getApiErrorMessage } from '../lib/api.ts';
import type { ConnectionState } from '../lib/useMatchSocket.ts';
import { BallStrip } from './BallStrip.tsx';
import { DualWinProbRings } from './BroadcastWidgets.tsx';
import { TeamFlag, UserAvatar } from './TeamFlag.tsx';

const HERO_ACTION = '/src/assets/images/hero_cricket_action_1798267181107.jpg';

interface OverviewPageProps {
  match: MatchRecord;
  allMatches: MatchRecord[];
  balls: BallEvent[];
  connectionState: ConnectionState;
  onViewMatch: (matchId: string) => void;
  onNavigate: (tab: string) => void;
  onInsightUpdated: (insight: MatchRecord['aiInsight']) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OverviewPage({
  match,
  allMatches,
  balls: _balls,
  connectionState,
  onViewMatch,
  onNavigate,
  onInsightUpdated,
  onToast,
}: OverviewPageProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [topLeaders, setTopLeaders] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    let active = true;
    apiClient
      .getLeaderboard('overall')
      .then((res) => {
        if (active) setTopLeaders(res.entries.slice(0, 5));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const inn1 = match.innings[0];
  const inn2 = match.innings[1];
  const activeInn = match.currentInningsNumber === 2 && inn2 ? inn2 : inn1;
  const teamAInn = inn1.battingTeamId === match.teamA.id ? inn1 : inn2;
  const teamBInn = inn1.battingTeamId === match.teamB.id ? inn1 : inn2;

  const totalCombinedRuns = (inn1?.runs ?? 0) + (inn2?.runs ?? 0);
  const totalCombinedWickets = (inn1?.wickets ?? 0) + (inn2?.wickets ?? 0);
  const totalCombinedOvers = (
    ((inn1?.legalBalls ?? 0) + (inn2?.legalBalls ?? 0)) / 6
  ).toFixed(1);

  const handleRefreshInsight = async () => {
    setRefreshing(true);
    try {
      const updated = await apiClient.refreshInsight(match.id);
      onInsightUpdated(updated);
      onToast(
        updated.source === 'ai'
          ? 'Updated match insight from Gemini AI.'
          : 'Refreshed analytical match summary.',
        'success',
      );
    } catch (err) {
      onToast(getApiErrorMessage(err, 'Could not refresh insight.'), 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const kpiCards = [
    {
      label: 'Total Runs',
      value: `${totalCombinedRuns}`,
      icon: Trophy,
      iconBg: 'bg-[#00E676]/15 text-[#00E676] border-[#00E676]/30',
    },
    {
      label: 'Wickets',
      value: `${totalCombinedWickets}`,
      icon: ShieldAlert,
      iconBg: 'bg-[#FF3B6B]/15 text-[#FF3B6B] border-[#FF3B6B]/30',
    },
    {
      label: 'Overs',
      value: totalCombinedOvers,
      icon: Clock,
      iconBg: 'bg-[#8B5CF6]/18 text-[#A78BFA] border-[#8B5CF6]/35',
    },
    {
      label: 'Run Rate',
      value: activeInn.runRate.toFixed(2),
      icon: Gauge,
      iconBg: 'bg-[#FACC15]/15 text-[#FACC15] border-[#FACC15]/30',
    },
    {
      label: 'Required RR',
      value: activeInn.requiredRunRate !== null ? activeInn.requiredRunRate.toFixed(2) : '—',
      icon: Target,
      iconBg: 'bg-[#2F80ED]/18 text-[#60A5FA] border-[#2F80ED]/35',
    },
    {
      label: 'Partnership',
      value: `${activeInn.partnershipRuns}`,
      icon: Handshake,
      iconBg: 'bg-[#FFB020]/15 text-[#FFB020] border-[#FFB020]/30',
    },
  ];

  const getRankBadgeClass = (rank: number) => {
    if (rank === 1) return 'bg-[#FACC15] text-[#1A1300] shadow-[0_0_12px_rgba(250,204,21,0.5)]';
    if (rank === 2) return 'bg-[#CBD5E1] text-[#0F172A]';
    if (rank === 3) return 'bg-[#FB923C] text-[#1A0D00]';
    return 'bg-white/[0.08] text-[#94A3B8]';
  };

  return (
    <div className="space-y-4">
      {/* Stadium Floodlight Hero Banner matching mockup */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.12] bg-[#090F20] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
        <img
          src={HERO_ACTION}
          alt="Cricket stadium under blue and emerald floodlights"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060B18]/72 via-[#091532]/52 to-[#060B18]/92 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#2F80ED]/35 via-transparent to-[#8B5CF6]/28 pointer-events-none" />

        <div className="relative px-4 pt-6 pb-5 sm:px-7 sm:pt-7 sm:pb-6 flex flex-col gap-5">
          {/* Centered Brand Headline inside Stadium Banner */}
          <div className="text-center">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#F8FAFC] leading-tight drop-shadow-[0_2px_16px_rgba(0,0,0,0.7)]">
              Krikbuzz{' '}
              <span className="italic text-[#00E676] drop-shadow-[0_0_20px_rgba(0,230,118,0.45)]">
                Live
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-[#CBD5E1] mt-1">
              Every Ball. Every Moment. Every Insight.
            </p>
          </div>

          {/* Embedded Live Match Scoreboard Glass Card */}
          <div className="rounded-2xl bg-[#0A1328]/78 backdrop-blur-md border border-white/[0.14] shadow-[0_14px_40px_-14px_rgba(0,0,0,0.75)] overflow-hidden">
            {/* Top Strip */}
            <div className="px-4 sm:px-6 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00E676]/20 border border-[#00E676]/45 text-[#00E676] font-bold text-[11px]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full bg-[#00E676] ${
                      connectionState === 'connected' ? 'animate-pulse-live' : ''
                    }`}
                  />
                  {match.status === 'live'
                    ? 'LIVE'
                    : match.status === 'innings_break'
                      ? 'BREAK'
                      : 'FINAL'}
                </span>
                <span className="text-[#E2E8F0] font-medium">
                  {match.format} · {match.tournament}
                </span>
              </div>
              <button
                onClick={() => onViewMatch(match.id)}
                className="text-[#CBD5E1] hover:text-[#00E676] font-medium cursor-pointer whitespace-nowrap"
              >
                Match Centre
              </button>
            </div>

            {/* Center Score Clash */}
            <div className="px-4 sm:px-7 py-5 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-5 md:gap-6">
              {/* Team A (Left — emerald score glow like mockup) */}
              <div className="flex items-center gap-4 min-w-0">
                <div className="ring-2 ring-[#00E676]/40 rounded-full p-0.5 shrink-0 shadow-[0_0_24px_-4px_rgba(0,230,118,0.45)]">
                  <TeamFlag flagCode={match.teamA.flagCode} size="xl" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold tracking-wider text-[#F8FAFC] uppercase truncate">
                    {match.teamA.name}
                  </div>
                  {teamAInn ? (
                    <>
                      <div className="font-display text-4xl sm:text-5xl font-bold text-[#00E676] leading-none mt-1 tabular-nums drop-shadow-[0_0_20px_rgba(0,230,118,0.4)]">
                        {teamAInn.runs}/{teamAInn.wickets}
                      </div>
                      <div className="text-xs text-[#CBD5E1] mt-1 font-mono tabular-nums">
                        {teamAInn.overs} Overs
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#94A3B8] mt-1">Yet to bat</div>
                  )}
                </div>
              </div>

              {/* Center Electric Blue VS */}
              <div className="flex items-center justify-center">
                <div className="relative px-4 py-2 flex items-center justify-center">
                  <div
                    className="absolute inset-0 rounded-full bg-[#2F80ED]/35 blur-xl pointer-events-none"
                    aria-hidden="true"
                  />
                  <span className="relative font-display italic text-3xl sm:text-4xl font-bold tracking-widest text-[#E0F2FE] drop-shadow-[0_0_18px_rgba(56,189,248,0.95)]">
                    VS
                  </span>
                </div>
              </div>

              {/* Team B (Right — crisp white score) */}
              <div className="flex items-center md:justify-end gap-4 min-w-0 md:flex-row-reverse">
                <div className="ring-2 ring-[#38BDF8]/40 rounded-full p-0.5 shrink-0 shadow-[0_0_24px_-4px_rgba(56,189,248,0.45)]">
                  <TeamFlag flagCode={match.teamB.flagCode} size="xl" />
                </div>
                <div className="min-w-0 md:text-right">
                  <div className="text-xs sm:text-sm font-bold tracking-wider text-[#F8FAFC] uppercase truncate">
                    {match.teamB.name}
                  </div>
                  {teamBInn ? (
                    <>
                      <div className="font-display text-4xl sm:text-5xl font-bold text-[#F8FAFC] leading-none mt-1 tabular-nums">
                        {teamBInn.runs}/{teamBInn.wickets}
                      </div>
                      <div className="text-xs text-[#CBD5E1] mt-1 font-mono tabular-nums">
                        {activeInn.target ? `Target: ${activeInn.target}` : `${teamBInn.overs} Overs`}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#94A3B8] mt-1">Yet to bat</div>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Rate Strip + Emerald CTA */}
            <div className="px-4 sm:px-6 py-3 bg-[#060B18]/75 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs sm:text-sm font-mono tabular-nums text-[#E2E8F0]">
                <span>
                  CRR: <strong className="text-[#F8FAFC]">{activeInn.runRate.toFixed(2)}</strong>
                </span>
                <span className="text-white/25" aria-hidden="true">|</span>
                <span>
                  RRR:{' '}
                  <strong className="text-[#F8FAFC]">
                    {activeInn.requiredRunRate !== null ? activeInn.requiredRunRate.toFixed(2) : '—'}
                  </strong>
                </span>
                {activeInn.freeHit && (
                  <span className="text-[11px] font-bold text-[#FACC15]">FREE HIT</span>
                )}
              </div>

              <button
                onClick={() => onViewMatch(match.id)}
                className="px-5 py-2 rounded-xl kb-btn-primary text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                View Live Match <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Card Compact KPI Row with Tinted Icon Badges */}
      <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="kb-card rounded-2xl p-3.5 flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${stat.iconBg}`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[#94A3B8] truncate">{stat.label}</div>
                <div className="font-display text-2xl font-bold text-[#F8FAFC] leading-tight tabular-nums">
                  {stat.value}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* 3-Column Feature Row: Last 6 Balls | AI Match Insight | Match Momentum */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Last 6 Balls */}
        <div className="kb-card rounded-2xl p-5 lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F8FAFC]">Last 6 Balls</h2>
            <span className="text-xs font-mono text-[#94A3B8] tabular-nums">
              {activeInn.overs} ov
            </span>
          </div>
          <BallStrip balls={match.recentBalls} max={6} size="lg" />
          <p className="text-[11px] text-[#94A3B8]">
            Live feed updates automatically every delivery.
          </p>
        </div>

        {/* AI Match Insight (Royal Violet Glow Card matching mockup) */}
        <div className="kb-card-ai rounded-2xl p-5 lg:col-span-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#8B5CF6]/25 border border-[#A78BFA]/40 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#C4B5FD]" />
              </div>
              <h2 className="text-base font-semibold text-[#F8FAFC]">AI Match Insight</h2>
            </div>
            <button
              onClick={handleRefreshInsight}
              disabled={refreshing}
              title="Refresh AI insight"
              className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-[#E2E8F0] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <p className="text-sm text-[#E2E8F0] leading-relaxed line-clamp-3">
            {match.aiInsight.summary}
          </p>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.09] text-xs">
            <span className="text-[#C4B5FD] font-semibold tabular-nums">
              {match.analytics.teamAProb >= match.analytics.teamBProb
                ? `${match.teamA.shortCode} ${match.analytics.teamAProb}% win estimate`
                : `${match.teamB.shortCode} ${match.analytics.teamBProb}% win estimate`}
            </span>
            <button
              onClick={() => onNavigate('ask')}
              className="text-[#F8FAFC] hover:text-[#00E676] inline-flex items-center gap-0.5 font-medium cursor-pointer"
            >
              Ask AI <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Match Momentum Chart */}
        <div className="kb-card rounded-2xl p-5 lg:col-span-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-[#F8FAFC] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#00E676]" />
              Match Momentum
            </h2>
            <div className="flex items-center gap-3 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1 text-[#00E676]">
                <span className="w-2 h-2 rounded-full bg-[#00E676]" />
                {match.teamA.shortCode}
              </span>
              <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                {match.teamB.shortCode}
              </span>
            </div>
          </div>

          <div className="h-32 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={match.analytics.winProbHistory}>
                <defs>
                  <linearGradient id="momInd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00E676" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#00E676" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="momAus" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2F80ED" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#2F80ED" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="overLabel"
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1122',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="teamAProb"
                  name={`${match.teamA.shortCode} %`}
                  stroke="#00E676"
                  strokeWidth={2}
                  fill="url(#momInd)"
                  dot={false}
                />
                <Area
                  type="monotone"
                  dataKey="teamBProb"
                  name={`${match.teamB.shortCode} %`}
                  stroke="#38BDF8"
                  strokeWidth={1.8}
                  fill="url(#momAus)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Showcase Row matching mockup: Match Predictions + Leaderboard */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Match Predictions Card */}
        <div className="kb-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F8FAFC] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#00E676]" />
              Match Predictions
            </h2>
            <button
              onClick={() => onNavigate('predictions')}
              className="text-xs font-medium text-[#00E676] hover:text-[#34F79C] cursor-pointer"
            >
              View Details →
            </button>
          </div>

          <DualWinProbRings match={match} />

          <div className="rounded-xl bg-[#0A1122] border border-white/[0.08] p-3 text-xs">
            <div className="text-[#00E676] font-semibold">Match Situation</div>
            <p className="text-[#E2E8F0] mt-0.5 leading-relaxed">
              {match.analytics.matchSituation}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#0A1122] border border-white/[0.08] p-3">
              <div className="text-[#94A3B8]">Projected Score</div>
              <div className="font-mono text-base font-bold text-[#F8FAFC] mt-0.5 tabular-nums">
                {match.analytics.projectedScore}
              </div>
            </div>
            <div className="rounded-xl bg-[#0A1122] border border-white/[0.08] p-3">
              <div className="text-[#94A3B8]">Required RR</div>
              <div className="font-mono text-base font-bold text-[#A78BFA] mt-0.5 tabular-nums">
                {match.analytics.requiredRunRate !== null
                  ? match.analytics.requiredRunRate.toFixed(2)
                  : '—'}
              </div>
            </div>
          </div>

          <button
            onClick={() => onNavigate('predictions')}
            className="w-full py-3 rounded-xl kb-btn-primary text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            Submit Prediction <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Leaderboard Preview Card */}
        <div className="kb-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F8FAFC] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#FACC15]" />
              Leaderboard
            </h2>
            <button
              onClick={() => onNavigate('leaderboard')}
              className="text-xs font-medium text-[#00E676] hover:text-[#34F79C] cursor-pointer"
            >
              View All →
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {topLeaders.length === 0 ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4, 5].map((k) => (
                  <div key={k} className="h-11 rounded-xl bg-[#0A1122] animate-pulse" />
                ))}
              </div>
            ) : (
              topLeaders.map((entry) => (
                <div
                  key={entry.userId}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0A1122]/85 border border-white/[0.06] hover:border-[#00E676]/30"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${getRankBadgeClass(entry.rank)}`}
                    >
                      {entry.rank}
                    </span>
                    <UserAvatar src={entry.avatarUrl} name={entry.displayName} size="sm" />
                    <span className="text-sm font-medium text-[#F8FAFC] truncate">
                      {entry.displayName}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums shrink-0">
                    <span className="font-bold text-[#FACC15]">{entry.points} pts</span>
                    <span className="text-[#CBD5E1] w-10 text-right">
                      {Math.round(entry.accuracy)}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => onNavigate('leaderboard')}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#5B21B6]/45 via-[#6D28D9]/40 to-[#2F80ED]/35 border border-[#8B5CF6]/40 text-xs font-semibold text-[#F8FAFC] hover:border-[#A78BFA]/70 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#FACC15]" />
            Top 3 Players Win Exciting Rewards!
          </button>
        </div>
      </section>

      {/* Interactive Fixtures Strip */}
      <section className="kb-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Today&apos;s Fixtures</h2>
          <span className="text-xs text-[#94A3B8]">{allMatches.length} matches</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {allMatches.map((m) => {
            const mInn1 = m.innings[0];
            const mInn2 = m.innings[1];
            return (
              <button
                key={m.id}
                onClick={() => onViewMatch(m.id)}
                className="kb-card-interactive text-left rounded-xl bg-[#0A1122] border border-white/[0.08] p-4 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8] mb-2.5">
                  <span>
                    {m.format} · {m.city}
                  </span>
                  <span
                    className={
                      m.status === 'live'
                        ? 'text-[#00E676] font-bold'
                        : m.status === 'innings_break'
                          ? 'text-[#FACC15] font-bold'
                          : 'text-[#94A3B8]'
                    }
                  >
                    {m.status === 'live'
                      ? 'LIVE'
                      : m.status === 'innings_break'
                        ? 'BREAK'
                        : 'DONE'}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamFlag flagCode={m.teamA.flagCode} size="sm" />
                      <span className="font-semibold text-[#F8FAFC] truncate">{m.teamA.name}</span>
                    </div>
                    <span className="font-mono font-bold text-[#F8FAFC] tabular-nums">
                      {mInn1.battingTeamId === m.teamA.id
                        ? `${mInn1.runs}/${mInn1.wickets}`
                        : mInn2
                          ? `${mInn2.runs}/${mInn2.wickets}`
                          : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamFlag flagCode={m.teamB.flagCode} size="sm" />
                      <span className="font-semibold text-[#F8FAFC] truncate">{m.teamB.name}</span>
                    </div>
                    <span className="font-mono font-bold text-[#F8FAFC] tabular-nums">
                      {mInn1.battingTeamId === m.teamB.id
                        ? `${mInn1.runs}/${mInn1.wickets}`
                        : mInn2
                          ? `${mInn2.runs}/${mInn2.wickets}`
                          : '—'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
