import { AlertCircle, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AskMessage, MatchRecord } from '../../shared/types.ts';
import { apiClient, getApiErrorMessage } from '../lib/api.ts';

const AI_AVATAR = '/src/assets/images/ai_assistant_avatar_1798216976402.jpg';

const SUGGESTED_QUESTIONS = [
  'Current Score',
  'Top Scorer',
  'Run Rate',
  'Runs Required',
  'Best Bowler',
  'Winning Probability',
];

interface AskMatchPageProps {
  match: MatchRecord;
}

export function AskMatchPage({ match }: AskMatchPageProps) {
  const [messages, setMessages] = useState<AskMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Ask me anything about ${match.title}. I pull live scoreboards, player statistics, bowling figures, and win-probability numbers straight from the match database before replying.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, asking]);

  const sendQuestion = async (question: string) => {
    const clean = question.trim();
    if (!clean || asking) return;

    const userMsg: AskMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setAsking(true);

    try {
      const res = await apiClient.askMatch(match.id, clean, nextHistory);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.answer,
          timestamp: res.snapshotAt,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: getApiErrorMessage(err, 'Unable to answer right now. Please try again.'),
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const activeInn =
    match.currentInningsNumber === 2 && match.innings[1] ? match.innings[1] : match.innings[0];
  const batTeam = activeInn.battingTeamId === match.teamA.id ? match.teamA : match.teamB;

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] min-h-[540px] max-h-[840px]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <img
              src={AI_AVATAR}
              alt="Ask the Match AI Analyst"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover ring-2 ring-[#8B5CF6]/65 shadow-[0_0_24px_rgba(139,92,246,0.45)] bg-[#0A1122]"
            />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#8B5CF6] border-2 border-[#060B18] flex items-center justify-center">
              <Sparkles className="w-2.5 h-2.5 text-white" />
            </span>
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] leading-none tracking-tight">
              Ask the Match
            </h1>
            <p className="text-xs text-[#94A3B8] mt-1">
              Your intelligent cricket companion · Grounded in live stats
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#101A33] border border-[#00E676]/30 text-xs font-mono tabular-nums">
          <span className="w-2 h-2 rounded-full bg-[#00E676] animate-pulse-live" />
          <span className="font-semibold text-[#F8FAFC]">
            {batTeam.shortCode} {activeInn.runs}/{activeInn.wickets}
          </span>
          <span className="text-[#94A3B8]">({activeInn.overs} ov)</span>
        </div>
      </div>

      <section className="flex-1 min-h-0 kb-card-ai rounded-2xl flex flex-col overflow-hidden">
        {/* Chat Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {msg.role === 'assistant' ? (
                <img
                  src={AI_AVATAR}
                  alt="AI Analyst"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-[#8B5CF6]/50 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#162344] border border-white/15 text-[#F8FAFC] text-[11px] font-semibold flex items-center justify-center shrink-0">
                  You
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#00E676] text-[#051310] font-semibold shadow-[0_8px_20px_-6px_rgba(0,230,118,0.45)]'
                    : msg.error
                      ? 'bg-[#FF3B6B]/15 border border-[#FF3B6B]/40 text-[#F8FAFC]'
                      : 'bg-[#101A33]/92 border border-[#8B5CF6]/25 text-[#F8FAFC]'
                }`}
              >
                {msg.error && (
                  <div className="flex items-center gap-1.5 text-[#FF3B6B] text-xs font-semibold mb-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Assistant unavailable
                  </div>
                )}
                {msg.content}
              </div>
            </div>
          ))}

          {asking && (
            <div className="flex items-start gap-3">
              <img
                src={AI_AVATAR}
                alt="AI Analyst"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-[#8B5CF6]/50 shrink-0"
              />
              <div className="rounded-2xl bg-[#101A33]/92 border border-[#8B5CF6]/25 px-4 py-3 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-pulse" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-pulse [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-pulse [animation-delay:300ms]" />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Suggested Questions */}
        <div className="px-4 py-3 border-t border-white/[0.08] bg-[#0A1122]/60">
          <div className="text-[11px] font-semibold text-[#C4B5FD] mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" /> Suggested Questions:
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuestion(q)}
                disabled={asking}
                className="px-3.5 py-1.5 rounded-full bg-[#131F3D] hover:bg-[#1E2E57] border border-[#8B5CF6]/30 text-xs font-medium text-[#E2E8F0] whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Input with Violet Send Button matching mockup */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="p-4 border-t border-white/[0.08] bg-[#0A1122]/90 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={350}
            placeholder="Ask anything about the match..."
            className="flex-1 bg-[#060B18] border border-white/[0.12] rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#8B5CF6]"
          />
          <button
            type="submit"
            disabled={asking || input.trim().length < 2}
            className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] hover:from-[#9F7AEA] hover:to-[#7C3AED] text-white flex items-center justify-center cursor-pointer disabled:opacity-50 shadow-[0_6px_18px_-4px_rgba(139,92,246,0.6)] shrink-0"
            aria-label="Ask AI"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>
    </div>
  );
}
