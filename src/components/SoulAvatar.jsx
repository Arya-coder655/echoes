import React from 'react';

export const AVATAR_THEMES = [
  {
    id: 'midnight',
    name: 'Midnight',
    gradient: 'linear-gradient(135deg, #0E0E19 0%, #261C47 55%, #49358D 100%)',
    glow: 'rgba(73, 53, 141, 0.45)',
    stroke: '#c4b5fd'
  },
  {
    id: 'starlight',
    name: 'Starlight',
    gradient: 'linear-gradient(135deg, #111122 0%, #1E293B 50%, #334155 100%)',
    glow: 'rgba(148, 163, 184, 0.38)',
    stroke: '#f8fafc'
  },
  {
    id: 'ocean',
    name: 'Ocean',
    gradient: 'linear-gradient(135deg, #091526 0%, #0E3A5D 55%, #0284C7 100%)',
    glow: 'rgba(56, 189, 248, 0.42)',
    stroke: '#7dd3fc'
  },
  {
    id: 'ember',
    name: 'Ember',
    gradient: 'linear-gradient(135deg, #1C0D12 0%, #7C1D13 50%, #FC2904 100%)',
    glow: 'rgba(252, 41, 4, 0.42)',
    stroke: '#ff8a65'
  },
  {
    id: 'moonlight',
    name: 'Moonlight',
    gradient: 'linear-gradient(135deg, #141322 0%, #2D2A4A 55%, #64748B 100%)',
    glow: 'rgba(203, 213, 225, 0.35)',
    stroke: '#e2e8f0'
  },
  {
    id: 'dream',
    name: 'Dream',
    gradient: 'linear-gradient(135deg, #1F112E 0%, #5B2168 52%, #BE185D 100%)',
    glow: 'rgba(244, 114, 182, 0.4)',
    stroke: '#f9a8d4'
  },
  {
    id: 'aurora',
    name: 'Aurora',
    gradient: 'linear-gradient(135deg, #0D1B2A 0%, #114B5F 50%, #10B981 100%)',
    glow: 'rgba(52, 211, 153, 0.4)',
    stroke: '#6ee7b7'
  },
  {
    id: 'solitude',
    name: 'Solitude',
    gradient: 'linear-gradient(135deg, #17141C 0%, #3E2C1E 55%, #B58445 100%)',
    glow: 'rgba(181, 132, 69, 0.42)',
    stroke: '#fcd34d'
  }
];

export const AVATAR_PATTERNS = [
  { id: 'orb', name: 'Soul Orb' },
  { id: 'crescent', name: 'Crescent Moon' },
  { id: 'prism', name: 'Sacred Prism' },
  { id: 'wave', name: 'Quiet Tide' },
  { id: 'lotus', name: 'Night Lotus' },
  { id: 'constellation', name: 'Starfield' },
  { id: 'flame', name: 'Gentle Hearth' },
  { id: 'halo', name: 'Eclipse Halo' }
];

export const AVATAR_ACCENTS = [
  { id: 'coral', color: '#FF704F', name: 'Warm Coral' },
  { id: 'ember', color: '#FC2904', name: 'Fiery Orange' },
  { id: 'gold', color: '#B58445', name: 'Warm Gold' },
  { id: 'violet', color: '#8B5CF6', name: 'Deep Violet' },
  { id: 'sky', color: '#38BDF8', name: 'Night Sky' },
  { id: 'rose', color: '#FB7185', name: 'Soft Rose' },
  { id: 'emerald', color: '#34D399', name: 'Calm Mint' },
  { id: 'pearl', color: '#F8F7FA', name: 'Soft Pearl' }
];

export const PROFILE_MOODS = [
  { id: 'Reflective', emoji: '🌙', desc: 'Quietly looking inward' },
  { id: 'Melancholic', emoji: '🌧️', desc: 'Sitting with heavy rain' },
  { id: 'Hopeful', emoji: '✨', desc: 'Waiting for softer mornings' },
  { id: 'Nostalgic', emoji: '🕯️', desc: 'Visiting old memories' },
  { id: 'Peaceful', emoji: '🫧', desc: 'Finding stillness tonight' },
  { id: 'Longing', emoji: '🌊', desc: 'Missing someone far away' },
  { id: 'Grateful', emoji: '🤍', desc: 'Holding warmth gently' },
  { id: 'Dreaming', emoji: '🌌', desc: 'Drifting through stardust' },
  { id: 'Healing', emoji: '🌿', desc: 'Growing past yesterday' }
];

export const MOMENT_TYPES = [
  { id: "Today's Mood", emoji: '🌙', hint: 'How your heart feels today' },
  { id: 'A Thought', emoji: '💭', hint: 'Something passing through your mind' },
  { id: 'A Memory', emoji: '🕰️', hint: 'A fleeting scene worth remembering' },
  { id: 'A Whisper', emoji: '🫧', hint: 'A quiet confession into the wind' },
  { id: 'A Small Victory', emoji: '✨', hint: 'Something gentle you survived or achieved' },
  { id: 'A Message to the World', emoji: '🌌', hint: 'Words for another wandering soul' }
];

export const MOMENT_ANIMATIONS = [
  { id: 'float', label: 'Floating Orbs' },
  { id: 'pulse', label: 'Soft Heartbeat' },
  { id: 'rain', label: 'Midnight Rain' },
  { id: 'stardust', label: 'Stardust Drift' },
  { id: 'none', label: 'Still & Minimal' }
];

