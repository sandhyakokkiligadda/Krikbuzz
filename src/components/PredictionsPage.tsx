import { CheckCircle2, Clock, Info, RefreshCw, Sparkles, TrendingUp, XCircle } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MatchRecord, PredictionEntry, UserPublic } from '../../shared/types.ts';
import { apiClient, getApiErrorMessage } from '../lib/api.ts';
import { DualWinProbRings } from './BroadcastWidgets.tsx';
import { TeamFlag } from './TeamFlag.tsx';

interface PredictionsPageProps {
  match: MatchRecord;
  user: UserPublic | null;
  predictions: PredictionEntry[];
  onAnalyticsUpdated: (analytics: MatchRecord['analytics']) => void;
  onPredictionCreated: (prediction: PredictionEntry, updatedUser: UserPublic) => void;
  onRequireAuth: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function PredictionsPage({
  match,
  user,
  predictions,
  onAnalyticsUpdated,
  onPredictionCreated,
  onRequireAuth,
  onToast,
}: PredictionsPageProps) {
  const [explaining, setExplaining] = useState(false);
  const [market, setMarket] = useState<'match_winner' | 'next_over_runs' | 'wicket_next_12'>(
    'match_winner',
  );
  const [selection, setSelection] = useState<string>(match.teamA.id);
  const [wager, setWager] = useState<number>(100);
  const [submitting, setSubmitting] = useState(false);

  const a = match.analytics;
  const activeInn =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];
  const nextOverNum = Math.floor(activeInn.legalBalls / 6) + 1;

  const handleExplain = async () => {
    setExplaining(true);
    try {
      const updated = await apiClient.explainPrediction(match.id);
      onAnalyticsUpdated(updated);
      onToast(
        updated.explanationSource === 'ai'
          ? 'Generated fresh explanation with Gemini AI.'
          : 'Updated analytical breakdown.',
        'success',
      );
    } catch (err) {
      onToast(getApiErrorMessage(err, 'Could not refresh explanation.'), 'error');
    } finally {
      setExplaining(false);
    }
  };

