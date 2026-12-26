import type { BallEvent } from '../../shared/types.ts';

export function getBallOutcomeStyle(ball: BallEvent): string {
  if (ball.isWicket) {
    return 'bg-gradient-to-b from-[#FF4D79] to-[#E11D48] text-white border-[#FF6B8E] font-bold shadow-[0_0_16px_rgba(255,59,107,0.5)]';
  }
  if (ball.runsOffBat === 6) {
    return 'bg-gradient-to-b from-[#1FF592] to-[#00C866] text-[#051310] border-[#6BFAC0] font-bold shadow-[0_0_18px_rgba(0,230,118,0.55)]';
  }
  if (ball.runsOffBat === 4) {
    return 'bg-gradient-to-b from-[#00E676] to-[#00B85C] text-[#051310] border-[#52F2A5] font-bold shadow-[0_0_14px_rgba(0,230,118,0.45)]';
  }
  if (ball.category === 'extra') {
    return 'bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] text-white border-[#A78BFA] font-semibold shadow-[0_0_12px_rgba(139,92,246,0.4)]';
  }
  if (ball.runsOffBat === 0) {
    return 'bg-gradient-to-b from-[#3B4B6B] to-[#1E2942] text-[#E2E8F0] border-white/15 font-semibold';
  }
  return 'bg-gradient-to-b from-[#2DD4BF] to-[#0EA5E9] text-[#04131E] border-[#67E8F9]/60 font-bold';
}

interface BallStripProps {
  balls: BallEvent[];
  max?: number;
  highlightLatest?: boolean;
  size?: 'md' | 'lg';
}

export function BallStrip({ balls, max = 6, highlightLatest = true, size = 'md' }: BallStripProps) {
  const recent = balls.slice(-max);
  const dims = size === 'lg' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs';

  if (recent.length === 0) {
    return (
      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
        Waiting for next delivery...
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 flex-wrap">
      {recent.map((ball, idx) => {
        const isLatest = highlightLatest && idx === recent.length - 1;
        return (
          <div
            key={ball.id}
            title={`${ball.overLabel}: ${ball.batterName} vs ${ball.bowlerName} — ${ball.commentary}`}
            className={`${dims} rounded-full border flex items-center justify-center font-mono tabular-nums shrink-0 ${getBallOutcomeStyle(ball)} ${
              isLatest ? 'ring-2 ring-white/70 ring-offset-2 ring-offset-[#101A33] animate-ball-pop scale-105' : ''
            }`}
          >
            {ball.outcomeCode}
          </div>
        );
      })}
    </div>
  );
}
