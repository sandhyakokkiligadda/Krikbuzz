import { CheckCircle2, LogOut, Settings, Shield, UserCheck } from 'lucide-react';
import { useState } from 'react';
import type { PredictionEntry, UserPublic } from '../../shared/types.ts';
import { apiClient, getApiErrorMessage } from '../lib/api.ts';
import { KrikbuzzLogo, UserAvatar } from './TeamFlag.tsx';

interface AuthPanelProps {
  onAuthenticated: (user: UserPublic) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function AuthPanel({ onAuthenticated, onToast }: AuthPanelProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [favoriteTeam, setFavoriteTeam] = useState('India');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiClient.login(identifier, password);
        onAuthenticated(res.user);
        onToast(`Welcome back, ${res.user.displayName}.`, 'success');
      } else {
        const res = await apiClient.register({
          username,
          email,
          displayName,
          password,
          favoriteTeam,
        });
        onAuthenticated(res.user);
        onToast(`Account created! Welcome, ${res.user.displayName}.`, 'success');
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Authentication failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="kb-card rounded-2xl p-6 sm:p-7">
        <div className="flex flex-col items-center text-center mb-6">
          <KrikbuzzLogo />
          <h1 className="text-lg font-semibold text-[#F8FAFC] mt-4">
            {mode === 'login' ? 'Sign in to Krikbuzz Live' : 'Create your fan account'}
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1">
            Submit live predictions, climb the leaderboard, and join fan chat.
          </p>
        </div>

        <div className="flex p-1 rounded-xl bg-[#0A1122] border border-white/[0.08] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'login' ? 'bg-[#00E676] text-[#051310]' : 'text-[#94A3B8]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'register' ? 'bg-[#00E676] text-[#051310]' : 'text-[#94A3B8]'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-[#FF3B6B]/15 border border-[#FF3B6B]/40 px-3.5 py-2.5 text-xs text-[#FF3B6B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1.5">Email or username</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="aarav@krikbuzz.live"
                className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1.5">Display name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1.5">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="priya_fan"
                    className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1.5">Favorite team</label>
                  <select
                    value={favoriteTeam}
                    onChange={(e) => setFavoriteTeam(e.target.value)}
                    className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                  >
                    <option>India</option>
                    <option>Australia</option>
                    <option>England</option>
                    <option>South Africa</option>
                    <option>New Zealand</option>
                    <option>Pakistan</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
              className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl kb-btn-primary text-sm font-bold cursor-pointer disabled:opacity-50 mt-2"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        {mode === 'login' && (
          <div className="mt-5 pt-4 border-t border-white/[0.08] text-[11px] text-[#94A3B8] text-center">
            Demo account: <span className="font-mono text-[#F8FAFC]">aarav@krikbuzz.live</span> /{' '}
            <span className="font-mono text-[#F8FAFC]">Krikbuzz!2026</span>
          </div>
        )}
      </div>
    </div>
  );
}

