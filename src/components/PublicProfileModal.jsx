import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Grid,
  Compass,
  Heart,
  MessageCircle,
  Lock,
  Share2,
  Check,
  Sparkles,
  Calendar,
  ArrowLeft,
  MoreHorizontal,
  ShieldBan,
  VolumeX,
  Flag
} from 'lucide-react';
import SoulAvatar, { getMoodMeta, getThemeObj } from './SoulAvatar';
import EchoDetailModal from './EchoDetailModal';
import { EchoMomentViewerModal } from './EchoMomentModal';
import SafetyReportModal from './SafetyReportModal';
import SoulAchievementsSection from './SoulAchievementsSection';
import { ProfileHeroSkeleton } from './SoulSkeletons';
import { formatRelativeTime, formatNumber, formatDateShort } from '../utils/formatters';
import {
  fetchPublicProfile,
  buildPublicProfileUrl,
  blockUserInDb,
  muteUserInDb
} from '../utils/api';
import { CATEGORIES, THEME_PALETTES } from '../data/initialEchoes';

export default function PublicProfileModal({
  username,
  onClose,
  onOpenComments,
  onOpenShare,
  onSelectEcho,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('echoes'); // 'echoes' | 'story'
  const [copiedLink, setCopiedLink] = useState(false);
  const [detailEcho, setDetailEcho] = useState(null);
  const [momentViewer, setMomentViewer] = useState({ open: false, index: 0 });
  const [safetyMenuOpen, setSafetyMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const loadPublic = useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const res = await fetchPublicProfile(username);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    setSafetyMenuOpen(false);
    loadPublic();
  }, [loadPublic]);

  if (!username) return null;

  const handleCopyProfileLink = () => {
    const url = buildPublicProfileUrl(username);
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    onToast?.(t('profileShare.toastLinkCopied'));
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const getCategoryMeta = (catId) => CATEGORIES.find((c) => c.id === catId) || { label: catId || 'Sanctuary' };
  const getEchoTheme = (themeId) => THEME_PALETTES.find((th) => th.id === themeId) || THEME_PALETTES[0];

  const profile = data?.profile;
  const stats = data?.stats;
  const journey = data?.journey;
  const moments = data?.moments || [];
  const echoes = data?.echoes || [];
  const moodMeta = getMoodMeta(profile?.mood);
  const topCatMeta = journey?.topCategory ? getCategoryMeta(journey.topCategory.id) : null;

  return (
    <div className="composer-modal-backdrop myecho-profile-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={`@${username}`}>
      <div className="myecho-profile-shell public-profile-shell" onClick={(e) => e.stopPropagation()}>
        <header className="myecho-topbar">
          <div className="myecho-topbar-left">
            <button type="button" className="myecho-topbar-icon-btn" onClick={onClose} title={t('common.back')} aria-label={t('common.back')}>
              <ArrowLeft size={18} />
            </button>
            <span className="myecho-topbar-handle">@{String(username).replace(/^@+/, '')}</span>
            <span className="myecho-public-badge">{t('publicProfile.sanctuaryBadge')}</span>
          </div>

          <div className="myecho-topbar-actions">
            {data?.found && !data?.isOwnProfile && (
              <div className="echo-detail-menu-wrap">
                <button
                  type="button"
                  className="myecho-topbar-icon-btn"
                  onClick={() => setSafetyMenuOpen((o) => !o)}
                  title={t('card.more')}
                  aria-label={t('card.more')}
                >
                  <MoreHorizontal size={17} />
                </button>
                {safetyMenuOpen && (
                  <div className="safety-dropdown-menu" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={async () => {
                        setSafetyMenuOpen(false);
                        const res = await muteUserInDb('profile', username);
                        if (res.success) {
                          onToast?.(t('card.toastMuted'));
                          window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                          loadPublic();
                        } else {
                          onToast?.(res.error || t('common.errorGeneric'));
                        }
                      }}
                    >
                      <VolumeX size={14} />
                      <span>{data?.viewerMuted ? t('publicProfile.muted') : t('publicProfile.muteSoul')}</span>
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={async () => {
                        setSafetyMenuOpen(false);
                        const res = await blockUserInDb('profile', username);
                        if (res.success) {
                          onToast?.(t('card.toastBlocked'));
                          window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                          loadPublic();
                        } else {
                          onToast?.(res.error || t('common.errorGeneric'));
                        }
                      }}
                    >
                      <ShieldBan size={14} />
                      <span>{t('publicProfile.blockSoul')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSafetyMenuOpen(false);
                        setReportOpen(true);
                      }}
                    >
                      <Flag size={14} />
                      <span>{t('publicProfile.reportProfile')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              className="myecho-topbar-icon-btn"
              onClick={handleCopyProfileLink}
              title={t('profileShare.copyLink')}
              aria-label={t('profileShare.copyLink')}
            >
              {copiedLink ? <Check size={17} className="text-emerald-400" /> : <Share2 size={17} />}
            </button>
            <button type="button" className="myecho-topbar-icon-btn close-x" onClick={onClose} aria-label={t('common.close')}>
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="myecho-scroll-canvas">
          {loading ? (
            <ProfileHeroSkeleton />
          ) : !data?.found ? (
            <div className="sanctuary-empty-state">
              <div className="sanctuary-empty-icon">
                <Sparkles size={26} />
              </div>
              <h4>{t('publicProfile.notFoundTitle', { handle: String(username).replace(/^@+/, '') })}</h4>
              <p>{t('publicProfile.notFoundDesc')}</p>
              <button type="button" className="profile-btn-accent" onClick={onClose}>
                {t('publicProfile.exploreAll')}
              </button>
            </div>
          ) : data.restricted ? (
            <div className="public-restricted-container">
              <SoulAvatar
                themeId={profile?.avatarTheme}
                patternId={profile?.avatarPattern}
                accent={profile?.avatarAccent}
                size="xl"
              />
              <h3 className="myecho-display-name">{profile?.displayName}</h3>
              <span className="myecho-handle-subline">@{profile?.username}</span>
              <div className="restricted-notice-card">
                <Lock size={22} className="text-amber-400" />
                <h4>
                  {data.reason === 'sharing_disabled'
                    ? t('publicProfile.sharingPausedTitle')
                    : t('publicProfile.privateTitle')}
                </h4>
                <p>
                  {data.reason === 'sharing_disabled'
                    ? t('publicProfile.sharingPausedDesc')
                    : t('publicProfile.privateDesc')}
                </p>
              </div>
              <button type="button" className="profile-btn-secondary" onClick={onClose}>
                {t('publicProfile.returnFeed')}
              </button>
            </div>
          ) : (
            <>
              {/* Public Profile Hero Header */}
              <section className="myecho-hero-section">
                <div className="myecho-hero-top-row">
                  <div className="myecho-avatar-col">
                    <SoulAvatar
                      themeId={profile.avatarTheme}
                      patternId={profile.avatarPattern}
                      accent={profile.avatarAccent}
                      size="xl"
                      hasActiveMoment={moments.length > 0}
                      onClick={() => moments.length > 0 && setMomentViewer({ open: true, index: 0 })}
                    />
                  </div>

                  <div className="myecho-identity-col">
                    <div className="myecho-name-mood-row">
                      <h2 className="myecho-display-name">{profile.displayName}</h2>
                      <span className="myecho-mood-pill">
                        <span>{moodMeta.emoji}</span>
                        <span>{t(`moods.${moodMeta.id}.name`, { defaultValue: moodMeta.id })}</span>
                      </span>
                    </div>

                    <div className="myecho-handle-subline">@{profile.username}</div>

                    <div className="myecho-stats-row">
                      <button type="button" className={`myecho-stat-btn ${activeTab === 'echoes' ? 'active' : ''}`} onClick={() => setActiveTab('echoes')}>
                        <strong>{formatNumber(stats?.echoes || 0, i18n.language)}</strong>
                        <span>{t('myEcho.statEchoes')}</span>
                      </button>
                      <div className="myecho-stat-divider" />
                      <div className="myecho-stat-btn static">
                        <strong>{formatNumber(stats?.reflections || 0, i18n.language)}</strong>
                        <span>{t('myEcho.statReflections')}</span>
                      </div>
                      <div className="myecho-stat-divider" />
                      <div className="myecho-stat-btn static">
                        <strong>{formatNumber(stats?.connections || 0, i18n.language)}</strong>
                        <span>{t('myEcho.statConnections')}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="myecho-bio-block">
                  {profile.bio && <p className="myecho-bio-text">{profile.bio}</p>}
                  {profile.quote && <p className="myecho-quote-line">&ldquo;{profile.quote}&rdquo;</p>}
                </div>
              </section>

              {/* Public Active Moments */}
              {moments.length > 0 && (
                <section className="echo-moments-strip" aria-label={t('settings.publicMoments')}>
                  <div className="moments-scroll-track">
                    {moments.map((m, idx) => {
                      const mTheme = getThemeObj(m.gradientId);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className="moment-bubble-item"
                          onClick={() => setMomentViewer({ open: true, index: idx })}
                        >
                          <div className="moment-bubble-ring active-ring">
                            <div className="moment-bubble-core" style={{ background: mTheme.gradient }}>
                              <span className="moment-bubble-emoji">{m.moodIcon}</span>
                            </div>
                          </div>
                          <span className="moment-bubble-label">{t(`moments.types.${m.momentType}`, { defaultValue: m.momentType })}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Content Nav */}
              <nav className="profile-content-nav">
                <button
                  type="button"
                  className={`profile-nav-tab ${activeTab === 'echoes' ? 'active' : ''}`}
                  onClick={() => setActiveTab('echoes')}
                >
                  <Grid size={16} />
                  <span>{t('myEcho.statEchoes')}</span>
                </button>
                <button
                  type="button"
                  className={`profile-nav-tab ${activeTab === 'story' ? 'active' : ''}`}
                  onClick={() => setActiveTab('story')}
                >
                  <Compass size={16} />
                  <span>{t('myEcho.tabStory')}</span>
                </button>
              </nav>

              <div className="profile-content-stage">
                {activeTab === 'echoes' ? (
                  echoes.length === 0 ? (
                    <div className="sanctuary-empty-state compact">
                      <h4>{t('myEcho.emptyEchoesTitle')}</h4>
                      <p>{t('myEcho.emptyEchoesDesc')}</p>
                    </div>
                  ) : (
                    <div className="ig-echo-grid">
                      {echoes.map((post) => {
                        const theme = getEchoTheme(post.themeId);
                        const cat = getCategoryMeta(post.category);
                        return (
                          <article
                            key={post.id}
                            className="ig-echo-tile"
                            style={{
                              '--tile-color': theme.color,
                              '--tile-border': theme.border,
                              '--tile-bg': theme.bg
                            }}
                            onClick={() => setDetailEcho(post)}
                          >
                            {post.image ? (
                              <div className="ig-tile-bg-image">
                                <img src={post.image} alt="" loading="lazy" />
                                <div className="ig-tile-image-scrim" />
                              </div>
                            ) : (
                              <div className="ig-tile-gradient-bg" />
                            )}

                            <div className="ig-tile-top">
                              <span className="ig-tile-cat">{t(`categories.${post.category}`, { defaultValue: cat.label })}</span>
                              <span className="ig-tile-date">{formatRelativeTime(post.timestamp, i18n.language)}</span>
                            </div>

                            <div className="ig-tile-middle">
                              <div className="ig-tile-recipient">{post.name || t('composer.defaultRecipient')}</div>
                              <p className="ig-tile-snippet">{post.message}</p>
                            </div>

                            <div className="ig-tile-bottom">
                              <div className="ig-tile-counts">
                                <span><Heart size={12} /> {formatNumber(post.likes || 0, i18n.language)}</span>
                                <span><MessageCircle size={12} /> {formatNumber(post.commentsCount || 0, i18n.language)}</span>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="soul-story-pane">
                    <div className="soul-story-card">
                      <div className="soul-section-heading">
                        <Sparkles size={16} className="text-accent" />
                        <h3>{t('myEcho.storyHeading')}</h3>
                      </div>

                      <div className="soul-story-traits-grid">
                        <div className="soul-trait-box">
                          <span className="trait-label">{t('myEcho.currentMood')}</span>
                          <span className="trait-value">{moodMeta.emoji} {t(`moods.${moodMeta.id}.name`, { defaultValue: moodMeta.id })}</span>
                          <span className="trait-sub">{t(`moods.${moodMeta.id}.desc`, { defaultValue: moodMeta.desc })}</span>
                        </div>
                        <div className="soul-trait-box">
                          <span className="trait-label">{t('myEcho.resonantWall')}</span>
                          <span className="trait-value">{topCatMeta ? t(`categories.${journey.topCategory.id}`, { defaultValue: topCatMeta.label }) : t('myEcho.undiscovered')}</span>
                        </div>
                        <div className="soul-trait-box">
                          <span className="trait-label">{t('myEcho.echoesThisMonth')}</span>
                          <span className="trait-value">{formatNumber(journey?.echoesThisMonth || 0, i18n.language)}</span>
                        </div>
                        <div className="soul-trait-box">
                          <span className="trait-label">{t('myEcho.hereSince')}</span>
                          <span className="trait-value">
                            {formatDateShort(profile.memberSince || Date.now(), i18n.language)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {journey?.timelineEchoes?.length > 0 && (
                      <div className="emotional-journey-card">
                        <div className="soul-section-heading">
                          <Calendar size={16} className="text-amber-400" />
                          <h3>{t('myEcho.chaptersReleased')}</h3>
                        </div>
                        <div className="journey-timeline-list">
                          {journey.timelineEchoes.map((item) => {
                            const tPalette = getEchoTheme(item.themeId);
                            const cMeta = getCategoryMeta(item.category);
                            return (
                              <div
                                key={item.id}
                                className="journey-timeline-node"
                                onClick={() => {
                                  const match = echoes.find(e => e.id === item.id);
                                  if (match) setDetailEcho(match);
                                }}
                              >
                                <span className="timeline-dot" style={{ backgroundColor: tPalette.color }} />
                                <div className="timeline-node-content">
                                  <div className="timeline-node-top">
                                    <span className="timeline-cat" style={{ color: tPalette.color }}>{t(`categories.${item.category}`, { defaultValue: cMeta.label })}</span>
                                    <span className="timeline-date">{formatRelativeTime(item.timestamp, i18n.language)}</span>
                                  </div>
                                  <p className="timeline-snippet">&ldquo;{item.snippet}&rdquo;</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <SoulAchievementsSection
                      achievements={data?.achievements || []}
                      isOwner={false}
                      showAchievements={profile?.showAchievements !== false}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <EchoMomentViewerModal
          isOpen={momentViewer.open}
          moments={moments}
          initialIndex={momentViewer.index}
          profile={profile}
          isOwner={false}
          onClose={() => setMomentViewer({ open: false, index: 0 })}
          onMomentUpdated={(momentId, patch) => {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    moments: (prev.moments || []).map((m) =>
                      m.id === momentId ? { ...m, ...patch } : m
                    )
                  }
                : prev
            );
          }}
          onToast={onToast}
        />

        <EchoDetailModal
          isOpen={Boolean(detailEcho)}
          echo={detailEcho}
          mode="public"
          onClose={() => setDetailEcho(null)}
          onOpenComments={(e) => {
            onClose();
            onOpenComments?.(e);
          }}
          onOpenShare={(e) => onOpenShare?.(e)}
          onSelectInFeed={(id) => {
            onClose();
            onSelectEcho?.(id);
          }}
          onSafetyUpdated={() => {
            loadPublic();
          }}
          onToast={onToast}
        />

        <SafetyReportModal
          isOpen={reportOpen}
          targetType="profile"
          targetId={username}
          targetLabel={profile?.displayName ? `${profile.displayName} (@${profile.username})` : `@${username}`}
          onClose={() => setReportOpen(false)}
          onToast={onToast}
        />
      </div>
    </div>
  );
}
