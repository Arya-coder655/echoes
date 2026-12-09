import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Grid,
  Bookmark,
  MessageSquare,
  Compass,
  Bell,
  Settings,
  Edit3,
  Share2,
  Plus,
  Heart,
  MessageCircle,
  CornerDownRight,
  Trash2,
  ExternalLink,
  Clock,
  Lock,
  Globe,
  Sparkles,
  Feather,
  Calendar,
  ShieldCheck,
  AlertTriangle,
  HeartHandshake
} from 'lucide-react';
import SoulAvatar, { getMoodMeta, getThemeObj } from './SoulAvatar';
import ProfileEditModal from './ProfileEditModal';
import ProfileSettingsModal from './ProfileSettingsModal';
import ProfileShareModal from './ProfileShareModal';
import EchoDetailModal from './EchoDetailModal';
import { EchoMomentCreatorModal, EchoMomentViewerModal } from './EchoMomentModal';
import SoulConnectionsPanel from './SoulConnectionsPanel';
import SoulAchievementsSection from './SoulAchievementsSection';
import { SoulGridSkeleton } from './SoulSkeletons';
import { formatRelativeTime, formatNumber, formatDateShort } from '../utils/formatters';
import {
  getCachedLocalProfile,
  fetchMyEchoProfile,
  fetchMyEchoPosts,
  deleteMyEchoPost,
  fetchMyEchoBookmarks,
  removeMyEchoBookmark,
  fetchMyEchoComments,
  deleteMyEchoComment,
  fetchMyEchoReplies,
  fetchMyEchoNotifications,
  markMyEchoNotificationsRead,
  fetchMyEchoAchievements,
  updateAchievementVisibilityInDb
} from '../utils/api';
import { CATEGORIES, THEME_PALETTES } from '../data/initialEchoes';

const RX_EMOJI = {
  heart: '❤️',
  hug: '🫂',
  moved: '🥺',
  hope: '✨',
  peace: '🤍',
  powerful: '🔥',
  gratitude: '🙏'
};

