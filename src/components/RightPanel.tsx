import { ArrowUpRight, MessageSquare, TrendingUp, Trophy } from 'lucide-react';
import type { ChatMessage, MatchRecord } from '../../shared/types.ts';
import { WinProbGauge } from './BroadcastWidgets.tsx';
import { UserAvatar } from './TeamFlag.tsx';

interface RightPanelProps {
  match: MatchRecord | null;
  chatMessages: ChatMessage[];
  onNavigate: (tab: string) => void;
}

export function RightPanel({ match, chatMessages, onNavigate }: RightPanelProps) {
  if (!match) {
    return (
      <aside className="hidden xl:flex flex-col gap-4 w-[320px] shrink-0 p-4 border-l border-white/[0.08] bg-[#120E17]">
        <div className="h-44 rounded-2xl bg-[#1A1421] animate-pulse" />
        <div className="h-36 rounded-2xl bg-[#1A1421] animate-pulse" />
        <div className="h-52 rounded-2xl bg-[#1A1421] animate-pulse" />
      </aside>
    );
  }

  const activeInn =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];
  const topBatters = [...activeInn.battingCard]
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 3);
  const maxRuns = Math.max(1, ...topBatters.map((b) => b.runs));

  const topBowlers = [...activeInn.bowlingCard]
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, 2);

  const momentumPct = Math.round((match.analytics.momentum + 100) / 2);

  return (
    <aside className="hidden xl:flex flex-col gap-4 w-[320px] shrink-0 p-4 border-l border-white/[0.08] bg-[#120E17]/95 overflow-y-auto">
      {/* Semi-Circular Win Probability Arc Gauge */}
      <section className="kb-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-[#F5F7FA]">Win Probability</h3>
          <button
            onClick={() => onNavigate('predictions')}
            className="text-xs text-[#FF5A1F] hover:text-[#FFC933] flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
          >
            Details <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <WinProbGauge match={match} />

        <p className="mt-2.5 text-[11px] text-[#ABA0B5] text-center leading-relaxed">
          Live resource &amp; pace estimate
        </p>
      </section>

      {/* Match Momentum */}
      <section className="kb-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-[#F5F7FA] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#FFC933]" />
            Momentum
          </h3>
          <span className="text-xs font-semibold text-[#FFC933]">{match.analytics.momentumLabel}</span>
        </div>

        <div className="relative h-2.5 rounded-full bg-gradient-to-r from-[#FACC15]/30 via-white/10 to-[#FF5A1F]/30 overflow-hidden mb-2">
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/40 z-10" />
          <div
            className="absolute top-0 bottom-0 w-3.5 -ml-1.75 rounded-full bg-[#FFC933] shadow-[0_0_12px_rgba(255, 201, 51,0.85)] transition-all duration-500"
            style={{ left: `${Math.max(5, Math.min(95, momentumPct))}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-[#ABA0B5] font-mono tabular-nums">
          <span>{match.teamB.shortCode}</span>
          <span>Even</span>
          <span>{match.teamA.shortCode}</span>
        </div>
        <div className="mt-3 pt-3 border-t border-white/[0.08] grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="text-[#ABA0B5]">Projected</div>
            <div className="font-display text-2xl font-bold text-[#F5F7FA] tabular-nums leading-tight">
              {match.analytics.projectedScore}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[#ABA0B5]">Par Score</div>
            <div className="font-display text-2xl font-bold text-[#38BDF8] tabular-nums leading-tight">
              {match.analytics.parScore}
            </div>
          </div>
        </div>
      </section>

      {/* Top Performers with progress bars */}
      <section className="kb-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-[#F5F7FA] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#FACC15]" />
            Top Performers
          </h3>
          <button
            onClick={() => onNavigate('live')}
            className="text-xs text-[#ABA0B5] hover:text-[#F5F7FA] cursor-pointer whitespace-nowrap"
          >
            Full card
          </button>
        </div>

        <div className="space-y-3">
          {topBatters.map((b, idx) => (
            <div key={b.playerId} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#F5F7FA] truncate pr-2">
                  {b.name}
                  {b.isOnStrike ? ' *' : ''}
                </span>
                <span className="font-mono font-bold text-[#FF5A1F] tabular-nums shrink-0">
                  {b.runs} <span className="text-[#ABA0B5] font-normal">({b.balls})</span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    idx === 0 ? 'bg-gradient-to-r from-[#38BDF8] to-[#FF5A1F]' : 'bg-[#FF5A1F]/65'
                  }`}
                  style={{ width: `${Math.max(8, Math.round((b.runs / maxRuns) * 100))}%` }}
                />
              </div>
              <div className="text-[10px] text-[#ABA0B5] font-mono tabular-nums">
                {b.fours}×4 · {b.sixes}×6 · SR {b.strikeRate.toFixed(0)}
              </div>
            </div>
          ))}
        </div>

        {topBowlers.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/[0.08] space-y-2">
            <div className="text-[11px] text-[#ABA0B5] font-medium">Leading Bowlers</div>
            {topBowlers.map((bw) => (
              <div key={bw.playerId} className="flex items-center justify-between text-xs">
                <span className="text-[#F5F7FA] truncate pr-2">{bw.name}</span>
                <span className="font-mono font-semibold tabular-nums text-[#FACC15] shrink-0">
                  {bw.wickets}/{bw.runs}{' '}
                  <span className="text-[#ABA0B5] font-normal">({bw.overs})</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Fan Activity */}
      <section className="kb-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-[#F5F7FA] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#FF5A1F]" />
            Fan Pulse
          </h3>
          <button
            onClick={() => onNavigate('community')}
            className="text-xs text-[#FF5A1F] hover:text-[#FFC933] cursor-pointer whitespace-nowrap"
          >
            Join Chat
          </button>
        </div>

        <div className="space-y-3">
          {chatMessages.slice(-3).map((msg) => (
            <div key={msg.id} className="flex items-start gap-2.5">
              <UserAvatar src={msg.avatarUrl} name={msg.displayName} size="sm" />
              <div className="min-w-0 flex-1">
                <span className="text-xs font-semibold text-[#F5F7FA] block truncate">
                  {msg.displayName}
                </span>
                <p className="text-xs text-[#ABA0B5] line-clamp-2 mt-0.5 leading-relaxed">
                  {msg.message}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
