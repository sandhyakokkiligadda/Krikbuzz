import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, UserPublic } from '../../shared/types.ts';
import { apiClient, getApiErrorMessage } from '../lib/api.ts';
import { UserAvatar } from './TeamFlag.tsx';

const HERO_BACKDROP = '/src/assets/images/stadium_hero_backdrop_1798216978806.jpg';

interface CommunityPageProps {
  messages: ChatMessage[];
  onlineCount: number;
  user: UserPublic | null;
  loading: boolean;
  onMessageSent: (msg: ChatMessage) => void;
  onRequireAuth: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function CommunityPage({
  messages,
  onlineCount,
  user,
  loading,
  onMessageSent,
  onRequireAuth,
  onToast,
}: CommunityPageProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = draft.trim();
    if (text.length < 2) return;

    setSending(true);
    setErrorMsg(null);
    try {
      const saved = await apiClient.sendChatMessage('demo', text);
      onMessageSent(saved);
      setDraft('');
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Unable to post message.');
      setErrorMsg(msg);
      onToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] min-h-[540px] max-h-[820px]">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] flex items-center gap-2.5 tracking-tight">
            <MessageSquare className="w-6 h-6 text-[#00E676]" />
            Fan Community
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00E676]" />
            Real-time match discussion · Protected by Gemini moderation
          </p>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#00E676]/15 border border-[#00E676]/35 text-xs font-semibold text-[#00E676] font-mono tabular-nums shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#00E676] animate-pulse-live" />
          {onlineCount} Online
        </div>
      </div>

      <section className="relative flex-1 min-h-0 kb-card rounded-2xl flex flex-col overflow-hidden">
        <img
          src={HERO_BACKDROP}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060B18]/92 via-[#0A1122]/80 to-[#0A1122]/85 pointer-events-none" />

        {/* Messages Stream */}
        <div className="relative flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-14 rounded-xl bg-[#101A33] animate-pulse" />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="text-sm font-medium text-[#F8FAFC]">No fan messages yet</p>
              <p className="text-xs text-[#94A3B8] mt-1">
                Share your take on the match momentum to kick off the thread.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = Boolean(user && msg.userId === user.id);
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isMine ? 'flex-row-reverse' : ''}`}
                >
                  <UserAvatar src={msg.avatarUrl} name={msg.displayName} size="md" />
                  <div className={`max-w-[78%] ${isMine ? 'items-end text-right' : ''}`}>
                    <div
                      className={`flex items-center gap-2 text-[11px] mb-1 ${
                        isMine ? 'justify-end' : ''
                      }`}
                    >
                      <span className="font-semibold text-[#F8FAFC]">{msg.displayName}</span>
                      <span className="text-[#94A3B8] font-mono tabular-nums">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed inline-block text-left ${
                        isMine
                          ? 'bg-[#00E676] text-[#051310] font-semibold shadow-[0_6px_18px_-6px_rgba(0,230,118,0.45)]'
                          : 'bg-[#152242]/92 border border-white/[0.08] text-[#F8FAFC]'
                      }`}
                    >
                      {msg.message}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="relative p-4 border-t border-white/[0.08] bg-[#0A1122]/95">
          {errorMsg && <p className="text-xs text-[#FF3B6B] mb-2">{errorMsg}</p>}
          {user ? (
            <form onSubmit={handleSend} className="flex items-center gap-2.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={400}
                placeholder="Type a message..."
                className="flex-1 bg-[#060B18] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00E676]"
              />
              <button
                type="submit"
                disabled={sending || draft.trim().length < 2}
                className="w-11 h-11 rounded-xl kb-btn-primary flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#94A3B8]">
                Sign in to post messages in the live India vs Australia fan thread.
              </p>
              <button
                onClick={onRequireAuth}
                className="px-5 py-2.5 rounded-xl kb-btn-primary text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In to Chat
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
