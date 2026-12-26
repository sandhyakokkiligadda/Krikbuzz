import {
  Bell,
  Bot,
  CheckSquare,
  Home,
  MessageSquare,
  Radio,
  Search,
  Settings,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BallEvent,
  ChatMessage,
  MatchRecord,
  PredictionEntry,
  UserPublic,
} from '../shared/types.ts';
import { AskMatchPage } from './components/AskMatchPage.tsx';
import { ProfilePage, SettingsPage } from './components/AuthProfilePages.tsx';
import { CommunityPage } from './components/CommunityPage.tsx';
import { LeaderboardPage } from './components/LeaderboardPage.tsx';
import { LiveMatchPage } from './components/LiveMatchPage.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import { PredictionsPage } from './components/PredictionsPage.tsx';
import { KrikbuzzLogo, TeamFlag, UserAvatar } from './components/TeamFlag.tsx';
import { apiClient, getApiErrorMessage } from './lib/api.ts';
import { useMatchSocket } from './lib/useMatchSocket.ts';

type NavTab =
  | 'overview'
  | 'live'
  | 'predictions'
  | 'leaderboard'
  | 'community'
  | 'ask'
  | 'profile'
  | 'settings';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface NotificationItem {
  id: string;
  text: string;
  time: string;
  read: boolean;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'live', label: 'Live Match', icon: Radio },
  { id: 'predictions', label: 'Predictions', icon: CheckSquare },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'community', label: 'Fan Community', icon: MessageSquare },
  { id: 'ask', label: 'Ask the Match', icon: Bot },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'live', label: 'Live', icon: Radio },
  { id: 'predictions', label: 'Predict', icon: CheckSquare },
  { id: 'community', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask', icon: Bot },
];

