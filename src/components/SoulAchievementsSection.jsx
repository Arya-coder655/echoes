import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, Eye, EyeOff, Lock, Sparkles } from 'lucide-react';
import { formatDateShort, formatNumber } from '../utils/formatters';

function BadgeArt({ badgeId, unlocked }) {
  const stroke = unlocked ? 'url(#badgeGlowGrad)' : 'rgba(156,163,175,0.45)';
  const fillAccent = unlocked ? '#FF704F' : 'rgba(156,163,175,0.22)';
  const secondary = unlocked ? '#49358D' : 'rgba(73,53,141,0.25)';

  return (
    <svg viewBox="0 0 64 64" className={`soul-badge-svg ${unlocked ? 'unlocked' : 'locked'}`} aria-hidden="true">
      <defs>
        <linearGradient id="badgeGlowGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FC2904" />
          <stop offset="60%" stopColor="#FF704F" />
          <stop offset="100%" stopColor="#B58445" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill={secondary} fillOpacity="0.28" stroke={stroke} strokeWidth="2" />
      <circle cx="32" cy="32" r="23" fill="none" stroke={stroke} strokeOpacity="0.35" strokeDasharray="3 3" strokeWidth="1" />
      {badgeId === 'first_whisper' && (
        <path d="M22 40c8-1 17-9 20-20-9 2-17 8-20 20zm0 0l-4 5m8-9l9-9" fill="none" stroke={fillAccent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {badgeId === 'open_heart' && (
        <path d="M32 46s-13-8.2-13-17.4C19 23.6 22.8 20 27.3 20c2.2 0 4.1 1 4.7 2.8.6-1.8 2.5-2.8 4.7-2.8C41.2 20 45 23.6 45 28.6 45 37.8 32 46 32 46z" fill={fillAccent} fillOpacity="0.25" stroke={fillAccent} strokeWidth="2.2" />
      )}
      {badgeId === 'gentle_stranger' && (
        <g stroke={fillAccent} strokeWidth="2.2" fill="none" strokeLinecap="round">
          <path d="M21 37c0-7 5-13 11-13s11 6 11 13" />
          <circle cx="32" cy="20" r="4" fill={fillAccent} fillOpacity="0.35" />
          <path d="M19 42h26" />
        </g>
      )}
      {badgeId === 'light_bringer' && (
        <g stroke={fillAccent} strokeWidth="2.2" fill="none" strokeLinecap="round">
          <circle cx="32" cy="32" r="7" fill={fillAccent} fillOpacity="0.3" />
          <path d="M32 16v4m0 24v4M16 32h4m24 0h4M21 21l3 3m16 16l3 3m0-22l-3 3M24 40l-3 3" />
        </g>
      )}
      {badgeId === 'storyteller' && (
        <g stroke={fillAccent} strokeWidth="2.1" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="20" y="20" width="24" height="24" rx="5" fill={fillAccent} fillOpacity="0.16" />
          <path d="M26 27h12M26 32h12M26 37h7" />
        </g>
      )}
      {badgeId === 'kind_soul' && (
        <path d="M32 17l3.8 8.7L45 27l-6.8 6.4 1.7 9.4L32 38.1l-7.9 4.7 1.7-9.4L19 27l9.2-1.3z" fill={fillAccent} fillOpacity="0.28" stroke={fillAccent} strokeWidth="2.1" strokeLinejoin="round" />
      )}
      {badgeId === 'deep_thinker' && (
        <g stroke={fillAccent} strokeWidth="2.1" fill="none" strokeLinecap="round">
          <path d="M36 20a12 12 0 1 0 8 15 9.5 9.5 0 0 1-8-15z" fill={fillAccent} fillOpacity="0.25" />
          <circle cx="40" cy="22" r="2" fill={fillAccent} />
        </g>
      )}
      {badgeId === 'connected_souls' && (
        <g stroke={fillAccent} strokeWidth="2.1" fill="none">
          <circle cx="26" cy="32" r="7.5" fill={fillAccent} fillOpacity="0.2" />
          <circle cx="38" cy="32" r="7.5" fill={fillAccent} fillOpacity="0.2" />
        </g>
      )}
      {badgeId === 'consistent_voice' && (
        <g stroke={fillAccent} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 35l6-7 6 5 7-10 9 7" />
          <circle cx="46" cy="30" r="2.5" fill={fillAccent} />
        </g>
      )}
    </svg>
  );
}

export default function SoulAchievementsSection({
  achievements = [],
  isOwner = false,
  showAchievements = true,
  onToggleGlobalVisibility,
  onToggleBadgeVisibility
}) {
  const { t, i18n } = useTranslation();
  const [updatingId, setUpdatingId] = useState(null);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const visibleBadges = isOwner ? achievements : achievements.filter((a) => a.unlocked && a.isPublic !== false);

  const handleGlobalToggle = async () => {
    if (!onToggleGlobalVisibility || updatingId === 'global') return;
    setUpdatingId('global');
    try {
      await onToggleGlobalVisibility(!showAchievements);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleBadgeToggle = async (badge) => {
    if (!onToggleBadgeVisibility || !badge.unlocked || updatingId === badge.id) return;
    setUpdatingId(badge.id);
    try {
      await onToggleBadgeVisibility(badge.id, !badge.isPublic);
    } finally {
      setUpdatingId(null);
    }
  };

  if (!isOwner && (!showAchievements || visibleBadges.length === 0)) {
    return null;
  }

  return (
    <section className="soul-badges-section" aria-label={t('badges.title')}>
      <div className="soul-badges-header">
        <div>
          <h4>
            <Award size={16} />
            <span>{t('badges.title')}</span>
            <span className="soul-badges-count">
              {formatNumber(unlockedCount, i18n.language)}/{formatNumber(achievements.length || 9, i18n.language)}
            </span>
          </h4>
          <p className="soul-badges-subtitle">
            {isOwner
              ? t('badges.subtitleOwner')
              : t('badges.subtitleVisitor')}
          </p>
        </div>

        {isOwner && (
          <button
            type="button"
            className={`soul-badges-vis-btn ${showAchievements ? 'active' : ''}`}
            onClick={handleGlobalToggle}
            disabled={updatingId === 'global'}
            title={showAchievements ? t('badges.showAllPublic') : t('badges.hideAllPublic')}
          >
            {showAchievements ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>{showAchievements ? t('badges.showAllPublic') : t('badges.hideAllPublic')}</span>
          </button>
        )}
      </div>

      <div className="soul-badges-grid">
        {visibleBadges.map((badge) => {
          const pct = Math.min(100, Math.round(((badge.progress || 0) / Math.max(1, badge.target || 1)) * 100));
          const title = t(`badges.items.${badge.id}.title`, { defaultValue: badge.title });
          const desc = t(`badges.items.${badge.id}.desc`, { defaultValue: badge.description });
          return (
            <div
              key={badge.id}
              className={`soul-badge-card ${badge.unlocked ? 'unlocked' : 'locked'}`}
              title={desc}
            >
              <div className="soul-badge-art-wrap">
                <BadgeArt badgeId={badge.id} unlocked={badge.unlocked} />
                {!badge.unlocked && (
                  <span className="soul-badge-lock-chip" aria-hidden="true">
                    <Lock size={11} />
                  </span>
                )}
              </div>

              <div className="soul-badge-body">
                <div className="soul-badge-title-row">
                  <span className="soul-badge-name">{title}</span>
                  {badge.unlocked && <Sparkles size={12} className="soul-badge-sparkle" />}
                </div>
                <p className="soul-badge-desc">{desc}</p>

                {badge.unlocked ? (
                  <div className="soul-badge-meta-row">
                    <span className="soul-badge-date">
                      {t('badges.unlockedOn', {
                        date: badge.unlockedAt ? formatDateShort(badge.unlockedAt, i18n.language) : ''
                      })}
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        className="soul-badge-eye-btn"
                        onClick={() => handleBadgeToggle(badge)}
                        disabled={updatingId === badge.id}
                        title={badge.isPublic ? t('badges.hideAllPublic') : t('badges.showAllPublic')}
                      >
                        {badge.isPublic ? <Eye size={12} /> : <EyeOff size={12} />}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="soul-badge-progress-wrap">
                    <div className="soul-badge-progress-bar">
                      <span style={{ width: `${pct}%` }} />
                    </div>
                    <span className="soul-badge-progress-label">
                      {formatNumber(badge.progress || 0, i18n.language)}/{formatNumber(badge.target || 1, i18n.language)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
