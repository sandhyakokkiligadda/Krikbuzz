import type { Team } from '../../shared/types.ts';

interface TeamFlagProps {
  flagCode: Team['flagCode'];
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function TeamFlag({ flagCode, size = 'md' }: TeamFlagProps) {
  const dims =
    size === 'xl'
      ? 'w-14 h-14'
      : size === 'lg'
        ? 'w-12 h-12'
        : size === 'sm'
          ? 'w-6 h-6'
          : 'w-8 h-8';

  const renderArtwork = () => {
    switch (flagCode) {
      case 'IN':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
            <rect width="36" height="12" fill="#FF9933" />
            <rect y="12" width="36" height="12" fill="#FFFFFF" />
            <rect y="24" width="36" height="12" fill="#138808" />
            <circle cx="18" cy="18" r="4.2" fill="none" stroke="#1D4ED8" strokeWidth="1.4" />
            <circle cx="18" cy="18" r="1.2" fill="#1D4ED8" />
          </svg>
        );
      case 'AU':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
            <rect width="36" height="36" fill="#0B2D71" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#FFFFFF" strokeWidth="3" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#DC2626" strokeWidth="1.5" />
            <path d="M9 0V18M0 9H18" stroke="#FFFFFF" strokeWidth="4" />
            <path d="M9 0V18M0 9H18" stroke="#DC2626" strokeWidth="2.2" />
            <circle cx="27" cy="11" r="1.7" fill="#FFFFFF" />
            <circle cx="24" cy="21" r="1.5" fill="#FFFFFF" />
            <circle cx="30" cy="18" r="1.4" fill="#FFFFFF" />
            <circle cx="27" cy="27" r="2" fill="#FACC15" />
            <circle cx="9" cy="27" r="2.2" fill="#FFFFFF" />
          </svg>
        );
      case 'EN':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
            <rect width="36" height="36" fill="#F8FAFC" />
            <rect x="14.5" width="7" height="36" fill="#CE1124" />
            <rect y="14.5" width="36" height="7" fill="#CE1124" />
          </svg>
        );
      case 'ZA':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
            <rect width="36" height="18" fill="#E03C31" />
            <rect y="18" width="36" height="18" fill="#001489" />
            <path d="M0 18L14 18L36 18" stroke="#007749" strokeWidth="10" />
            <path d="M0 0L18 18L0 36" fill="#000000" stroke="#FFB81C" strokeWidth="3" />
          </svg>
        );
      case 'NZ':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
            <rect width="36" height="36" fill="#0B1F54" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#FFFFFF" strokeWidth="2.8" />
            <path d="M9 0V18M0 9H18" stroke="#FFFFFF" strokeWidth="4" />
            <path d="M9 0V18M0 9H18" stroke="#DC2626" strokeWidth="2.2" />
            <circle cx="27" cy="11" r="1.8" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="23" cy="20" r="1.8" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="30" cy="18" r="1.6" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.6" />
            <circle cx="27" cy="27" r="2" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.6" />
          </svg>
        );
      case 'PK':
      default:
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
            <rect width="10" height="36" fill="#FFFFFF" />
            <rect x="10" width="26" height="36" fill="#01411C" />
            <circle cx="23" cy="18" r="7.5" fill="#FFFFFF" />
            <circle cx="25.2" cy="16.4" r="6.4" fill="#01411C" />
            <polygon
              points="27,13 28.2,15.5 30.8,15.8 28.9,17.5 29.4,20 27,18.7 24.6,20 25.1,17.5 23.2,15.8 25.8,15.5"
              fill="#FFFFFF"
              transform="scale(0.65) translate(16,8)"
            />
          </svg>
        );
    }
  };

  return (
    <div
      className={`${dims} rounded-full overflow-hidden shrink-0 ring-2 ring-white/20 bg-[#0A1122] shadow-md`}
      aria-label={`${flagCode} flag`}
    >
      {renderArtwork()}
    </div>
  );
}

export function KrikbuzzLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00E676]/25 to-[#2F80ED]/20 border border-[#00E676]/40 flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(0,230,118,0.55)]">
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none" aria-hidden="true">
          {/* Dynamic cricket bat + ball emblem */}
          <path d="M8.5 20.5L18 11" stroke="#F8FAFC" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M18 11L21 8" stroke="#00E676" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="10.5" cy="9.5" r="3" fill="#00E676" />
          <path d="M5.5 23H14" stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none text-left">
          <span className="text-[19px] font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
            Krikbuzz
          </span>
          <span className="text-[12px] font-bold italic tracking-wide text-[#00E676] whitespace-nowrap -mt-0.5">
            Live
          </span>
        </div>
      )}
    </div>
  );
}

export function UserAvatar({
  src,
  name,
  size = 'md',
}: {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'lg'
      ? 'w-14 h-14 text-lg'
      : size === 'md'
        ? 'w-9 h-9 text-xs'
        : size === 'sm'
          ? 'w-7 h-7 text-[11px]'
          : 'w-6 h-6 text-[10px]';

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'KB';

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-full object-cover shrink-0 ring-2 ring-white/15 bg-[#0A1122]`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full bg-gradient-to-br from-[#2F80ED]/45 to-[#8B5CF6]/45 text-[#F8FAFC] font-semibold flex items-center justify-center shrink-0 ring-1 ring-white/15`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
