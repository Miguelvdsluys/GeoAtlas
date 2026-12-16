import type { CSSProperties, ReactNode } from 'react';
import { Star } from 'lucide-react';
import { Icon } from '@/components/Icon';
import { AVATAR_STYLE, resolveLook, type Look, type Rarity } from '@/lib/cosmetics';

interface FrameStyle { bg: string; spin?: boolean; stars?: boolean; pad?: number; glow?: string; crest?: string }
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
};

const stars = 'radial-gradient(1.5px 1.5px at 12% 22%, #fff 60%, transparent), radial-gradient(1px 1px at 32% 70%, #fff 60%, transparent), radial-gradient(1.5px 1.5px at 58% 18%, #fff 60%, transparent), radial-gradient(1px 1px at 76% 58%, #fff 60%, transparent), radial-gradient(1px 1px at 90% 26%, #fff 60%, transparent), radial-gradient(1px 1px at 46% 44%, #fff 60%, transparent)';
export const BANNER_STYLE: Record<string, { bg: string; topo?: boolean }> = {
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
};

export const RARITY_CLASS: Record<Rarity, string> = {
  common: 'bg-line/60 text-muted',
  rare: 'bg-[#4f8fd6]/15 text-[#3577c2]',
  epic: 'bg-[#a77bf3]/15 text-[#7b4fd0]',
  legendary: 'bg-[#e9c46a]/25 text-[#a9792a]',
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
      <span className={`absolute inset-0 rounded-full ${f.spin ? 'frame-spin' : ''}`} style={{ background: f.bg, boxShadow: f.glow ? `0 0 ${size * 0.14}px ${f.glow}80, 0 0 ${size * 0.3}px ${f.glow}30` : undefined }} />
      <span className="absolute rounded-full bg-surface" style={{ inset: pad, padding: f.pad === 0 ? 0 : Math.max(1, Math.round(size * 0.02)) } as CSSProperties}>
        <AvatarFace avatar={avatar ?? l.avatar} size={inner - (f.pad === 0 ? 0 : Math.max(1, Math.round(size * 0.02)) * 2)} />
      </span>
      {f.stars && size >= 32 && [-38, 0, 38].map((deg) => (
        <Star key={deg} className="absolute fill-[#f4d06f] text-[#a9792a]" style={{ width: size * 0.2, height: size * 0.2, left: '50%', top: '50%', transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(${-size / 2}px) rotate(${-deg}deg)` }} />
      ))}
      {f.crest && size >= 40 && <span className="absolute -bottom-1 left-1/2 grid -translate-x-1/2 place-items-center rounded-full border bg-[#0b1b2b]" style={{ width: size * 0.27, height: size * 0.27, borderColor: f.glow, color: f.glow }}><Icon name={f.crest} size={Math.max(9, size * 0.16)} /></span>}
    </span>
  );
}

/** Profile banner background. */
export function Banner({ banner, className = '', children }: { banner: string; className?: string; children?: ReactNode }) {
  const b = BANNER_STYLE[banner] ?? BANNER_STYLE.ocean;
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: b.bg }}>
      {b.topo && <div className="topo-light absolute inset-0" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
      <div className="relative">{children}</div>
    </div>
  );
}