const HERO_BACKDROP = '/src/assets/images/stadium_hero_backdrop_1798216978806.jpg';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>('demo');
  const [ballsByMatch, setBallsByMatch] = useState<Record<string, BallEvent[]>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState<boolean>(true);
  const [predictions, setPredictions] = useState<PredictionEntry[]>([]);
  const [user, setUser] = useState<UserPublic | null>(null);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [compactTables, setCompactTables] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kb_compact') === 'true';
    } catch {
      return false;
    }
  });
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kb_alerts') !== 'false';
    } catch {
      return true;
    }
  });

  const pushToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const pushNotification = useCallback((text: string) => {
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}-${Math.random()}`,
        text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false,
      },
      ...prev.slice(0, 14),
    ]);
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const [matchesRes, demoBallsRes, chatRes, predsRes, meUser] = await Promise.all([
          apiClient.getMatches(),
          apiClient.getBalls('demo', 0, 120),
          apiClient.getChatMessages('demo'),
          apiClient.getPredictions(),
          apiClient.me().catch(() => null),
        ]);
        if (!active) return;
        setMatches(matchesRes.matches);
        setBallsByMatch({ demo: demoBallsRes.balls });
        setChatMessages(chatRes.messages);
        setPredictions(predsRes);
        setUser(meUser);
      } catch (err) {
        if (!active) return;
        setLoadError(getApiErrorMessage(err, 'Unable to load live match data.'));
      } finally {
        if (active) {
          setLoadingInitial(false);
          setChatLoading(false);
        }
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedMatchId || ballsByMatch[selectedMatchId]) return;
    apiClient
      .getBalls(selectedMatchId, 0, 80)
      .then((res) => {
        setBallsByMatch((prev) => ({ ...prev, [selectedMatchId]: res.balls }));
      })
      .catch(() => {});
  }, [selectedMatchId, ballsByMatch]);

  const handleMatchUpdate = useCallback((updated: MatchRecord) => {
    setMatches((prev) => {
      const idx = prev.findIndex((m) => m.id === updated.id);
      if (idx === -1) return [...prev, updated];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  const handleBallsReceived = useCallback(
    (incoming: BallEvent[], replace = false) => {
      if (incoming.length === 0 && !replace) return;
      const targetId = incoming[0]?.matchId || 'demo';
      setBallsByMatch((prev) => {
        const existing = replace ? [] : prev[targetId] || [];
        const ids = new Set(existing.map((b) => b.id));
        const merged = [...existing];
        for (const b of incoming) {
          if (!ids.has(b.id)) {
            merged.push(b);
            ids.add(b.id);
          }
        }
        merged.sort((a, b) => a.seq - b.seq);
        return { ...prev, [targetId]: merged.slice(-200) };
      });

      if (!replace && incoming.length === 1) {
        const b = incoming[0];
        if (b.isWicket) {
          const msg = `Wicket! ${b.dismissedBatterName ?? 'Batter'} (${b.overLabel}) · ${b.scoreSnapshot}`;
          pushNotification(msg);
          if (notificationsEnabled) pushToast(msg, 'error');
        } else if (b.runsOffBat === 6) {
          const msg = `Six by ${b.batterName}! (${b.overLabel}) · ${b.scoreSnapshot}`;
          pushNotification(msg);
        }
      }
    },
    [notificationsEnabled, pushNotification, pushToast],
  );

  const handleCommentaryUpdated = useCallback((ballId: string, text: string) => {
    setBallsByMatch((prev) => {
      const demoBalls = prev.demo;
      if (!demoBalls) return prev;
      return {
        ...prev,
        demo: demoBalls.map((b) =>
          b.id === ballId ? { ...b, commentary: text, aiEnhanced: true } : b,
        ),
      };
    });
  }, []);

  const handleChatMessage = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg];
    });
  }, []);

  const handlePredictionResolved = useCallback(
    (pred: PredictionEntry) => {
      setPredictions((prev) => prev.map((p) => (p.id === pred.id ? pred : p)));
      const note =
        pred.status === 'won'
          ? `Prediction won: ${pred.label} (+${pred.pointsAwarded} pts)`
          : `Prediction settled: ${pred.label}`;
      pushNotification(note);
      if (notificationsEnabled) {
        pushToast(note, pred.status === 'won' ? 'success' : 'info');
      }
      apiClient.me().then((u) => u && setUser(u)).catch(() => {});
    },
    [notificationsEnabled, pushNotification, pushToast],
  );

  const { connectionState, onlineCount } = useMatchSocket({
    matchId: 'demo',
    onMatchUpdate: handleMatchUpdate,
    onBallsReceived: handleBallsReceived,
    onCommentaryUpdated: handleCommentaryUpdated,
    onChatMessage: handleChatMessage,
    onPredictionResolved: handlePredictionResolved,
  });

  const demoMatch = useMemo(
    () => matches.find((m) => m.id === 'demo') ?? matches[0] ?? null,
    [matches],
  );

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) ?? demoMatch,
    [matches, selectedMatchId, demoMatch],
  );

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.tournament.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q) ||
        m.teamA.shortCode.toLowerCase().includes(q) ||
        m.teamB.shortCode.toLowerCase().includes(q),
    );
  }, [matches, searchQuery]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleNavigate = (tab: string) => {
    setActiveTab(tab as NavTab);
    setNotifOpen(false);
    setSearchOpen(false);
  };

  const handleViewMatch = (matchId: string) => {
    setSelectedMatchId(matchId);
    setActiveTab('live');
    setSearchOpen(false);
    setSearchQuery('');
  };

  const handleToggleCompact = () => {
    setCompactTables((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kb_compact', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleToggleNotifications = () => {
    setNotificationsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kb_alerts', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleLogout = async () => {
    try {
      await apiClient.logout();
      setUser(null);
      pushToast('Signed out of Krikbuzz Live.', 'info');
    } catch (err) {
      pushToast(getApiErrorMessage(err, 'Failed to sign out.'), 'error');
    }
  };

  const demoActiveInn = demoMatch
    ? demoMatch.currentInningsNumber === 2 && demoMatch.innings[1]
      ? demoMatch.innings[1]
      : demoMatch.innings[0]
    : null;
  const demoBattingCode =
    demoMatch && demoActiveInn
      ? demoActiveInn.battingTeamId === demoMatch.teamA.id
        ? demoMatch.teamA.shortCode
        : demoMatch.teamB.shortCode
      : '';

  return (
    <div className="min-h-screen bg-transparent text-[#F8FAFC] flex">
      {/* Desktop Left Sidebar matching mockup */}
      <aside className="hidden lg:flex flex-col w-[238px] shrink-0 border-r border-white/[0.08] bg-[#090F20]/95 backdrop-blur-md sticky top-0 h-screen">
        <div className="h-[72px] px-5 flex items-center border-b border-white/[0.06]">
          <button onClick={() => setActiveTab('overview')} className="cursor-pointer">
            <KrikbuzzLogo />
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-[#00E676] to-[#00C866]/85 text-[#041410] font-semibold shadow-[0_8px_22px_-8px_rgba(0,230,118,0.65)]'
                    : 'text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'live' && !isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00E676]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Play · Predict · Win Trophy Promo Card */}
        <div className="p-3.5">
          <button
            onClick={() => handleNavigate('predictions')}
            className="w-full relative overflow-hidden rounded-2xl border border-[#00E676]/25 bg-[#0C142B] p-4 text-center cursor-pointer group hover:border-[#00E676]/55"
          >
            <img
              src={HERO_BACKDROP}
              alt="Cricket stadium trophy backdrop"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060B18]/95 via-[#0A1122]/60 to-[#0A1122]/30" />
            <div className="relative flex flex-col items-center gap-2 py-1">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#FACC15]/30 to-[#D97706]/10 border border-[#FACC15]/50 flex items-center justify-center shadow-[0_0_24px_-4px_rgba(250,204,21,0.55)]">
                <Trophy className="w-6 h-6 text-[#FACC15]" />
              </div>
              <div className="text-[11px] font-semibold tracking-wide text-[#F8FAFC] whitespace-nowrap">
                Play · Predict · Win
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column (Header + Wide Viewport) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-30 h-15 lg:h-[68px] px-4 lg:px-6 border-b border-white/[0.07] bg-[#090F20]/88 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              onClick={() => setActiveTab('overview')}
              className="lg:hidden cursor-pointer shrink-0"
              aria-label="Krikbuzz Live home"
            >
              <KrikbuzzLogo compact />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search matches..."
                className="w-full bg-[#101A33]/90 border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00E676]"
              />

              {searchOpen && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#101A33] border border-white/[0.14] shadow-2xl overflow-hidden z-40">
                  {filteredMatches.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#94A3B8]">No matches found.</div>
                  ) : (
                    filteredMatches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onMouseDown={() => handleViewMatch(m.id)}
                        className="w-full px-4 py-2.5 text-left hover:bg-white/[0.06] flex items-center justify-between gap-2 cursor-pointer border-b border-white/[0.06] last:border-0"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamFlag flagCode={m.teamA.flagCode} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#F8FAFC] truncate">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-[#94A3B8] truncate">
                              {m.format} · {m.venue}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            m.status === 'live' ? 'text-[#00E676]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {m.status === 'live' ? 'Live' : m.status === 'innings_break' ? 'Break' : 'Done'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Mini Live Score Ticker when viewing other tabs */}
            {demoMatch && demoActiveInn && activeTab !== 'overview' && (
              <button
                onClick={() => handleViewMatch(demoMatch.id)}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#00E676]/12 border border-[#00E676]/35 hover:bg-[#00E676]/20 text-xs font-mono tabular-nums cursor-pointer shrink-0"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse-live" />
                <span className="text-[#F8FAFC] font-semibold">
                  {demoBattingCode} {demoActiveInn.runs}/{demoActiveInn.wickets}
                </span>
                <span className="text-[#94A3B8]">({demoActiveInn.overs})</span>
              </button>
            )}

            {/* Live indicator */}
            {activeTab === 'overview' && (
              <div
                className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00E676]/12 border border-[#00E676]/30 text-xs shrink-0"
                title={`${onlineCount} active viewer${onlineCount !== 1 ? 's' : ''}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    connectionState === 'connected'
                      ? 'bg-[#00E676] animate-pulse-live'
                      : 'bg-[#FACC15]'
                  }`}
                />
                <span className="font-semibold text-[#00E676] whitespace-nowrap">
                  {connectionState === 'connected' ? 'LIVE' : 'SYNC'}
                </span>
              </div>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                }}
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-xl bg-[#101A33] border border-white/[0.1] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#00E676]/40 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF3B6B]" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#101A33] border border-white/[0.14] shadow-2xl overflow-hidden z-40">
                  <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F8FAFC]">Match Alerts</span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#94A3B8]">
                        Wickets, sixes, and settled predictions appear here in real time.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="px-4 py-2.5 text-xs">
                          <div className="text-[#F8FAFC] leading-snug">{n.text}</div>
                          <div className="text-[11px] font-mono text-[#94A3B8] mt-1">{n.time}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Circular Profile Button */}
            <button
              onClick={() => setActiveTab('profile')}
              className="flex items-center gap-2 rounded-full bg-[#101A33] border border-white/[0.12] pl-1 pr-3 py-1 hover:border-[#00E676]/50 cursor-pointer shrink-0"
            >
              <UserAvatar src={user?.avatarUrl} name={user?.displayName || 'Guest'} size="sm" />
              <span className="hidden sm:inline text-xs font-medium text-[#F8FAFC] whitespace-nowrap">
                {user ? user.username : 'Sign In'}
              </span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6 pb-24 lg:pb-10 max-w-[1320px] w-full mx-auto">
          {loadingInitial ? (
            <div className="space-y-4">
              <div className="h-64 rounded-3xl bg-[#101A33] animate-pulse" />
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[1, 2, 3, 4, 5, 6].map((k) => (
                  <div key={k} className="h-20 rounded-2xl bg-[#101A33] animate-pulse" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((k) => (
                  <div key={k} className="h-36 rounded-2xl bg-[#101A33] animate-pulse" />
                ))}
              </div>
            </div>
          ) : loadError || !demoMatch || !activeMatch ? (
            <div className="rounded-2xl bg-[#101A33] border border-[#FF3B6B]/40 p-8 text-center">
              <p className="text-sm font-semibold text-[#FF3B6B]">Unable to connect to match feed</p>
              <p className="text-xs text-[#94A3B8] mt-1">{loadError || 'Match data unavailable.'}</p>
              <button
                onClick={() => window.location.reload()}
                className="mt-4 px-5 py-2.5 rounded-xl kb-btn-primary text-xs font-bold cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewPage
                  match={demoMatch}
                  allMatches={matches}
                  balls={ballsByMatch.demo || []}
                  connectionState={connectionState}
                  onViewMatch={handleViewMatch}
                  onNavigate={handleNavigate}
                  onInsightUpdated={(insight) =>
                    handleMatchUpdate({ ...demoMatch, aiInsight: insight })
                  }
                  onToast={pushToast}
                />
              )}
              {activeTab === 'live' && (
                <LiveMatchPage
                  matches={matches}
                  activeMatch={activeMatch}
                  balls={ballsByMatch[activeMatch.id] || []}
                  connectionState={connectionState}
                  compactTables={compactTables}
                  onSelectMatch={(id) => setSelectedMatchId(id)}
                  onBackHome={() => setActiveTab('overview')}
                />
              )}
              {activeTab === 'predictions' && (
                <PredictionsPage
                  match={demoMatch}
                  user={user}
                  predictions={predictions}
                  onAnalyticsUpdated={(analytics) =>
                    handleMatchUpdate({ ...demoMatch, analytics })
                  }
                  onPredictionCreated={(prediction, updatedUser) => {
                    setPredictions((prev) => [prediction, ...prev]);
                    setUser(updatedUser);
                  }}
                  onRequireAuth={() => setActiveTab('profile')}
                  onToast={pushToast}
                />
              )}
              {activeTab === 'leaderboard' && (
                <LeaderboardPage
                  user={user}
                  onRequireAuth={() => setActiveTab('profile')}
                  onToast={pushToast}
                />
              )}
              {activeTab === 'community' && (
                <CommunityPage
                  messages={chatMessages}
                  onlineCount={onlineCount}
                  user={user}
                  loading={chatLoading}
                  onMessageSent={handleChatMessage}
                  onRequireAuth={() => setActiveTab('profile')}
                  onToast={pushToast}
                />
              )}
              {activeTab === 'ask' && <AskMatchPage match={demoMatch} />}
              {activeTab === 'profile' && (
                <ProfilePage
                  user={user}
                  predictions={predictions}
                  onAuthenticated={(u) => {
                    setUser(u);
                    setActiveTab('overview');
                  }}
                  onLogout={handleLogout}
                  onToast={pushToast}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsPage
                  user={user}
                  compactTables={compactTables}
                  notificationsEnabled={notificationsEnabled}
                  onToggleCompact={handleToggleCompact}
                  onToggleNotifications={handleToggleNotifications}
                  onUserUpdated={setUser}
                  onRequireAuth={() => setActiveTab('profile')}
                  onToast={pushToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-15 border-t border-white/[0.08] bg-[#090F20]/95 backdrop-blur flex items-center justify-around px-2">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-[56px] py-1.5 rounded-xl cursor-pointer ${
                isActive ? 'text-[#00E676]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="w-4.5 h-4.5" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Stack */}
      <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl px-4 py-2.5 text-xs font-medium shadow-lg border animate-ball-pop ${
              t.tone === 'success'
                ? 'bg-[#0A1122] border-[#00E676]/50 text-[#00E676]'
                : t.tone === 'error'
                  ? 'bg-[#0A1122] border-[#FF3B6B]/50 text-[#FF3B6B]'
                  : 'bg-[#0A1122] border-white/15 text-[#F8FAFC]'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