interface ProfilePageProps {
  user: UserPublic | null;
  predictions: PredictionEntry[];
  onAuthenticated: (user: UserPublic) => void;
  onLogout: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ProfilePage({
  user,
  predictions,
  onAuthenticated,
  onLogout,
  onToast,
}: ProfilePageProps) {
  if (!user) {
    return <AuthPanel onAuthenticated={onAuthenticated} onToast={onToast} />;
  }

  const myPreds = predictions.filter((p) => p.userId === user.id);

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] tracking-tight">
          My Profile
        </h1>
        <button
          onClick={onLogout}
          className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-[#FF3B6B]/20 hover:text-[#FF3B6B] text-xs font-medium text-[#F8FAFC] flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>

      <section className="kb-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <UserAvatar src={user.avatarUrl} name={user.displayName} size="lg" />
          <div>
            <h2 className="text-lg font-semibold text-[#F8FAFC] flex items-center gap-2">
              {user.displayName}
              <UserCheck className="w-4 h-4 text-[#00E676]" />
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              @{user.username} · {user.email}
            </p>
            <p className="text-xs text-[#38BDF8] mt-1">Favorite team: {user.favoriteTeam}</p>
          </div>
        </div>
        <div className="text-left sm:text-right font-mono tabular-nums">
          <div className="text-xs font-sans text-[#94A3B8]">Global Rank</div>
          <div className="font-display text-4xl font-bold text-[#FACC15]">#{user.rank}</div>
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Points', value: user.points, accent: 'text-[#FACC15]' },
          { label: 'Weekly Points', value: user.weeklyPoints, accent: 'text-[#38BDF8]' },
          {
            label: 'Correct Calls',
            value: `${user.correctPredictions}/${user.totalPredictions}`,
            accent: 'text-[#F8FAFC]',
          },
          { label: 'Accuracy', value: `${user.accuracy.toFixed(1)}%`, accent: 'text-[#00E676]' },
        ].map((item) => (
          <div key={item.label} className="kb-card rounded-2xl p-4">
            <div className="text-xs text-[#94A3B8]">{item.label}</div>
            <div className={`font-display text-3xl font-bold tabular-nums mt-1 ${item.accent}`}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      <section className="kb-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-[#F8FAFC] mb-3">Your Prediction History</h3>
        {myPreds.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            No predictions placed yet. Visit Predictions to lock your first call.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {myPreds.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-[#F8FAFC]">{p.label}</div>
                  <div className="text-[11px] text-[#94A3B8]">Wager {p.pointsWager} pts</div>
                </div>
                <span
                  className={`font-mono font-semibold tabular-nums capitalize ${
                    p.status === 'won'
                      ? 'text-[#00E676]'
                      : p.status === 'lost'
                        ? 'text-[#FF3B6B]'
                        : 'text-[#FACC15]'
                  }`}
                >
                  {p.status === 'won' ? `+${p.pointsAwarded}` : p.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

interface SettingsPageProps {
  user: UserPublic | null;
  compactTables: boolean;
  notificationsEnabled: boolean;
  onToggleCompact: () => void;
  onToggleNotifications: () => void;
  onUserUpdated: (user: UserPublic) => void;
  onRequireAuth: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsPage({
  user,
  compactTables,
  notificationsEnabled,
  onToggleCompact,
  onToggleNotifications,
  onUserUpdated,
  onRequireAuth,
  onToast,
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [favoriteTeam, setFavoriteTeam] = useState(user?.favoriteTeam || 'India');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const updated = await apiClient.updateProfile({
        displayName: displayName.trim() || undefined,
        favoriteTeam,
        currentPassword: newPassword ? currentPassword : undefined,
        newPassword: newPassword || undefined,
      });
      if (updated) onUserUpdated(updated);
      setCurrentPassword('');
      setNewPassword('');
      onToast('Account preferences updated.', 'success');
    } catch (err) {
      onToast(getApiErrorMessage(err, 'Failed to update settings.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2 tracking-tight">
          <Settings className="w-6 h-6 text-[#00E676]" />
          Settings
        </h1>
        <p className="text-xs text-[#94A3B8] mt-1">
          Configure scorecard density, live alerts, and account security
        </p>
      </div>

      <section className="kb-card rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">Match Centre Preferences</h2>

        <div className="flex items-center justify-between gap-4 py-1">
          <div>
            <div className="text-sm font-medium text-[#F8FAFC]">Compact Scorecards</div>
            <p className="text-xs text-[#94A3B8]">
              Tighter row spacing on batting and bowling tables.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleCompact}
            aria-pressed={compactTables}
            className={`w-11 h-6 rounded-full p-0.5 cursor-pointer transition-colors ${
              compactTables ? 'bg-[#00E676]' : 'bg-[#060B18] border border-white/15'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                compactTables ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-1 border-t border-white/[0.06] pt-4">
          <div>
            <div className="text-sm font-medium text-[#F8FAFC]">Wicket &amp; Milestone Alerts</div>
            <p className="text-xs text-[#94A3B8]">
              Show subtle toast notifications on wickets and settled predictions.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleNotifications}
            aria-pressed={notificationsEnabled}
            className={`w-11 h-6 rounded-full p-0.5 cursor-pointer transition-colors ${
              notificationsEnabled ? 'bg-[#00E676]' : 'bg-[#060B18] border border-white/15'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                notificationsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      <section className="kb-card rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-2 mb-4">
          <Shield className="w-4 h-4 text-[#00E676]" />
          Account &amp; Security
        </h2>
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#94A3B8]">
              Sign in to edit your profile or update your password.
            </p>
            <button
              onClick={onRequireAuth}
              className="px-5 py-2.5 rounded-xl kb-btn-primary text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Display name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Favorite team</label>
                <select
                  value={favoriteTeam}
                  onChange={(e) => setFavoriteTeam(e.target.value)}
                  className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                >
                  <option>India</option>
                  <option>Australia</option>
                  <option>England</option>
                  <option>South Africa</option>
                  <option>New Zealand</option>
                  <option>Pakistan</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Current password (optional)
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  New password (min 8 chars)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#060B18] border border-white/[0.12] px-3.5 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00E676]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl kb-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
