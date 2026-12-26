import { Award, Medal, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LeaderboardEntry, UserPublic } from '../../shared/types.ts';
import { apiClient, getApiErrorMessage } from '../lib/api.ts';
import { UserAvatar } from './TeamFlag.tsx';

interface LeaderboardPageProps {
  user: UserPublic | null;
  onRequireAuth: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function LeaderboardPage({ user, onRequireAuth, onToast }: LeaderboardPageProps) {
  const [tab, setTab] = useState<'overall' | 'weekly' | 'myrank'>('overall');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<LeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(true);

  const period: 'overall' | 'weekly' = tab === 'weekly' ? 'weekly' : 'overall';

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient
      .getLeaderboard(period)
      .then((res) => {
        if (!active) return;
        setEntries(res.entries);
        setMyRank(res.myRank);
      })
      .catch((err) => {
        if (!active) return;
        onToast(getApiErrorMessage(err, 'Could not load leaderboard.'), 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, user?.points, onToast]);

  const topThree = entries.slice(0, 3);

  const getRankBadge = (rank: number) => {
    if (rank === 1) return 'bg-[#FACC15] text-[#1A1300] shadow-[0_0_16px_rgba(250,204,21,0.55)]';
    if (rank === 2) return 'bg-[#CBD5E1] text-[#0F172A]';
    if (rank === 3) return 'bg-[#FB923C] text-[#1A0D00]';
    return 'bg-white/[0.08] text-[#94A3B8]';
  };

  const getPodiumStyle = (rank: number) => {
    if (rank === 1)
      return 'border-[#FACC15]/55 bg-gradient-to-br from-[#FACC15]/16 via-[#101A33] to-[#0A1122] shadow-[0_0_32px_-12px_rgba(250,204,21,0.45)]';
    if (rank === 2)
      return 'border-[#38BDF8]/45 bg-gradient-to-br from-[#38BDF8]/14 via-[#101A33] to-[#0A1122]';
    return 'border-[#FB923C]/45 bg-gradient-to-br from-[#FB923C]/12 via-[#101A33] to-[#0A1122]';
  };

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Trophy className="w-5 h-5 text-[#FACC15]" />;
    if (rank === 2) return <Medal className="w-5 h-5 text-[#38BDF8]" />;
    return <Award className="w-5 h-5 text-[#FB923C]" />;
  };

  return (
    <div className="space-y-5">
      {/* Header + 3-Tab Pill Bar matching mockup */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2.5 tracking-tight">
            <Trophy className="w-6 h-6 text-[#FACC15]" />
            Leaderboard
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1">
            Rankings powered by verified live prediction points and accuracy
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-full bg-[#0A1122] border border-white/[0.1] w-fit">
          {[
            { id: 'overall', label: 'Overall' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'myrank', label: 'My Rank' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as 'overall' | 'weekly' | 'myrank')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                tab === item.id ? 'kb-btn-primary' : 'text-[#CBD5E1] hover:text-[#F8FAFC]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* My Ranking Highlight */}
      <section className="kb-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {user && myRank ? (
          <>
            <div className="flex items-center gap-3.5">
              <UserAvatar src={user.avatarUrl} name={user.displayName} size="md" />
              <div>
                <div className="text-xs text-[#94A3B8]">Your Standing ({period})</div>
                <div className="text-base font-semibold text-[#F8FAFC]">
                  Rank #{myRank.rank} · {myRank.displayName}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-6 font-mono text-xs tabular-nums">
              <div>
                <div className="text-[#94A3B8] font-sans">Points</div>
                <div className="text-lg font-bold text-[#FACC15]">{myRank.points}</div>
              </div>
              <div>
                <div className="text-[#94A3B8] font-sans">Correct</div>
                <div className="text-lg font-bold text-[#F8FAFC]">
                  {myRank.correctPredictions}/{myRank.totalPredictions}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8] font-sans">Accuracy</div>
                <div className="text-lg font-bold text-[#00E676]">{myRank.accuracy.toFixed(1)}%</div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="text-sm font-semibold text-[#F8FAFC]">Track your prediction ranking</div>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Sign in or create an account to earn points and appear on the leaderboard.
              </p>
            </div>
            <button
              onClick={onRequireAuth}
              className="px-5 py-2.5 rounded-xl kb-btn-primary text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </>
        )}
      </section>

      {tab !== 'myrank' && (
        <>
          {/* Top 3 Podium */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-36 rounded-2xl bg-[#101A33] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {topThree.map((entry) => (
                <div
                  key={entry.userId}
                  className={`rounded-2xl border p-5 flex flex-col justify-between ${getPodiumStyle(entry.rank)}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {getRankIcon(entry.rank)}
                      <span className="font-mono text-sm font-bold text-[#F8FAFC] tabular-nums">
                        #{entry.rank}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#94A3B8]">{entry.favoriteTeam}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <UserAvatar src={entry.avatarUrl} name={entry.displayName} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F8FAFC] truncate">
                        {entry.displayName}
                      </div>
                      <div className="text-xs text-[#94A3B8] truncate">@{entry.username}</div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between font-mono text-xs tabular-nums">
                    <span className="text-base font-bold text-[#FACC15]">{entry.points} pts</span>
                    <span className="text-[#00E676] font-semibold">
                      {entry.accuracy.toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Full Standings List matching mockup */}
          <section className="kb-card rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                Full Standings ({period === 'weekly' ? 'This Week' : 'All Time'})
              </h2>
              <span className="text-xs text-[#94A3B8]">{entries.length} predictors</span>
            </div>

            {entries.map((entry) => (
              <div
                key={entry.userId}
                className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border ${
                  entry.isCurrentUser
                    ? 'bg-[#00E676]/10 border-[#00E676]/40'
                    : 'bg-[#0A1122]/85 border-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${getRankBadge(entry.rank)}`}
                  >
                    {entry.rank}
                  </span>
                  <UserAvatar src={entry.avatarUrl} name={entry.displayName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F8FAFC] truncate">
                      {entry.displayName}
                      {entry.isCurrentUser && (
                        <span className="text-[#00E676] text-xs ml-1.5">(You)</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      @{entry.username} · {entry.favoriteTeam}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-5 font-mono text-xs tabular-nums shrink-0">
                  <span className="hidden sm:inline text-[#94A3B8]">
                    {entry.correctPredictions}/{entry.totalPredictions}
                  </span>
                  <span className="font-bold text-[#FACC15]">{entry.points} pts</span>
                  <span className="text-[#F8FAFC] w-12 text-right">
                    {entry.accuracy.toFixed(0)}%
                  </span>
                </div>
              </div>
            ))}

            {!loading && entries.length === 0 && (
              <div className="py-8 text-center text-xs text-[#94A3B8]">
                No leaderboard records yet.
              </div>
            )}

            <div className="mt-4 py-3 px-4 rounded-xl bg-gradient-to-r from-[#5B21B6]/50 via-[#6D28D9]/40 to-[#2F80ED]/35 border border-[#8B5CF6]/45 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#F8FAFC]">
              <Trophy className="w-4 h-4 text-[#FACC15]" />
              Top 3 Players Win Exciting Rewards!
            </div>
          </section>
        </>
      )}
    </div>
  );
}
