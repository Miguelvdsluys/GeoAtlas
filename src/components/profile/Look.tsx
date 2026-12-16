import type { CSSProperties, ReactNode } from 'react';
import { Sparkle, Star } from 'lucide-react';
import { Icon } from '@/components/Icon';
import { AVATAR_STYLE, resolveLook, type Look, type Rarity } from '@/lib/cosmetics';

/**
 * A frame is a ring behind the avatar. Extra effects: `spin` (or `anim`) moves the ring, `glow` pulses a coloured
 * halo, `orbit` sends a small satellite around it `twinkle` adds sparkles and `crest` shows an emblem below. Motion stops with reduced motion.
 */
interface FrameStyle { bg: string; spin?: boolean; anim?: 'spin-fast' | 'spin-rev' | 'shimmer'; glow?: string; orbit?: string; twinkle?: string; crest?: string; stars?: boolean; pad?: number }
const grad = (...c: string[]) => `linear-gradient(135deg, ${c.join(', ')})`;
export const FRAME_STYLE: Record<string, FrameStyle> = {
  thermal: { bg: 'conic-gradient(#4fc3ff, #d6f5ff, #ffae42, #ff563f, #4fc3ff)', pad: 0.09 },
  inferno: { bg: 'repeating-conic-gradient(#ffcf67 0deg 8deg, #f44528 8deg 20deg, #7d133b 20deg 30deg)', spin: true, glow: '#ff643b', crest: 'Flame' },
  'absolute-zero': { bg: 'repeating-conic-gradient(#efffff 0deg 4deg, #5edbff 4deg 15deg, #6451d8 15deg 30deg)', spin: true, glow: '#65dcff', crest: 'Snowflake', pad: 0.1 },
  phoenix: { bg: 'conic-gradient(#ffe49b, #ff7b32, #bc145b, #ff7b32, #ffe49b)', spin: true, glow: '#ff7b32', crest: 'Bird', pad: 0.1 },
  eclipse: { bg: 'conic-gradient(#16152e 10%, #8463eb 35%, #fff1b1 50%, #8463eb 65%, #16152e 90%)', spin: true, glow: '#a27cff', crest: 'Crown', pad: 0.1 },
  storm: { bg: 'repeating-conic-gradient(#f5fbff 0deg 3deg, #8b70ff 3deg 14deg, #112b62 14deg 45deg)', spin: true, glow: '#a48bff', crest: 'Zap' },
  sovereign: { bg: 'repeating-conic-gradient(#fff4c4 0deg 4deg, #c99b40 4deg 12deg, #4b361a 12deg 18deg)', stars: true, glow: '#dcb961', crest: 'Crown', pad: 0.11 },
  celestial: { bg: 'conic-gradient(#d5fffc, #6ccaff, #9d68ff, #ff9ee4, #d5fffc)', spin: true, stars: true, glow: '#c295ff', crest: 'Sparkles', pad: 0.11 },
  none: { bg: 'transparent', pad: 0 },
  line: { bg: 'rgb(var(--line))', pad: 0.045 },
  bronze: { bg: grad('#f3d2b4', '#c98b5a', '#8a5330', '#d9a07a') },
  silver: { bg: grad('#ffffff', '#c7d1da', '#7d8a96', '#e4eaf0') },
  gold: { bg: grad('#fff1c7', '#e9c46a', '#a9792a', '#f4d06f') },
  platinum: { bg: grad('#ffffff', '#9fe3cf', '#2b8f72', '#c8f5e8', '#ffffff') },
  stars: { bg: grad('#fff1c7', '#e9c46a', '#a9792a'), stars: true },
  daily: { bg: 'repeating-conic-gradient(#1f8a70 0 12deg, #e9d8b4 12deg 24deg)' },
  flame: { bg: 'conic-gradient(#ffd166, #ff6a3d, #c2185b, #ff6a3d, #ffd166)', spin: true },
  compass: { bg: 'repeating-conic-gradient(#0b1b2b 0 3deg, #e9d8b4 3deg 15deg)' },
  laurel: { bg: grad('#d9f2a5', '#5f9e3f', '#2f5d36', '#a7d08c') },
  trophy: { bg: 'repeating-conic-gradient(#f4d06f 0 20deg, #c7d1da 20deg 40deg, #c98b5a 40deg 60deg)' },
  rainbow: { bg: 'conic-gradient(#ff5f6d, #ffc371, #f9f871, #5ee7a0, #4fb3ff, #a77bf3, #ff5f6d)', spin: true },
  aurora: { bg: 'conic-gradient(#7af5c8, #5aa9e6, #a77bf3, #f37bd0, #7af5c8)', spin: true },
  league: { bg: 'repeating-conic-gradient(#e9c46a 0 30deg, #0b1b2b 30deg 45deg)' },
  diamond: { bg: 'conic-gradient(#e0f7ff, #7fd3ff, #b48cff, #e0f7ff, #7fd3ff, #e0f7ff)', spin: true },
  frost: { bg: 'linear-gradient(135deg, #ffffff, #b9e3ff, #5aa9e6, #e0f4ff, #ffffff, #8fcaf5)', anim: 'shimmer' },
  thermo: { bg: 'linear-gradient(135deg, #ff4d4d, #ffb347, #fff1c7, #4fb3ff, #2a5bd7, #ff4d4d)', anim: 'shimmer' },
  jigsaw: { bg: 'repeating-conic-gradient(#7cab5d 0 30deg, #1f5f99 30deg 60deg, #f4d06f 60deg 90deg)' },
  confetti: { bg: 'repeating-conic-gradient(#ffd166 0 18deg, #ef476f 18deg 36deg, #06d6a0 36deg 54deg, #118ab2 54deg 72deg)', anim: 'spin-rev' },
  noir: { bg: 'conic-gradient(#0a0a0a, #5a5a5a, #0a0a0a, #c9a227, #0a0a0a)', spin: true, glow: '#c9a22788' },
  holo: { bg: 'linear-gradient(120deg, #ffd1f5, #c4f1ff, #d9ffc4, #fff3c4, #e2ccff, #ffd1f5)', anim: 'shimmer', glow: '#c4b5ff88' },
  electric: { bg: 'conic-gradient(#00e5ff, #1a1a4e, #7c4dff, #00e5ff, #1a1a4e, #00e5ff)', anim: 'spin-fast', glow: '#00e5ffaa' },
  ember: { bg: 'conic-gradient(#ffd166, #ff6a3d, #8f1d1d, #ff6a3d, #ffd166, #ff3d00, #ffd166)', anim: 'spin-fast', glow: '#ff6a3daa', twinkle: '#ffd166' },
  bossfire: { bg: 'conic-gradient(#ff2d55, #1a0a12, #ff2d55, #ff9f1c, #1a0a12, #ff2d55)', anim: 'spin-fast', glow: '#ff2d55aa' },
  orbit: { bg: grad('#fff1c7', '#e9c46a', '#14405e', '#0b1b2b'), orbit: '#7fd3ff', glow: '#7fd3ff66' },
  galaxy: { bg: 'conic-gradient(#1b0f3b, #6b3fa0, #0b1b2b, #f37bd0, #1b0f3b)', anim: 'spin-rev', twinkle: '#ffffff' },
  eternal: { bg: 'conic-gradient(#ff3d00, #ffd166, #ffffff, #7fd3ff, #2a5bd7, #7fd3ff, #ffffff, #ffd166, #ff3d00)', anim: 'spin-fast', glow: '#ffd166cc', twinkle: '#ffffff' },
  cosmos: { bg: 'conic-gradient(#050a1c, #3a2f6b, #a77bf3, #050a1c, #2bd1a0, #050a1c)', spin: true, orbit: '#f4d06f', glow: '#a77bf3cc', twinkle: '#ffffff' },
  crown: { bg: 'linear-gradient(135deg, #fff8dc, #f4d06f, #a9792a, #fff1c7, #e9c46a, #7a5530, #fff8dc)', anim: 'shimmer', glow: '#f4d06fcc', twinkle: '#fff1c7' },
  legend: { bg: 'conic-gradient(#e0f7ff, #7fd3ff, #ffffff, #b48cff, #e0f7ff, #ffffff, #7fd3ff)', anim: 'spin-fast', glow: '#7fd3ffcc', orbit: '#ffffff', twinkle: '#e0f7ff' },
  prism: { bg: 'conic-gradient(#ff5f6d, #ffc371, #f9f871, #5ee7a0, #4fb3ff, #a77bf3, #ff5f6d)', anim: 'spin-fast', glow: '#ffffffcc', orbit: '#ffffff', twinkle: '#ffffff' },
};
const ANIM_CLASS: Record<NonNullable<FrameStyle['anim']>, string> = { 'spin-fast': 'frame-spin-fast', 'spin-rev': 'frame-spin-rev', shimmer: 'frame-shimmer' };

