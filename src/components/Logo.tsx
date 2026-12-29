import { useId } from 'react';

export function EagleEmblem({ size = 46, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg className={`eagle-emblem ${className}`} width={size} height={size} viewBox="0 0 72 72" role="img" aria-label="American eagle emblem">
      <defs>
        <linearGradient id={`eg-${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="0.55" stopColor="#e8eef8" /><stop offset="1" stopColor="#b9c7dc" /></linearGradient>
        <linearGradient id={`egRed-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5a66" /><stop offset="1" stopColor="#b31424" /></linearGradient>
        <linearGradient id={`egBlue-${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f7dff" /><stop offset="1" stopColor="#12358f" /></linearGradient>
        <linearGradient id={`egGold-${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe79a" /><stop offset="0.5" stopColor="#e7b34a" /><stop offset="1" stopColor="#9e6b16" /></linearGradient>
        <radialGradient id={`egGlow-${uid}`} cx="0.5" cy="0.45" r="0.55"><stop offset="0" stopColor="#5d9bff" stopOpacity="0.28" /><stop offset="1" stopColor="#5d9bff" stopOpacity="0" /></radialGradient>
        <clipPath id={`shield-${uid}`}><path d="M27 28 H45 V47 C45 54 36 59 36 59 C36 59 27 54 27 47 Z" /></clipPath>
      </defs>
      <circle cx="36" cy="36" r="35" fill={`url(#egGlow-${uid})`} />
      <circle cx="36" cy="36" r="33" fill="none" stroke={`url(#egGold-${uid})`} strokeWidth="1.1" opacity="0.65" />
      {/* stars around the seal */}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const a = (deg * Math.PI) / 180; const x = 36 + Math.cos(a) * 30.5; const y = 36 + Math.sin(a) * 30.5;
        return <circle key={deg} cx={x} cy={y} r="0.9" fill="#ffe08a" opacity="0.75" />;
      })}
      {/* tail feathers */}
      <path d="M29 53 L25 63 L31 60 L33 65 L36 59 L39 65 L41 60 L47 63 L43 53 Z" fill={`url(#eg-${uid})`} stroke="#7f93b3" strokeWidth="0.8" />
      {/* wings */}
      <g stroke="#8296b6" strokeWidth="0.7" strokeLinejoin="round">
        <path d="M28 30 L11 16 L14 24 L5 20 L11 29 L2 28 L12 35 L4 38 L17 41 L11 47 L25 46 Z" fill={`url(#eg-${uid})`} />
        <path d="M44 30 L61 16 L58 24 L67 20 L61 29 L70 28 L60 35 L68 38 L55 41 L61 47 L47 46 Z" fill={`url(#eg-${uid})`} />
      </g>
      <path d="M15 25 L25 33 M12 31 L24 37 M10 38 L23 41 M57 25 L47 33 M60 31 L48 37 M62 38 L49 41" stroke="#9fb0c9" strokeWidth="0.9" fill="none" strokeLinecap="round" />
      {/* shield */}
      <path d="M27 28 H45 V47 C45 54 36 59 36 59 C36 59 27 54 27 47 Z" fill="#f7f9fd" />
      <g clipPath={`url(#shield-${uid})`}>
        {[31, 36, 41, 46, 51, 56].map((y) => <rect key={y} x="26" y={y} width="20" height="2.6" fill={`url(#egRed-${uid})`} />)}
        <rect x="26" y="27" width="20" height="10.5" fill={`url(#egBlue-${uid})`} />
        {[[29.5, 31], [33.5, 31], [37.5, 31], [41.5, 31], [31.5, 34.6], [35.5, 34.6], [39.5, 34.6]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.95" fill="#fff" />)}
      </g>
      <path d="M27 28 H45 V47 C45 54 36 59 36 59 C36 59 27 54 27 47 Z" fill="none" stroke={`url(#egGold-${uid})`} strokeWidth="1.6" />
      {/* eagle neck + head */}
      <path d="M32 33 C28 27 30 19 37 16 C42 14 47 17 47 22 C47 28 42 32 38 36 Z" fill={`url(#eg-${uid})`} stroke="#7f93b3" strokeWidth="0.8" />
      <path d="M38 20 C42 16 48 17 52 21 L47 23 L51 25 C46 27 41 25 38 22 Z" fill={`url(#egGold-${uid})`} stroke="#8c5e12" strokeWidth="0.7" />
      <circle cx="41.6" cy="20.6" r="1.2" fill="#0a1426" />
      <circle cx="41.2" cy="20.2" r="0.35" fill="#fff" />
      {/* olive branch + arrows */}
      <path d="M15 52 C12 58 9 61 6 65" stroke="#3f9b5f" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {[[13, 55], [10.5, 58.5], [8.3, 61.7]].map(([x, y], i) => <ellipse key={i} cx={x - 1.8} cy={y - 0.6} rx="2.3" ry="1" fill="#58c27d" transform={`rotate(-35 ${x} ${y})`} />)}
      <path d="M55 52 L64 63 M59 52 L67 60 M52 56 L62 66" stroke={`url(#egGold-${uid})`} strokeWidth="1.15" strokeLinecap="round" />
      <path d="M63 61 L67 65 L65.5 61.5 Z" fill="#ffe08a" />
      {/* motto ribbon */}
      <path d="M16 61 Q36 67 56 61 L53 67 Q36 71 19 67 Z" fill={`url(#egRed-${uid})`} stroke="#7b1220" strokeWidth="0.6" />
      <path d="M23 64.6 Q36 67.6 49 64.6" stroke="#ffe7a6" strokeWidth="0.9" fill="none" strokeDasharray="2 1.2" />
    </svg>
  );
}

export function BrandTitle({ size = 34, compact = false }: { size?: number; compact?: boolean }) {
  return (
    <span className={`brand-title ${compact ? 'compact' : ''}`} style={{ fontSize: size }}>
      <span className="brand-president">PRESIDENT</span>
      <span className="brand-louie">LOUIE</span>
      <span className="brand-ai">AI</span>
      <EagleEmblem size={compact ? 30 : Math.round(size * 1.28)} className="brand-eagle" />
    </span>
  );
}

export function PresidentialSeal({ size = 52 }: { size?: number }) {
  return (
    <span className="presidential-seal" style={{ width: size, height: size }}>
      <EagleEmblem size={size} />
    </span>
  );
}