export default function MyEchoModal({
  isOpen,
  initialTab = null,
  initialConnectionToken = null,
  onClose,
  onOpenComposer,
  onOpenComments,
  onOpenShare,
  onSelectEcho,
  onPreviewPublicProfile,
  onEchoDeleted,
  onBookmarkRemoved,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [activeTab, setActiveTab] = useState(initialTab || 'echoes'); // 'echoes' | 'saved' | 'reflections' | 'journey' | 'connections' | 'activity'
  const [activitySubTab, setActivitySubTab] = useState('replies'); // 'replies' | 'notifications'

  const [profile, setProfile] = useState(() => getCachedLocalProfile());
  const [stats, setStats] = useState({
    echoes: 0,
    reflections: 0,
    connections: 0,
    likesReceived: 0,
    sharesReceived: 0,
    repliesReceived: 0,
    bookmarks: 0,
    unreadNotifications: 0
  });
  const [journey, setJourney] = useState(null);
  const [moments, setMoments] = useState([]);
  const [achievements, setAchievements] = useState([]);

  const [posts, setPosts] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [reflections, setReflections] = useState([]);
  const [replies, setReplies] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingTab, setLoadingTab] = useState(false);
  const [error, setError] = useState(null);

  // Sub-modals state
  const [editOpen, setEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareProfileOpen, setShareProfileOpen] = useState(false);
  const [momentCreatorOpen, setMomentCreatorOpen] = useState(false);
  const [momentViewerState, setMomentViewerState] = useState({ open: false, index: 0 });
  const [detailEcho, setDetailEcho] = useState(null); // { echo, mode }
  const [deleteCommentConfirm, setDeleteCommentConfirm] = useState(null);
  const [isDeletingComment, setIsDeletingComment] = useState(false);

  // Lock background scroll
  useEffect(() => {
    if (!isOpen) return;
    const origOverflow = document.body.style.overflow;
    const origPad = document.body.style.paddingRight;
    const sw = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (sw > 0) document.body.style.paddingRight = `${sw}px`;

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (deleteCommentConfirm) setDeleteCommentConfirm(null);
        else if (detailEcho) setDetailEcho(null);
        else if (momentViewerState.open) setMomentViewerState({ open: false, index: 0 });
        else if (momentCreatorOpen) setMomentCreatorOpen(false);
        else if (shareProfileOpen) setShareProfileOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (editOpen) setEditOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = origOverflow;
      document.body.style.paddingRight = origPad;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose, deleteCommentConfirm, detailEcho, momentViewerState.open, momentCreatorOpen, shareProfileOpen, settingsOpen, editOpen]);

  const loadProfileBundle = useCallback(async () => {
    setLoadingProfile(true);
    setError(null);
    try {
      const res = await fetchMyEchoProfile();
      if (res && res.success) {
        setProfile(res.profile);
        if (res.stats) setStats(res.stats);
        if (res.journey) setJourney(res.journey);
        if (Array.isArray(res.moments)) setMoments(res.moments);
        if (Array.isArray(res.achievements)) {
          setAchievements(res.achievements);
        } else {
          fetchMyEchoAchievements().then((achRes) => {
            if (achRes.success && Array.isArray(achRes.achievements)) {
              setAchievements(achRes.achievements);
            }
          });
        }
      } else if (res?.error) {
        setError('Could not connect to the sanctuary server. Some live profile info may be delayed.');
      }
    } catch {
      setError('Could not load your profile right now.');
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  const loadTabData = useCallback(async (tab) => {
    if (tab === 'journey' || tab === 'connections') return; // handled by profile bundle / SoulConnectionsPanel
    setLoadingTab(true);
    try {
      if (tab === 'echoes') {
        const res = await fetchMyEchoPosts(1, 50);
        setPosts(res.items || []);
      } else if (tab === 'saved') {
        const res = await fetchMyEchoBookmarks();
        setBookmarks(res.items || []);
      } else if (tab === 'reflections') {
        const res = await fetchMyEchoComments(1, 50);
        setReflections(res.items || []);
      } else if (tab === 'activity') {
        const [repRes, notifRes] = await Promise.all([
          fetchMyEchoReplies(),
          fetchMyEchoNotifications()
        ]);
        setReplies(repRes.items || []);
        setNotifications(notifRes.items || []);
        if (typeof notifRes.unreadCount === 'number') {
          setStats((prev) => ({ ...prev, unreadNotifications: notifRes.unreadCount }));
        }
      }
    } catch (err) {
      console.warn(`Tab ${tab} load error:`, err);
    } finally {
      setLoadingTab(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen) {
      loadProfileBundle();
      loadTabData(activeTab);
    }
  }, [isOpen, activeTab, loadProfileBundle, loadTabData]);

  const handleConnectionsChanged = useCallback((activeCount) => {
    setStats((prev) => (prev.connections === activeCount ? prev : { ...prev, connections: activeCount }));
  }, []);

  const handleOpenPartnerPublicProfile = useCallback((uname) => {
    onClose();
    onPreviewPublicProfile?.(uname);
  }, [onClose, onPreviewPublicProfile]);

  const handleDeleteEcho = async (echoId) => {
    const res = await deleteMyEchoPost(echoId);
    if (res.success) {
      setPosts((prev) => prev.filter((p) => p.id !== echoId));
      setStats((prev) => ({ ...prev, echoes: Math.max(0, prev.echoes - 1) }));
      onToast?.(t('myEcho.eraseForever'));
      onEchoDeleted?.(echoId);
      loadProfileBundle();
    } else {
      onToast?.(res.error || t('common.errorGeneric'));
    }
  };

  const handleRemoveBookmark = async (echoId) => {
    const res = await removeMyEchoBookmark(echoId);
    if (res.success) {
      setBookmarks((prev) => prev.filter((b) => b.id !== echoId));
      setStats((prev) => ({ ...prev, bookmarks: Math.max(0, prev.bookmarks - 1) }));
      onToast?.(t('card.toastBookmarkRemoved'));
      onBookmarkRemoved?.(echoId);
    }
  };

  const handleConfirmDeleteComment = async () => {
    if (!deleteCommentConfirm) return;
    setIsDeletingComment(true);
    try {
      const res = await deleteMyEchoComment(deleteCommentConfirm.id);
      if (res.success) {
        setReflections((prev) => prev.filter((r) => r.id !== deleteCommentConfirm.id));
        setStats((prev) => ({ ...prev, reflections: Math.max(0, prev.reflections - 1) }));
        onToast?.(t('comments.toastDeleted'));
        loadProfileBundle();
      } else {
        onToast?.(res.error || t('comments.toastFailed'));
      }
    } finally {
      setIsDeletingComment(false);
      setDeleteCommentConfirm(null);
    }
  };

  const handleMarkAllRead = async () => {
    await markMyEchoNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setReplies((prev) => prev.map((r) => ({ ...r, isRead: true })));
    setStats((prev) => ({ ...prev, unreadNotifications: 0 }));
    onToast?.(t('myEcho.markAllRead'));
  };

  const getCategoryMeta = (catId) => {
    return CATEGORIES.find((c) => c.id === catId) || { label: catId || 'Sanctuary' };
  };

  const getEchoTheme = (themeId) => {
    return THEME_PALETTES.find((t) => t.id === themeId) || THEME_PALETTES[0];
  };

  if (!isOpen) return null;

  const moodMeta = getMoodMeta(profile?.mood);
  const topCatMeta = journey?.topCategory ? getCategoryMeta(journey.topCategory.id) : null;
  const maxDailyCount = journey?.dailyActivity
    ? Math.max(1, ...journey.dailyActivity.map((d) => d.total))
    : 1;

  return (
    <div
      className="composer-modal-backdrop myecho-profile-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('nav.myEcho')}
    >
      <div
        className="myecho-profile-shell"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. COMPACT SOCIAL TOP BAR */}
        <header className="myecho-topbar">
          <div className="myecho-topbar-left">
            <span className="myecho-topbar-handle">
              @{profile?.username || '...'}
            </span>
            {profile && (
              <span
                className={`myecho-privacy-pill ${profile.isPublic ? 'public' : 'private'}`}
                title={profile.isPublic ? t('myEcho.publicStatus') : t('myEcho.privateStatus')}
              >
                {profile.isPublic ? <Globe size={11} /> : <Lock size={11} />}
                <span>{profile.isPublic ? t('myEcho.publicStatus') : t('myEcho.privateStatus')}</span>
              </span>
            )}
          </div>

          <div className="myecho-topbar-actions">
            <button
              type="button"
              className={`myecho-topbar-icon-btn ${activeTab === 'activity' ? 'active' : ''}`}
              onClick={() => setActiveTab('activity')}
              title={t('myEcho.tabActivity')}
              aria-label={t('myEcho.tabActivity')}
            >
              <Bell size={18} />
              {stats.unreadNotifications > 0 && (
                <span className="topbar-unread-badge">
                  {stats.unreadNotifications > 9 ? '9+' : formatNumber(stats.unreadNotifications, i18n.language)}
                </span>
              )}
            </button>

            <button
              type="button"
              className="myecho-topbar-icon-btn"
              onClick={() => setSettingsOpen(true)}
              title={t('settings.title')}
              aria-label={t('settings.title')}
            >
              <Settings size={18} />
            </button>

            <button
              type="button"
              className="myecho-topbar-icon-btn close-x"
              onClick={onClose}
              aria-label={t('common.close')}
            >
              <X size={20} />
            </button>
          </div>
        </header>

        {/* 2. SCROLLABLE SOCIAL PROFILE CANVAS */}
        <div className="myecho-scroll-canvas">
          {error && (
            <div className="myecho-notice-banner">
              <AlertTriangle size={14} />
              <span>{error}</span>
            </div>
          )}

          {/* SECTION A: INSTAGRAM-INSPIRED PROFILE HERO HEADER */}
          <section className="myecho-hero-section">
            <div className="myecho-hero-top-row">
              {/* Circular Abstract Avatar (opens Moment viewer if active, else Avatar Studio) */}
              <div className="myecho-avatar-col">
                <SoulAvatar
                  themeId={profile?.avatarTheme || 'midnight'}
                  patternId={profile?.avatarPattern || 'orb'}
                  accent={profile?.avatarAccent || '#FF704F'}
                  size="xl"
                  hasActiveMoment={moments.length > 0}
                  onClick={() => {
                    if (moments.length > 0) {
                      setMomentViewerState({ open: true, index: 0 });
                    } else {
                      setEditOpen(true);
                    }
                  }}
                  title={moments.length > 0 ? t('moments.createTitle') : t('profileEdit.tabAvatar')}
                />
                <button
                  type="button"
                  className="avatar-quick-add-moment"
                  onClick={() => setMomentCreatorOpen(true)}
                  title={t('moments.createTitle')}
                  aria-label={t('myEcho.newMoment')}
                >
                  <Plus size={13} />
                </button>
              </div>

              {/* Right Column: Name, Handle, Mood & Horizontal Clickable Stats */}
              <div className="myecho-identity-col">
                <div className="myecho-name-mood-row">
                  <h2 className="myecho-display-name">
                    {loadingProfile && !profile ? t('myEcho.awakeningSoul') : (profile?.displayName || 'Midnight Soul')}
                  </h2>
                  <button
                    type="button"
                    className="myecho-mood-pill"
                    onClick={() => setEditOpen(true)}
                    title={t('myEcho.currentMood')}
                  >
                    <span>{moodMeta.emoji}</span>
                    <span>{t(`moods.${moodMeta.id}.name`, { defaultValue: moodMeta.id })}</span>
                  </button>
                </div>

                <div className="myecho-handle-subline">
                  @{profile?.username || '...'}
                </div>

                {/* SECTION B: HORIZONTAL CLICKABLE PROFILE STATISTICS */}
                <div className="myecho-stats-row">
                  <button
                    type="button"
                    className={`myecho-stat-btn ${activeTab === 'echoes' ? 'active' : ''}`}
                    onClick={() => setActiveTab('echoes')}
                  >
                    <strong>{formatNumber(stats.echoes, i18n.language)}</strong>
                    <span>{t('myEcho.statEchoes')}</span>
                  </button>
                  <div className="myecho-stat-divider" />
                  <button
                    type="button"
                    className={`myecho-stat-btn ${activeTab === 'reflections' ? 'active' : ''}`}
                    onClick={() => setActiveTab('reflections')}
                  >
                    <strong>{formatNumber(stats.reflections, i18n.language)}</strong>
                    <span>{t('myEcho.statReflections')}</span>
                  </button>
                  <div className="myecho-stat-divider" />
                  <button
                    type="button"
                    className={`myecho-stat-btn ${activeTab === 'connections' ? 'active' : ''}`}
                    onClick={() => setActiveTab('connections')}
                    title={t('myEcho.tabConnections')}
                  >
                    <strong>{formatNumber(stats.connections, i18n.language)}</strong>
                    <span>{t('myEcho.statConnections')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bio & Personal Quote (UGC preserved verbatim!) */}
            <div className="myecho-bio-block">
              {profile?.bio ? (
                <p className="myecho-bio-text">{profile.bio}</p>
              ) : (
                <p className="myecho-bio-placeholder" onClick={() => setEditOpen(true)}>
                  {t('myEcho.bioPlaceholder')}
                </p>
              )}
              {profile?.quote && (
                <p className="myecho-quote-line">&ldquo;{profile.quote}&rdquo;</p>
              )}
            </div>

            {/* Primary Action Buttons Row */}
            <div className="myecho-profile-actions">
              <button
                type="button"
                className="profile-btn-secondary"
                onClick={() => setEditOpen(true)}
              >
                <Edit3 size={14} />
                <span>{t('myEcho.editProfile')}</span>
              </button>

              <button
                type="button"
                className="profile-btn-secondary"
                onClick={() => setShareProfileOpen(true)}
              >
                <Share2 size={14} />
                <span>{t('myEcho.shareProfile')}</span>
              </button>

              <button
                type="button"
                className="profile-btn-accent"
                onClick={() => {
                  onClose();
                  onOpenComposer?.();
                }}
              >
                <Plus size={15} />
                <span>{t('myEcho.releaseEcho')}</span>
              </button>
            </div>
          </section>

          {/* SECTION 2: ECHO MOMENTS (24h TEMPORARY EMOTIONAL BUBBLES) */}
          <section className="echo-moments-strip" aria-label={t('moments.createTitle')}>
            <div className="moments-scroll-track">
              {/* Create Moment Bubble */}
              <button
                type="button"
                className="moment-bubble-item create-bubble"
                onClick={() => setMomentCreatorOpen(true)}
              >
                <div className="moment-bubble-ring create-ring">
                  <div className="moment-bubble-core create-core">
                    <Plus size={20} />
                  </div>
                </div>
                <span className="moment-bubble-label">{t('myEcho.newMoment')}</span>
              </button>

              {/* Active 24h Moments */}
              {moments.map((m, idx) => {
                const mTheme = getThemeObj(m.gradientId);
                return (
                  <button
                    key={m.id}
                    type="button"
                    className="moment-bubble-item"
                    onClick={() => setMomentViewerState({ open: true, index: idx })}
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

              {/* Thoughtful subtle guide bubbles if user has 0 active moments */}
              {moments.length === 0 && (
                <button
                  type="button"
                  className="moment-empty-hint-pill"
                  onClick={() => setMomentCreatorOpen(true)}
                >
                  <Sparkles size={14} className="text-amber-400" />
                  <span>{t('myEcho.momentEmptyHint')}</span>
                </button>
              )}
            </div>
          </section>

          {/* SECTION 3: MINIMAL INSTAGRAM-STYLE CONTENT NAVIGATION BAR */}
          <nav className="profile-content-nav" aria-label={t('nav.myEcho')}>
            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'echoes' ? 'active' : ''}`}
              onClick={() => setActiveTab('echoes')}
              title={t('myEcho.tabEchoes')}
            >
              <Grid size={16} />
              <span>{t('myEcho.tabEchoes')}</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'saved' ? 'active' : ''}`}
              onClick={() => setActiveTab('saved')}
              title={t('myEcho.tabSaved')}
            >
              <Bookmark size={16} />
              <span>{t('myEcho.tabSaved')}</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'reflections' ? 'active' : ''}`}
              onClick={() => setActiveTab('reflections')}
              title={t('myEcho.tabReflections')}
            >
              <MessageSquare size={16} />
              <span>{t('myEcho.tabReflections')}</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'journey' ? 'active' : ''}`}
              onClick={() => setActiveTab('journey')}
              title={t('myEcho.tabStory')}
            >
              <Compass size={16} />
              <span>{t('myEcho.tabStory')}</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'connections' ? 'active' : ''}`}
              onClick={() => setActiveTab('connections')}
              title={t('myEcho.tabConnections')}
            >
              <HeartHandshake size={16} />
              <span>{t('myEcho.tabConnections')}</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'activity' ? 'active' : ''}`}
              onClick={() => setActiveTab('activity')}
              title={t('myEcho.tabActivity')}
            >
              <Bell size={16} />
              <span>
                {t('myEcho.tabActivity')}
                {stats.unreadNotifications > 0 && <em className="tab-unread-dot" />}
              </span>
            </button>
          </nav>

          {/* SECTION CONTENT PANES */}
          <div className="profile-content-stage">
            {loadingTab ? (
              <SoulGridSkeleton count={6} />
            ) : (
              <>
                {/* VIEW 1: MY ECHOES — INSTAGRAM-STYLE POST GRID */}
                {activeTab === 'echoes' && (
                  <div className="profile-pane">
                    {posts.length === 0 ? (
                      <div className="sanctuary-empty-state">
                        <div className="sanctuary-empty-icon">
                          <Feather size={26} />
                        </div>
                        <h4>{t('myEcho.emptyEchoesTitle')}</h4>
                        <p>{t('myEcho.emptyEchoesDesc')}</p>
                        <button
                          type="button"
                          className="profile-btn-accent"
                          onClick={() => {
                            onClose();
                            onOpenComposer?.();
                          }}
                        >
                          <Plus size={15} />
                          <span>{t('myEcho.releaseFirstEcho')}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="ig-echo-grid">
                        {posts.map((post) => {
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
                              onClick={() => setDetailEcho({ echo: post, mode: 'owner' })}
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
                                  <span><MessageCircle size={12} /> {formatNumber(post.comments?.length || 0, i18n.language)}</span>
                                </div>
                                {post.status === 'under_review' && (
                                  <span className="ig-tile-review-dot" title={t('myEcho.underReview')} />
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 2: SAVED ECHOES GRID */}
                {activeTab === 'saved' && (
                  <div className="profile-pane">
                    {bookmarks.length === 0 ? (
                      <div className="sanctuary-empty-state">
                        <div className="sanctuary-empty-icon sky">
                          <Bookmark size={26} />
                        </div>
                        <h4>{t('myEcho.emptySavedTitle')}</h4>
                        <p>{t('myEcho.emptySavedDesc')}</p>
                        <button type="button" className="profile-btn-secondary" onClick={onClose}>
                          <span>{t('myEcho.exploreSanctuary')}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="ig-echo-grid">
                        {bookmarks.map((bm) => {
                          const theme = getEchoTheme(bm.themeId);
                          const cat = getCategoryMeta(bm.category);
                          return (
                            <article
                              key={bm.id}
                              className="ig-echo-tile"
                              style={{
                                '--tile-color': theme.color,
                                '--tile-border': theme.border,
                                '--tile-bg': theme.bg
                              }}
                              onClick={() => setDetailEcho({ echo: bm, mode: 'saved' })}
                            >
                              {bm.image ? (
                                <div className="ig-tile-bg-image">
                                  <img src={bm.image} alt="" loading="lazy" />
                                  <div className="ig-tile-image-scrim" />
                                </div>
                              ) : (
                                <div className="ig-tile-gradient-bg" />
                              )}

                              <div className="ig-tile-top">
                                <span className="ig-tile-cat">{t(`categories.${bm.category}`, { defaultValue: cat.label })}</span>
                                <button
                                  type="button"
                                  className="ig-tile-unsave-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveBookmark(bm.id);
                                  }}
                                  title={t('card.bookmarkRemove')}
                                  aria-label={t('card.bookmarkRemove')}
                                >
                                  <Bookmark size={13} fill="currentColor" />
                                </button>
                              </div>

                              <div className="ig-tile-middle">
                                <div className="ig-tile-recipient">{bm.name || t('common.anonymous')}</div>
                                <p className="ig-tile-snippet">{bm.message}</p>
                              </div>

                              <div className="ig-tile-bottom">
                                <div className="ig-tile-counts">
                                  <span><Heart size={12} /> {formatNumber(bm.likes || 0, i18n.language)}</span>
                                  <span><MessageCircle size={12} /> {formatNumber(bm.commentsCount || 0, i18n.language)}</span>
                                </div>
                                <span className="ig-tile-saved-ago">{t('myEcho.savedAgo', { time: formatRelativeTime(bm.savedAt, i18n.language) })}</span>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 3: REFLECTIONS (COMMENTS & REPLIES WRITTEN BY USER) */}
                {activeTab === 'reflections' && (
                  <div className="profile-pane">
                    {reflections.length === 0 ? (
                      <div className="sanctuary-empty-state">
                        <div className="sanctuary-empty-icon violet">
                          <MessageSquare size={26} />
                        </div>
                        <h4>{t('myEcho.emptyReflectionsTitle')}</h4>
                        <p>{t('myEcho.emptyReflectionsDesc')}</p>
                        <button type="button" className="profile-btn-secondary" onClick={onClose}>
                          <span>{t('myEcho.readCommunityEchoes')}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="reflections-feed-list">
                        {reflections.map((ref) => {
                          const rxEntries = Object.entries(ref.reactionBreakdown || {});
                          return (
                            <div key={ref.id} className="reflection-story-card">
                              <div className="reflection-story-target">
                                <CornerDownRight size={13} className="text-accent" />
                                <span>
                                  {t('myEcho.onWhisperTo')} <strong>{ref.echoRecipient}</strong> &middot; &ldquo;{ref.echoSnippet}&rdquo;
                                </span>
                              </div>

                              <p className="reflection-story-body">&ldquo;{ref.text}&rdquo;</p>

                              {ref.gifUrl && (
                                <div className="reflection-gif-thumb">
                                  {/\.(mp4|webm)(\?|$)/i.test(ref.gifUrl) ? (
                                    <video src={ref.gifUrl} autoPlay loop muted playsInline disablePictureInPicture />
                                  ) : (
                                    <img src={ref.gifUrl} alt="Reflection GIF" loading="lazy" />
                                  )}
                                </div>
                              )}

                              <div className="reflection-story-footer">
                                <div className="reflection-story-meta">
                                  <span className="reflection-date">
                                    <Clock size={11} />
                                    {formatRelativeTime(ref.timestamp, i18n.language)}
                                  </span>

                                  {Number(ref.reactionsCount || 0) > 0 && (
                                    <span className="reflection-rx-pill" title={t('comments.heart')}>
                                      {rxEntries.slice(0, 3).map(([k]) => RX_EMOJI[k] || '❤️').join('')}
                                      <span>{formatNumber(ref.reactionsCount, i18n.language)}</span>
                                    </span>
                                  )}
                                </div>

                                <div className="reflection-story-actions">
                                  <button
                                    type="button"
                                    className="reflection-btn-open"
                                    onClick={() => {
                                      onClose();
                                      onOpenComments?.({ id: ref.echoId, name: ref.echoRecipient });
                                    }}
                                  >
                                    <ExternalLink size={12} />
                                    <span>{t('myEcho.openConversation')}</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="reflection-btn-del"
                                    onClick={() => setDeleteCommentConfirm(ref)}
                                    title={t('comments.deleteReflection')}
                                    aria-label={t('comments.deleteReflection')}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW 4: THE STORY BEHIND THIS SOUL & MY EMOTIONAL JOURNEY */}
                {activeTab === 'journey' && (
                  <div className="profile-pane soul-story-pane">
                    {/* SECTION 4: THE STORY BEHIND THIS SOUL */}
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
                          <span className="trait-value">
                            {topCatMeta ? t(`categories.${journey.topCategory.id}`, { defaultValue: topCatMeta.label }) : t('myEcho.undiscovered')}
                          </span>
                          <span className="trait-sub">
                            {topCatMeta
                              ? t('myEcho.whispersReleased', { count: journey.topCategory.count })
                              : t('myEcho.revealVoice')}
                          </span>
                        </div>

                        <div className="soul-trait-box">
                          <span className="trait-label">{t('myEcho.totalEchoesReleased')}</span>
                          <span className="trait-value">{formatNumber(stats.echoes, i18n.language)}</span>
                          <span className="trait-sub">
                            {stats.connections > 0
                              ? t('myEcho.heartfeltConnections', { count: stats.connections })
                              : t('myEcho.everyWordMatters')}
                          </span>
                        </div>

                        <div className="soul-trait-box">
                          <span className="trait-label">{t('myEcho.hereSince')}</span>
                          <span className="trait-value">
                            {formatDateShort(profile?.memberSince || Date.now(), i18n.language)}
                          </span>
                          <span className="trait-sub">{t('myEcho.anonymousSoul')}</span>
                        </div>
                      </div>

                      <div className="soul-personal-quote-box">
                        <span className="quote-eyebrow">{t('myEcho.personalQuoteLabel')}</span>
                        {profile?.quote ? (
                          <p className="quote-featured">&ldquo;{profile.quote}&rdquo;</p>
                        ) : (
                          <button type="button" className="quote-add-prompt" onClick={() => setEditOpen(true)}>
                            {t('myEcho.addQuotePrompt')}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* SECTION 5: MY EMOTIONAL JOURNEY */}
                    <div className="emotional-journey-card">
                      <div className="soul-section-heading">
                        <Calendar size={16} className="text-amber-400" />
                        <h3>{t('myEcho.journeyHeading')}</h3>
                      </div>

                      {stats.echoes === 0 && stats.reflections === 0 ? (
                        <div className="journey-insufficient-empty">
                          <p>{t('myEcho.journeyEmpty')}</p>
                          <button
                            type="button"
                            className="profile-btn-accent"
                            onClick={() => {
                              onClose();
                              onOpenComposer?.();
                            }}
                          >
                            <Plus size={14} />
                            <span>{t('myEcho.beginJourney')}</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="journey-highlights-row">
                            <div className="journey-highlight-pill">
                              <strong>{formatNumber(journey?.echoesThisMonth || 0, i18n.language)}</strong>
                              <span>{t('myEcho.echoesThisMonth')}</span>
                            </div>
                            <div className="journey-highlight-pill">
                              <strong>{formatNumber(journey?.echoesThisWeek || 0, i18n.language)}</strong>
                              <span>{t('myEcho.echoesThisWeek')}</span>
                            </div>
                            <div className="journey-highlight-pill">
                              <strong>{formatNumber(journey?.reflectionsThisWeek || 0, i18n.language)}</strong>
                              <span>{t('myEcho.reflectionsThisWeek')}</span>
                            </div>
                          </div>

                          {/* 14-Day Mood Rhythm Map */}
                          {journey?.dailyActivity && (
                            <div className="journey-rhythm-block">
                              <div className="rhythm-header">
                                <span>{t('myEcho.quietPresence14')}</span>
                                <span className="rhythm-sub">{t('myEcho.echoesAndReflections')}</span>
                              </div>
                              <div className="rhythm-constellation">
                                {journey.dailyActivity.map((day) => {
                                  const intensity = day.total > 0 ? Math.max(0.32, day.total / maxDailyCount) : 0;
                                  return (
                                    <div key={day.date} className="rhythm-day-col" title={`${day.date}: ${day.echoes} / ${day.reflections}`}>
                                      <div className="rhythm-bar-track">
                                        <div
                                          className={`rhythm-bar-fill ${day.total > 0 ? 'has-activity' : ''}`}
                                          style={{
                                            height: day.total > 0 ? `${Math.round(intensity * 100)}%` : '10%',
                                            opacity: day.total > 0 ? 0.45 + intensity * 0.55 : 0.16
                                          }}
                                        />
                                      </div>
                                      <span className="rhythm-day-letter">{day.label}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Chronological Echoes Timeline */}
                          {journey?.timelineEchoes?.length > 0 && (
                            <div className="journey-timeline-block">
                              <h4 className="timeline-subhead">{t('myEcho.chaptersReleased')}</h4>
                              <div className="journey-timeline-list">
                                {journey.timelineEchoes.map((item) => {
                                  const tPalette = getEchoTheme(item.themeId);
                                  const cMeta = getCategoryMeta(item.category);
                                  return (
                                    <div
                                      key={item.id}
                                      className="journey-timeline-node"
                                      onClick={() => {
                                        const matchedPost = posts.find(p => p.id === item.id);
                                        if (matchedPost) {
                                          setDetailEcho({ echo: matchedPost, mode: 'owner' });
                                        } else {
                                          onClose();
                                          onSelectEcho?.(item.id);
                                        }
                                      }}
                                    >
                                      <span className="timeline-dot" style={{ backgroundColor: tPalette.color }} />
                                      <div className="timeline-node-content">
                                        <div className="timeline-node-top">
                                          <span className="timeline-cat" style={{ color: tPalette.color }}>{t(`categories.${item.category}`, { defaultValue: cMeta.label })}</span>
                                          <span className="timeline-date">{formatRelativeTime(item.timestamp, i18n.language)}</span>
                                        </div>
                                        <p className="timeline-snippet">&ldquo;{item.snippet}{item.snippet.length >= 110 ? '...' : ''}&rdquo;</p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Priority 6: Soul Badges & Achievements */}
                          <SoulAchievementsSection
                            achievements={achievements}
                            isOwner={true}
                            showAchievements={profile?.showAchievements !== false}
                            onToggleGlobalVisibility={async (nextVisible) => {
                              const res = await updateAchievementVisibilityInDb({ showAchievements: nextVisible });
                              if (res.success) {
                                setProfile((prev) => ({ ...prev, showAchievements: nextVisible }));
                                if (Array.isArray(res.achievements)) setAchievements(res.achievements);
                                onToast?.(nextVisible ? t('badges.toastVisible') : t('badges.toastHidden'));
                              }
                            }}
                            onToggleBadgeVisibility={async (badgeId, nextPublic) => {
                              const res = await updateAchievementVisibilityInDb({ badgeId, isPublic: nextPublic });
                              if (res.success && Array.isArray(res.achievements)) {
                                setAchievements(res.achievements);
                              }
                            }}
                          />
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* VIEW 4.5: MUTUAL SOUL CONNECTIONS */}
                {activeTab === 'connections' && (
                  <div className="profile-pane connections-pane">
                    <SoulConnectionsPanel
                      initialConnectionToken={initialConnectionToken}
                      onToast={onToast}
                      onConnectionsChanged={handleConnectionsChanged}
                      onOpenPublicProfile={handleOpenPartnerPublicProfile}
                      onDiscoverEchoes={onClose}
                    />
                  </div>
                )}

                {/* VIEW 5: ACTIVITY (REPLIES RECEIVED & SANCTUARY NOTIFICATIONS) */}
                {activeTab === 'activity' && (
                  <div className="profile-pane activity-pane">
                    <div className="activity-subnav">
                      <div className="activity-pills">
                        <button
                          type="button"
                          className={`activity-pill-btn ${activitySubTab === 'replies' ? 'active' : ''}`}
                          onClick={() => setActivitySubTab('replies')}
                        >
                          <CornerDownRight size={13} />
                          <span>{t('myEcho.repliesReceivedCount', { count: formatNumber(replies.length, i18n.language) })}</span>
                        </button>
                        <button
                          type="button"
                          className={`activity-pill-btn ${activitySubTab === 'notifications' ? 'active' : ''}`}
                          onClick={() => setActivitySubTab('notifications')}
                        >
                          <Bell size={13} />
                          <span>{t('myEcho.noticesCount', { count: formatNumber(notifications.length, i18n.language) })}</span>
                        </button>
                      </div>

                      {stats.unreadNotifications > 0 && (
                        <button type="button" className="mark-read-text-btn" onClick={handleMarkAllRead}>
                          {t('myEcho.markAllRead')}
                        </button>
                      )}
                    </div>

                    {activitySubTab === 'replies' ? (
                      replies.length === 0 ? (
                        <div className="sanctuary-empty-state compact">
                          <div className="sanctuary-empty-icon">
                            <CornerDownRight size={22} />
                          </div>
                          <h4>{t('myEcho.emptyRepliesTitle')}</h4>
                          <p>{t('myEcho.emptyRepliesDesc')}</p>
                        </div>
                      ) : (
                        <div className="activity-cards-list">
                          {replies.map((rep) => (
                            <div key={rep.id} className={`activity-item-card ${!rep.isRead ? 'unread' : ''}`}>
                              <div className="activity-item-top">
                                <span className="activity-actor">
                                  {!rep.isRead && <span className="unread-dot-inline" />}
                                  {t('myEcho.strangerReplied')}
                                </span>
                                <span className="activity-time">{formatRelativeTime(rep.replyTime, i18n.language)}</span>
                              </div>
                              <p className="activity-quote">&ldquo;{rep.replyText}&rdquo;</p>
                              <div className="activity-context-line">
                                {t('myEcho.onWhisper')} <em>&ldquo;{rep.echoSnippet}...&rdquo;</em>
                              </div>
                              <div className="activity-card-actions">
                                <button
                                  type="button"
                                  className="reflection-btn-open"
                                  onClick={() => {
                                    onClose();
                                    onOpenComments?.({ id: rep.echoId, name: rep.echoRecipient });
                                  }}
                                >
                                  <MessageCircle size={12} />
                                  <span>{t('myEcho.openConversation')}</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : notifications.length === 0 ? (
                      <div className="sanctuary-empty-state compact">
                        <div className="sanctuary-empty-icon">
                          <Bell size={22} />
                        </div>
                        <h4>{t('myEcho.emptyNoticesTitle')}</h4>
                        <p>{t('myEcho.emptyNoticesDesc')}</p>
                      </div>
                    ) : (
                      <div className="activity-cards-list">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`activity-notif-row ${!n.isRead ? 'unread' : ''}`}
                            onClick={() => {
                              if (
                                n.type === 'soul_connection_request' ||
                                n.type === 'soul_connection_accepted' ||
                                n.type === 'soul_message'
                              ) {
                                setActiveTab('connections');
                                return;
                              }
                              if (n.echoId) {
                                onClose();
                                onSelectEcho?.(n.echoId);
                              }
                            }}
                          >
                            <div className="notif-icon-badge">
                              {n.type === 'comment_reaction' ? (
                                <Heart size={14} className="text-rose-400" />
                              ) : n.type === 'comment_reply' ? (
                                <CornerDownRight size={14} className="text-amber-400" />
                              ) : n.type === 'echo_reply' ? (
                                <MessageCircle size={14} className="text-sky-400" />
                              ) : n.type === 'moment_reaction' ? (
                                <Sparkles size={14} className="text-amber-400" />
                              ) : n.type === 'soul_connection_request' ||
                                n.type === 'soul_connection_accepted' ||
                                n.type === 'soul_message' ? (
                                <HeartHandshake size={14} className="text-rose-400" />
                              ) : (
                                <ShieldCheck size={14} className="text-emerald-400" />
                              )}
                            </div>
                            <div className="notif-body">
                              <p>
                                {n.type === 'echo_reply'
                                  ? t('myEcho.strangerReflectedSnippet', { snippet: n.snippet })
                                  : n.type === 'comment_reply'
                                  ? t('myEcho.strangerRepliedSnippet', { snippet: n.snippet })
                                  : n.snippet}
                              </p>
                              <span>{formatRelativeTime(n.createdAt, i18n.language)}</span>
                            </div>
                            {!n.isRead && <span className="unread-dot-inline" />}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* SUB-MODALS */}
        <ProfileEditModal
          isOpen={editOpen}
          profile={profile}
          onClose={() => setEditOpen(false)}
          onProfileSaved={(updated) => setProfile(updated)}
          onToast={onToast}
        />

        <ProfileSettingsModal
          isOpen={settingsOpen}
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onProfileSaved={(updated) => setProfile(updated)}
          onIdentityChanged={() => {
            loadProfileBundle();
            loadTabData(activeTab);
          }}
          onToast={onToast}
        />

        <ProfileShareModal
          isOpen={shareProfileOpen}
          profile={profile}
          stats={stats}
          onClose={() => setShareProfileOpen(false)}
          onPreviewPublic={(uname) => {
            onClose();
            onPreviewPublicProfile?.(uname);
          }}
          onToast={onToast}
        />

        <EchoMomentCreatorModal
          isOpen={momentCreatorOpen}
          onClose={() => setMomentCreatorOpen(false)}
          onCreated={(m) => setMoments((prev) => [m, ...prev])}
          onToast={onToast}
        />

        <EchoMomentViewerModal
          isOpen={momentViewerState.open}
          moments={moments}
          initialIndex={momentViewerState.index}
          profile={profile}
          isOwner={true}
          onClose={() => setMomentViewerState({ open: false, index: 0 })}
          onDeleted={(delId) => setMoments((prev) => prev.filter((m) => m.id !== delId))}
          onToast={onToast}
        />

        <EchoDetailModal
          isOpen={Boolean(detailEcho)}
          echo={detailEcho?.echo}
          mode={detailEcho?.mode || 'owner'}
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
          onDeletePost={handleDeleteEcho}
          onRemoveBookmark={handleRemoveBookmark}
          onSafetyUpdated={() => {
            loadProfileBundle();
            loadTabData(activeTab);
          }}
          onToast={onToast}
        />

        {/* Delete Reflection Confirmation Overlay */}
        {deleteCommentConfirm && (
          <div className="myecho-submodal-backdrop" onClick={() => !isDeletingComment && setDeleteCommentConfirm(null)}>
            <div className="moment-delete-card" onClick={(e) => e.stopPropagation()}>
              <h4>{t('comments.deleteModalTitle')}</h4>
              <p>{t('comments.deleteModalDesc')}</p>
              <div className="moment-delete-actions">
                <button
                  type="button"
                  className="submodal-btn-secondary compact"
                  onClick={() => setDeleteCommentConfirm(null)}
                  disabled={isDeletingComment}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  className="submodal-btn-danger compact"
                  onClick={handleConfirmDeleteComment}
                  disabled={isDeletingComment}
                >
                  {isDeletingComment ? t('common.deleting') : t('common.delete')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