const stars = 'radial-gradient(1.5px 1.5px at 12% 22%, #fff 60%, transparent), radial-gradient(1px 1px at 32% 70%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 58% 18%, #fff 60%, transparent), radial-gradient(1px 1px at 76% 58%, #fff 60%, transparent), radial-gradient(1px 1px at 90% 26%, #fff 60%, transparent), radial-gradient(1px 1px at 46% 44%, #fff 60%, transparent)';
/** Banners: `drift` slowly moves the gradient, `twinkle` adds blinking stars. */
export const BANNER_STYLE: Record<string, { bg: string; topo?: boolean; drift?: boolean; twinkle?: string }> = {
  nebula: { bg: `${stars}, radial-gradient(ellipse at 70% 20%, #ad4ae180, transparent 55%), radial-gradient(ellipse at 25% 80%, #36d4df70, transparent 50%), linear-gradient(130deg, #060d25, #30145b 60%, #090f27)` },
  'frozen-cosmos': { bg: `${stars}, repeating-conic-gradient(from 25deg at 85% 25%, #80dcff15 0deg 3deg, transparent 3deg 30deg), linear-gradient(140deg, #041425, #164963 60%, #51418a)` },
  'royal-atlas': { bg: 'radial-gradient(ellipse at 50% 0%, #dfb45890, transparent 65%), linear-gradient(135deg, #151225, #46321a 60%, #0c202a)', topo: true },
  ocean: { bg: 'linear-gradient(135deg, #0b1b2b, #14405e 60%, #1f8a70)' },
  dawn: { bg: 'linear-gradient(135deg, #3a2a5e, #c0587e 60%, #f3a46b)' },
  forest: { bg: 'linear-gradient(135deg, #0f2e22, #1f5c3a 55%, #7cab5d)' },
  desert: { bg: 'linear-gradient(135deg, #6b3f1d, #c47a3c 55%, #f2cf8d)' },
  glacier: { bg: 'linear-gradient(135deg, #12304d, #3d7fb8 55%, #b9e3ff)' },
  volcano: { bg: 'linear-gradient(135deg, #160c0c, #6b1d1d 55%, #e2552d)' },
  night: { bg: `${stars}, linear-gradient(160deg, #050a1c, #1b2550 70%, #3a2f6b)` },
  sunrise: { bg: 'linear-gradient(160deg, #6a7bd1, #ff8f6b 60%, #ffd27a)' },
  aurora: { bg: `${stars}, linear-gradient(160deg, #06141f, #0d3b3a 40%, #2bd1a0 75%, #6b5bd6)` },
  arena: { bg: 'radial-gradient(circle at 50% 120%, #ff7a59 0, transparent 55%), linear-gradient(135deg, #1b1240, #3d348b 60%, #6b3fa0)' },
  gold: { bg: 'linear-gradient(135deg, #2e2006, #a9792a 45%, #f4d06f 65%, #a9792a)' },
  topo: { bg: 'linear-gradient(135deg, #0b1b2b, #173b4f)', topo: true },
  festival: { bg: 'radial-gradient(circle at 20% 30%, #ffd166 0 6%, transparent 7%), radial-gradient(circle at 75% 60%, #ef476f 0 5%, transparent 6%), radial-gradient(circle at 50% 20%, #06d6a0 0 4%, transparent 5%), linear-gradient(135deg, #1b1240, #7b2cbf 60%, #ef476f)' },
  confetti: { bg: 'radial-gradient(circle at 12% 25%, #ffd166 0 2%, transparent 2.5%), radial-gradient(circle at 30% 70%, #06d6a0 0 1.5%, transparent 2%), radial-gradient(circle at 55% 35%, #ef476f 0 2%, transparent 2.5%), radial-gradient(circle at 80% 20%, #4fb3ff 0 1.5%, transparent 2%), radial-gradient(circle at 88% 75%, #ffd166 0 2%, transparent 2.5%), linear-gradient(135deg, #118ab2, #073b4c)' },
  noir: { bg: 'radial-gradient(circle at 75% 25%, #c9a22755 0, transparent 40%), repeating-linear-gradient(100deg, transparent 0 22px, #ffffff08 22px 24px), linear-gradient(135deg, #050505, #262626 60%, #4a3f1f)' },
  heatwave: { bg: 'linear-gradient(120deg, #1d3c8f, #4fb3ff, #fff1c7, #ffb347, #ff4d4d, #8f1d1d)', drift: true },
  jigsaw: { bg: 'repeating-conic-gradient(from 45deg, #ffffff10 0 25%, transparent 0 50%) 0 0 / 48px 48px, linear-gradient(135deg, #1f5f99, #2f8f83 55%, #7cab5d)' },
  worldtour: { bg: 'radial-gradient(circle at 18% 65%, #fff 0 1.2%, transparent 1.6%), radial-gradient(circle at 50% 30%, #fff 0 1.2%, transparent 1.6%), radial-gradient(circle at 82% 55%, #fff 0 1.2%, transparent 1.6%), radial-gradient(ellipse 60% 40% at 50% 45%, transparent 58%, #ffffff40 59%, transparent 61%), linear-gradient(135deg, #14405e, #3b82a6 55%, #f2b05c)' },
  lava: { bg: 'linear-gradient(135deg, #160c0c, #6b1d1d, #e2552d, #ffb347, #e2552d, #6b1d1d, #160c0c)', drift: true },
  stadium: { bg: 'radial-gradient(ellipse at 20% -10%, #ffffff55 0, transparent 45%), radial-gradient(ellipse at 80% -10%, #ffffff55 0, transparent 45%), linear-gradient(180deg, #0b1b2b, #1f5c3a 70%, #2f8f4e)' },
  deepsea: { bg: 'radial-gradient(circle at 30% 80%, #7af5c833 0 3%, transparent 4%), radial-gradient(circle at 70% 60%, #7af5c822 0 2%, transparent 3%), linear-gradient(180deg, #123f5a, #072433 60%, #020b12)', twinkle: '#7af5c8' },
  northern: { bg: `${stars}, linear-gradient(160deg, #06141f, #0d3b3a, #2bd1a0, #6b5bd6, #f37bd0, #0d3b3a, #06141f)`, drift: true, twinkle: '#ffffff' },
  galaxy: { bg: 'radial-gradient(ellipse at 30% 40%, #f37bd055 0, transparent 50%), radial-gradient(ellipse at 70% 60%, #5aa9e655 0, transparent 50%), linear-gradient(135deg, #050a1c, #2a1e57, #6b3fa0, #050a1c)', drift: true, twinkle: '#ffffff' },
  eclipse: { bg: 'radial-gradient(circle at 70% 40%, #000 0 14%, #ffd166 15%, #ff6a3d55 20%, transparent 34%), linear-gradient(135deg, #050505, #1b1240 60%, #3d1d5e)', twinkle: '#ffd166' },
  cosmos: { bg: `${stars}, radial-gradient(ellipse at 20% 30%, #a77bf366 0, transparent 50%), radial-gradient(ellipse at 80% 70%, #2bd1a055 0, transparent 50%), linear-gradient(135deg, #050a1c, #1b2550, #3a2f6b, #050a1c)`, drift: true, twinkle: '#f4d06f' },
  throne: { bg: 'linear-gradient(135deg, #2e2006, #6b3fa0, #f4d06f, #fff1c7, #a9792a, #3d1d5e, #2e2006)', drift: true, twinkle: '#fff1c7' },
};