  const handleMarketChange = (next: 'match_winner' | 'next_over_runs' | 'wicket_next_12') => {
    setMarket(next);
    if (next === 'match_winner') setSelection(match.teamA.id);
    else if (next === 'next_over_runs') setSelection('7-11');
    else setSelection('yes');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.createPrediction({
        matchId: match.id,
        market,
        selection,
        pointsWager: wager,
      });
      onPredictionCreated(res.prediction, res.user);
      onToast(`Prediction locked: ${res.prediction.label}`, 'success');
    } catch (err) {
      onToast(getApiErrorMessage(err, 'Could not submit prediction.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const rrCompareData = [
    { name: 'Current RR', rate: a.currentRunRate },
    { name: 'Required RR', rate: a.requiredRunRate ?? a.currentRunRate },
    {
      name: 'Par RR',
      rate: Math.round((a.parScore / Math.max(1, activeInn.legalBalls / 6)) * 100) / 100,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2.5 tracking-tight">
            <TrendingUp className="w-6 h-6 text-[#00E676]" />
            Match Predictions
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1">
            Transparent resource &amp; run-rate probability model for {match.title}
          </p>
        </div>
        <span className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#FACC15]" />
          Estimates only — not guaranteed outcomes
        </span>
      </div>

      {/* Main Dual Rings + Match Situation + Prediction Slip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 kb-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <DualWinProbRings match={match} />

          <div className="rounded-xl bg-[#0A1122] border border-white/[0.08] p-3.5">
            <div className="text-xs font-semibold text-[#00E676]">Match Situation</div>
            <p className="text-sm text-[#E2E8F0] mt-1 leading-relaxed">{a.matchSituation}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#0A1122] border border-white/[0.07] p-3">
              <div className="text-[#94A3B8]">Momentum</div>
              <div className="font-semibold text-[#00E676] mt-1">{a.momentumLabel}</div>
            </div>
            <div className="rounded-xl bg-[#0A1122] border border-white/[0.07] p-3">
              <div className="text-[#94A3B8]">Projected Score</div>
              <div className="font-mono text-base font-bold text-[#F8FAFC] tabular-nums mt-0.5">
                {a.projectedScore}
              </div>
            </div>
            <div className="rounded-xl bg-[#0A1122] border border-white/[0.07] p-3">
              <div className="text-[#94A3B8]">Current / Req RR</div>
              <div className="font-mono font-semibold text-[#38BDF8] tabular-nums mt-1">
                {a.currentRunRate.toFixed(2)} /{' '}
                {a.requiredRunRate !== null ? a.requiredRunRate.toFixed(2) : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-[#0A1122] border border-white/[0.07] p-3">
              <div className="text-[#94A3B8]">Par Score</div>
              <div className="font-mono text-base font-bold text-[#A78BFA] tabular-nums mt-0.5">
                {a.parScore}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium text-[#C4B5FD]">
                <Sparkles className="w-3.5 h-3.5" />
                Model Explanation · {a.explanationSource === 'ai' ? 'Gemini AI' : 'Formula Summary'}
              </div>
              <p className="text-xs sm:text-sm text-[#E2E8F0] leading-relaxed">{a.explanation}</p>
            </div>
            <button
              onClick={handleExplain}
              disabled={explaining}
              className="px-3.5 py-2 rounded-xl bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 hover:bg-[#8B5CF6]/30 text-xs font-semibold text-[#E9D5FF] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${explaining ? 'animate-spin' : ''}`} />
              Explain with Gemini
            </button>
          </div>
        </section>

        {/* Interactive Fan Prediction Slip */}
        <section className="lg:col-span-5 kb-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#F8FAFC]">Submit Live Prediction</h2>
              {user && (
                <span className="text-xs font-mono font-bold text-[#FACC15] tabular-nums">
                  {user.points} pts
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex gap-1 p-1 rounded-xl bg-[#0A1122] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => handleMarketChange('match_winner')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    market === 'match_winner' ? 'bg-[#00E676] text-[#051310]' : 'text-[#94A3B8]'
                  }`}
                >
                  Winner
                </button>
                <button
                  type="button"
                  onClick={() => handleMarketChange('next_over_runs')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    market === 'next_over_runs' ? 'bg-[#00E676] text-[#051310]' : 'text-[#94A3B8]'
                  }`}
                >
                  Over {nextOverNum} Runs
                </button>
                <button
                  type="button"
                  onClick={() => handleMarketChange('wicket_next_12')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    market === 'wicket_next_12' ? 'bg-[#00E676] text-[#051310]' : 'text-[#94A3B8]'
                  }`}
                >
                  Next 12b W
                </button>
              </div>

              {market === 'match_winner' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {[match.teamA, match.teamB].map((team) => (
                    <button
                      type="button"
                      key={team.id}
                      onClick={() => setSelection(team.id)}
                      className={`p-3.5 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer ${
                        selection === team.id
                          ? 'border-[#00E676] bg-[#00E676]/12 shadow-[0_0_20px_-8px_rgba(0,230,118,0.45)]'
                          : 'border-white/[0.08] bg-[#0A1122] hover:bg-[#162344]'
                      }`}
                    >
                      <TeamFlag flagCode={team.flagCode} size="sm" />
                      <div>
                        <div className="text-xs font-semibold text-[#F8FAFC]">{team.name}</div>
                        <div className="text-[11px] font-mono text-[#00E676] tabular-nums">
                          {team.id === match.teamA.id ? a.teamAProb : a.teamBProb}% est.
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {market === 'next_over_runs' && (
                <div className="grid grid-cols-3 gap-2">
                  {['0-6', '7-11', '12+'].map((range) => (
                    <button
                      type="button"
                      key={range}
                      onClick={() => setSelection(range)}
                      className={`py-3 rounded-xl border text-xs font-mono font-bold cursor-pointer ${
                        selection === range
                          ? 'border-[#00E676] bg-[#00E676]/12 text-[#00E676]'
                          : 'border-white/[0.08] bg-[#0A1122] text-[#F8FAFC]'
                      }`}
                    >
                      {range} runs
                    </button>
                  ))}
                </div>
              )}

              {market === 'wicket_next_12' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'yes', label: 'Yes — Wicket falls' },
                    { id: 'no', label: 'No — Safe next 12b' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setSelection(opt.id)}
                      className={`py-3 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                        selection === opt.id
                          ? 'border-[#00E676] bg-[#00E676]/12 text-[#00E676]'
                          : 'border-white/[0.08] bg-[#0A1122] text-[#F8FAFC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="text-xs text-[#94A3B8] shrink-0">Points wager</label>
                <div className="flex items-center gap-1.5">
                  {[50, 100, 200].map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      onClick={() => setWager(amt)}
                      className={`px-3.5 py-1.5 rounded-lg font-mono text-xs cursor-pointer tabular-nums ${
                        wager === amt
                          ? 'bg-[#FACC15] text-[#1A1300] font-bold'
                          : 'bg-[#0A1122] border border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {amt}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || match.status === 'completed'}
                className="w-full py-3 rounded-xl kb-btn-primary text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {!user
                  ? 'Sign In to Place Prediction →'
                  : submitting
                    ? 'Locking prediction...'
                    : 'Submit Prediction →'}
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="kb-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-[#F8FAFC] mb-1">Win Probability History</h2>
          <p className="text-xs text-[#94A3B8] mb-4">
            Ball-by-ball shift between {match.teamA.shortCode} and {match.teamB.shortCode}
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={a.winProbHistory}>
                <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
                <XAxis dataKey="overLabel" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} width={34} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1122',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="teamAProb" name={`${match.teamA.shortCode} %`} stroke="#00E676" strokeWidth={2.4} dot={false} />
                <Line type="monotone" dataKey="teamBProb" name={`${match.teamB.shortCode} %`} stroke="#38BDF8" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="kb-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-[#F8FAFC] mb-1">Scoring Progression</h2>
          <p className="text-xs text-[#94A3B8] mb-4">Cumulative runs by over across both innings</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={a.scoringProgression}>
                <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
                <XAxis dataKey="over" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1122',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="teamA" name={match.teamA.shortCode} stroke="#00E676" strokeWidth={2.4} dot={false} connectNulls />
                <Line type="monotone" dataKey="teamB" name={match.teamB.shortCode} stroke="#8B5CF6" strokeWidth={2.2} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Run-Rate Bar + Recent Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="kb-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-[#F8FAFC] mb-1">Run-Rate Comparison</h2>
          <p className="text-xs text-[#94A3B8] mb-4">Current pace vs required rate and modeled par pace</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rrCompareData}>
                <CartesianGrid stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1122',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="rate" name="Runs/Over" fill="#00E676" radius={[8, 8, 0, 0]} maxBarSize={64} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="kb-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-[#F8FAFC] mb-3">Recent Match Predictions</h2>
          {predictions.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-4">
              No predictions submitted yet. Lock your first call above to climb the leaderboard.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-52 overflow-y-auto pr-1">
              {predictions.slice(0, 8).map((pred) => (
                <div key={pred.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[#F8FAFC] truncate">{pred.label}</div>
                    <div className="text-[11px] text-[#94A3B8] mt-0.5">
                      @{pred.username} · Wager {pred.pointsWager} pts
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                    {pred.status === 'won' && (
                      <span className="inline-flex items-center gap-1 text-[#00E676]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> +{pred.pointsAwarded}
                      </span>
                    )}
                    {pred.status === 'lost' && (
                      <span className="inline-flex items-center gap-1 text-[#FF3B6B]">
                        <XCircle className="w-3.5 h-3.5" /> Missed
                      </span>
                    )}
                    {pred.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 text-[#FACC15]">
                        <Clock className="w-3.5 h-3.5" /> Live
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