export function getMoodMeta(moodId) {
  return PROFILE_MOODS.find(m => m.id === moodId) || PROFILE_MOODS[0];
}

export function getThemeObj(themeId) {
  return AVATAR_THEMES.find(t => t.id === themeId) || AVATAR_THEMES[0];
}

function renderAbstractPattern(patternId, accent = '#FF704F') {
  switch (patternId) {
    case 'crescent':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <defs>
            <linearGradient id="moonGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F8F7FA" stopOpacity="0.95" />
              <stop offset="100%" stopColor={accent} stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            d="M39 14c-9.9 0-18 8.1-18 18s8.1 18 18 18c2.6 0 5.1-.6 7.3-1.6-7.6-1.4-13.3-8.1-13.3-16.4s5.7-15 13.3-16.4c-2.2-1-4.7-1.6-7.3-1.6z"
            fill="url(#moonGrad)"
          />
          <circle cx="46" cy="21" r="2.2" fill="#F8F7FA" opacity="0.85" />
          <circle cx="20" cy="18" r="1.4" fill="#F8F7FA" opacity="0.5" />
        </svg>
      );
    case 'prism':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <polygon points="32,12 50,46 14,46" fill="none" stroke="#F8F7FA" strokeWidth="2.4" strokeLinejoin="round" opacity="0.9" />
          <polygon points="32,21 43,42 21,42" fill={accent} fillOpacity="0.32" stroke={accent} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="32" cy="34" r="3" fill="#F8F7FA" />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <path d="M10 34c6-7 12-7 18 0s12 7 18 0 6-4 8-2" fill="none" stroke="#F8F7FA" strokeWidth="2.6" strokeLinecap="round" opacity="0.9" />
          <path d="M10 43c6-6 12-6 18 0s12 6 18 0 6-3 8-1" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
          <circle cx="32" cy="21" r="4.5" fill={accent} fillOpacity="0.75" />
        </svg>
      );
    case 'lotus':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <path d="M32 15c5 8 5 18 0 26-5-8-5-18 0-26z" fill="#F8F7FA" fillOpacity="0.9" />
          <path d="M32 41c-9-3-14-10-15-18 7 2 12 7 15 18z" fill={accent} fillOpacity="0.78" />
          <path d="M32 41c9-3 14-10 15-18-7 2-12 7-15 18z" fill={accent} fillOpacity="0.78" />
          <path d="M16 45h32" stroke="#F8F7FA" strokeWidth="1.8" strokeLinecap="round" opacity="0.5" />
        </svg>
      );
    case 'constellation':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <polyline points="17,40 27,24 38,31 47,19" fill="none" stroke="#F8F7FA" strokeWidth="1.6" strokeOpacity="0.55" strokeDasharray="2 2" />
          <circle cx="17" cy="40" r="3" fill="#F8F7FA" />
          <circle cx="27" cy="24" r="3.6" fill={accent} />
          <circle cx="38" cy="31" r="2.6" fill="#F8F7FA" />
          <circle cx="47" cy="19" r="3.5" fill={accent} />
          <circle cx="33" cy="45" r="1.8" fill="#F8F7FA" opacity="0.7" />
        </svg>
      );
    case 'flame':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <path
            d="M33 13c2 9 11 14 11 24a12 12 0 1 1-24 0c0-7 5-12 8-17 0 4 2 6 4 7-1-5 0-9 1-14z"
            fill={accent}
            fillOpacity="0.82"
          />
          <path
            d="M32 28c2 4 5 7 5 11a5 5 0 1 1-10 0c0-4 3-7 5-11z"
            fill="#F8F7FA"
            fillOpacity="0.92"
          />
        </svg>
      );
    case 'halo':
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <circle cx="32" cy="32" r="13" fill="none" stroke={accent} strokeWidth="2.8" opacity="0.9" />
          <circle cx="32" cy="32" r="7" fill="#F8F7FA" fillOpacity="0.9" />
          <ellipse cx="32" cy="32" rx="22" ry="7" transform="rotate(-24 32 32)" fill="none" stroke="#F8F7FA" strokeWidth="1.4" opacity="0.55" />
        </svg>
      );
    case 'orb':
    default:
      return (
        <svg viewBox="0 0 64 64" className="soul-avatar-svg" aria-hidden="true">
          <circle cx="32" cy="32" r="15" fill={accent} fillOpacity="0.28" stroke={accent} strokeWidth="1.8" />
          <circle cx="32" cy="32" r="7.5" fill="#F8F7FA" fillOpacity="0.92" />
          <circle cx="24" cy="24" r="2.2" fill="#F8F7FA" fillOpacity="0.65" />
        </svg>
      );
  }
}

export default function SoulAvatar({
  themeId = 'midnight',
  patternId = 'orb',
  accent = '#FF704F',
  size = 'md',
  hasActiveMoment = false,
  onClick,
  className = '',
  title
}) {
  const theme = getThemeObj(themeId);
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      title={title}
      className={`soul-avatar-root soul-avatar-${size} ${hasActiveMoment ? 'has-active-moment' : ''} ${onClick ? 'clickable' : ''} ${className}`}
      style={{
        '--soul-accent': accent || '#FF704F',
        '--soul-glow': theme.glow
      }}
    >
      <div
        className="soul-avatar-inner"
        style={{
          background: theme.gradient
        }}
      >
        <div className="soul-avatar-ambient" />
        {renderAbstractPattern(patternId, accent || '#FF704F')}
      </div>
    </Wrapper>
  );
}