/** Fixed positions (percent) for twinkling stars in banners and around frames. */
const SPARKS = [[8, 20], [22, 70], [40, 15], [63, 78], [78, 28], [92, 60]];

export const RARITY_CLASS: Record<Rarity, string> = {
  common: 'bg-line/60 text-muted',
  rare: 'bg-[#4f8fd6]/15 text-[#3577c2]',
  epic: 'bg-[#a77bf3]/15 text-[#7b4fd0]',
  legendary: 'bg-[#e9c46a]/25 text-[#a9792a]',
  mythic: 'rarity-mythic',
};

/** The avatar picture: an icon on a gradient, or the flag of a mastered country. */
export function AvatarFace({ avatar, size }: { avatar: string; size: number }) {
  if (avatar.startsWith('flag-')) {
    return <img src={`/flags/${avatar.slice(5)}.svg`} alt="" className="h-full w-full rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  const st = AVATAR_STYLE[avatar] ?? AVATAR_STYLE.globe;
  return (
    <span className="grid h-full w-full place-items-center rounded-full text-white" style={{ background: `linear-gradient(135deg, ${st.from}, ${st.to})`, width: size, height: size }}>
      <Icon name={st.icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** Avatar with its frame. `size` is the outer diameter. */
export function Avatar({ look, size = 40, avatar, frame, className = '' }: { look?: Look; size?: number; avatar?: string; frame?: string; className?: string }) {
  const l = resolveLook(look);
  const f = FRAME_STYLE[frame ?? l.frame] ?? FRAME_STYLE.line;
  const pad = Math.max(f.pad === 0 ? 0 : 2, Math.round(size * (f.pad ?? 0.08)));
  const inner = size - pad * 2;
  return (
    <span className={`relative inline-block shrink-0 ${className}`} style={{ width: size, height: size }}>
      {f.glow && <span className="frame-pulse absolute inset-0 rounded-full" style={{ '--glow': f.glow.length === 7 ? `${f.glow}99` : f.glow } as CSSProperties} />}
      <span className={`absolute inset-0 rounded-full ${f.anim ? ANIM_CLASS[f.anim] : f.spin ? 'frame-spin' : ''}`} style={{ background: f.bg }} />
      <span className="absolute rounded-full bg-surface" style={{ inset: pad, padding: f.pad === 0 ? 0 : Math.max(1, Math.round(size * 0.02)) } as CSSProperties}>
        <AvatarFace avatar={avatar ?? l.avatar} size={inner - (f.pad === 0 ? 0 : Math.max(1, Math.round(size * 0.02)) * 2)} />
      </span>
      {f.stars && size >= 32 && [-38, 0, 38].map((deg) => (
        <Star key={deg} className="absolute fill-[#f4d06f] text-[#a9792a]" style={{ width: size * 0.2, height: size * 0.2, left: '50%', top: '50%', transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(${-size / 2}px) rotate(${-deg}deg)` }} />
      ))}
      {f.orbit && size >= 32 && (
        <span className="frame-orbit pointer-events-none absolute inset-0">
          <span className="absolute left-1/2 rounded-full" style={{ width: size * 0.13, height: size * 0.13, top: -size * 0.04, transform: 'translateX(-50%)', background: f.orbit, boxShadow: `0 0 ${size * 0.08}px ${f.orbit}` }} />
        </span>
      )}
      {f.twinkle && size >= 40 && [[-50, 0], [40, 0.7], [160, 1.4]].map(([deg, delay]) => (
        <span key={deg} className="pointer-events-none absolute left-1/2 top-1/2" style={{ transform: `rotate(${deg}deg) translateY(${-size * 0.53}px)` }}>
          <Sparkle className="twinkle -translate-x-1/2 -translate-y-1/2" style={{ width: size * 0.16, height: size * 0.16, color: f.twinkle, fill: f.twinkle, animationDelay: `${delay}s` }} />
        </span>
      ))}
      {f.crest && size >= 40 && <span className="absolute -bottom-1 left-1/2 grid -translate-x-1/2 place-items-center rounded-full border bg-[#0b1b2b]" style={{ width: size * 0.27, height: size * 0.27, borderColor: f.glow, color: f.glow }}><Icon name={f.crest} size={Math.max(9, size * 0.16)} /></span>}
    </span>
  );
}

/** Profile banner background. */
export function Banner({ banner, className = '', children }: { banner: string; className?: string; children?: ReactNode }) {
  const b = BANNER_STYLE[banner] ?? BANNER_STYLE.ocean;
  return (
    <div className={`relative overflow-hidden ${b.drift ? 'banner-drift' : ''} ${className}`} style={{ background: b.bg }}>
      {b.topo && <div className="topo-light absolute inset-0" />}
      {b.twinkle && SPARKS.map(([x, y], i) => (
        <span key={i} className="twinkle absolute rounded-full" style={{ left: `${x}%`, top: `${y}%`, width: 4, height: 4, background: b.twinkle, boxShadow: `0 0 6px ${b.twinkle}`, animationDelay: `${(i * 0.37) % 2}s` }} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
      <div className="relative">{children}</div>
    </div>
  );
}
