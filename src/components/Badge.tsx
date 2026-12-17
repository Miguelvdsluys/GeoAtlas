import { motion } from 'framer-motion';
import type { Achievement, Tier } from '@/lib/achievements';
import { Icon } from './Icon';
import { useReducedMotion } from '@/state/settings';

const TIER: Record<Tier, [string, string, string]> = {
  bronze: ['#c98b5a', '#8a5330', '#f3d2b4'],
  silver: ['#c7d1da', '#7d8a96', '#f4f7fa'],
  gold: ['#e9c46a', '#a9792a', '#fff1c7'],
  platinum: ['#9fe3cf', '#2b8f72', '#e8fff7'],
  mythic: ['#b794ff', '#5934a8', '#bafcff'],
};
/** Mythic badges get a prismatic bezel. */
const PRISM = ['#ffb3d9', '#b9f2ff', '#c4b5ff', '#a8ffd8', '#fff3b0', '#ffb3d9'];

/** Hexagonal cartographic badge with tier-coloured bezel and compass ticks. */
export function Badge({ achievement, unlocked, size = 72, progress = 0, animateIn = false }: { achievement: Achievement; unlocked: boolean; size?: number; progress?: number; animateIn?: boolean }) {
  const reduced = useReducedMotion();
  const [a, b, c] = TIER[achievement.tier];
  const gid = `g-${achievement.id}-${size}`;
  const prism = unlocked && achievement.tier === 'mythic';
  const hex = 'M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 Z';
  return (
    <motion.div className="relative" style={{ width: size, height: size }}
      initial={animateIn && !reduced ? { scale: 0.4, rotate: -20, opacity: 0 } : false} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className={unlocked ? 'drop-shadow-md' : ''} aria-hidden>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            {prism ? PRISM.map((c2, i) => <stop key={i} offset={i / (PRISM.length - 1)} stopColor={c2} />)
              : <><stop offset="0" stopColor={unlocked ? a : '#cfcac0'} /><stop offset="1" stopColor={unlocked ? b : '#9c978d'} /></>}
          </linearGradient>
          {prism && <clipPath id={`${gid}-c`}><path d={hex} /></clipPath>}
        </defs>
        {achievement.tier === 'mythic' && <g className={unlocked ? 'mythic-orbit' : ''} style={{ transformOrigin: '50px 50px' }}>
          <circle cx="50" cy="50" r="47" fill="none" stroke={unlocked ? '#b794ff' : '#9c978d'} strokeWidth="1" strokeDasharray="5 8" />
          {[0, 90, 180, 270].map((deg) => <path key={deg} d="M50 0 L52 5 L50 10 L48 5 Z" fill={unlocked ? '#bafcff' : '#9c978d'} transform={`rotate(${deg} 50 50)`} />)}
        </g>}
        <path d={hex} fill={`url(#${gid})`} className={prism ? 'badge-prism' : undefined} />
        <path d="M50 12 L83 31 L83 69 L50 88 L17 69 L17 31 Z" fill={unlocked ? '#0b1b2b' : 'rgb(var(--raised))'} />
        {achievement.tier === 'mythic' && <path d="M50 20 L76 35 L76 65 L50 80 L24 65 L24 35 Z" fill="none" stroke={unlocked ? '#b794ff' : '#9c978d'} strokeWidth="1" />}
        <g stroke={unlocked ? c : '#b5b0a6'} strokeOpacity="0.5" strokeWidth="1">
          {Array.from({ length: 24 }, (_, i) => { const ang = (i * Math.PI) / 12; const r1 = i % 6 === 0 ? 27 : 30; return <line key={i} x1={50 + Math.cos(ang) * r1} y1={50 + Math.sin(ang) * r1} x2={50 + Math.cos(ang) * 32} y2={50 + Math.sin(ang) * 32} />; })}
        </g>
        {prism && (
          <g clipPath={`url(#${gid}-c)`}><rect className="badge-shine" x="-60" y="-20" width="26" height="140" fill="#fff" opacity="0.55" transform="rotate(20)" /></g>
        )}
        {!unlocked && progress > 0 && (
          <circle cx="50" cy="50" r="34" fill="none" stroke={a} strokeWidth="3" strokeDasharray={`${progress * 213.6} 213.6`} transform="rotate(-90 50 50)" strokeLinecap="round" />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span style={{ color: unlocked ? c : 'rgb(var(--faint))' }}><Icon name={achievement.icon} size={Math.max(14, Math.round(size * 0.34))} /></span>
      </div>
    </motion.div>
  );
}
