import React, { useState, useEffect, useCallback } from 'react';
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

function formatTimeAgo(timestamp) {
  if (!timestamp) return 'Just now';
  const seconds = Math.floor((Date.now() - Number(timestamp)) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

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
      onToast?.('Your Echo has been permanently erased.');
      onEchoDeleted?.(echoId);
      loadProfileBundle();
    } else {
      onToast?.(res.error || 'Could not erase Echo.');
    }
  };

  const handleRemoveBookmark = async (echoId) => {
    const res = await removeMyEchoBookmark(echoId);
    if (res.success) {
      setBookmarks((prev) => prev.filter((b) => b.id !== echoId));
      setStats((prev) => ({ ...prev, bookmarks: Math.max(0, prev.bookmarks - 1) }));
      onToast?.('Removed from Saved Echoes.');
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
        onToast?.('Your reflection has been removed.');
        loadProfileBundle();
      } else {
        onToast?.(res.error || 'Failed to delete reflection.');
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
    onToast?.('All sanctuary notices marked as read.');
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
      aria-label="My Echo Profile"
    >
      <div
        className="myecho-profile-shell"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. COMPACT SOCIAL TOP BAR */}
        <header className="myecho-topbar">
          <div className="myecho-topbar-left">
            <span className="myecho-topbar-handle">
              @{profile?.username || 'loading'}
            </span>
            {profile && (
              <span
                className={`myecho-privacy-pill ${profile.isPublic ? 'public' : 'private'}`}
                title={profile.isPublic ? 'Public Soul Profile' : 'Private Sanctuary Profile'}
              >
                {profile.isPublic ? <Globe size={11} /> : <Lock size={11} />}
                <span>{profile.isPublic ? 'Public' : 'Private'}</span>
              </span>
            )}
          </div>

          <div className="myecho-topbar-actions">
            <button
              type="button"
              className={`myecho-topbar-icon-btn ${activeTab === 'activity' ? 'active' : ''}`}
              onClick={() => setActiveTab('activity')}
              title="Replies & Sanctuary Activity"
              aria-label="Activity"
            >
              <Bell size={18} />
              {stats.unreadNotifications > 0 && (
                <span className="topbar-unread-badge">
                  {stats.unreadNotifications > 9 ? '9+' : stats.unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              className="myecho-topbar-icon-btn"
              onClick={() => setSettingsOpen(true)}
              title="Profile Settings, Privacy & Identity Recovery"
              aria-label="Profile Settings"
            >
              <Settings size={18} />
            </button>

            <button
              type="button"
              className="myecho-topbar-icon-btn close-x"
              onClick={onClose}
              aria-label="Close My Echo"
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
                  title={moments.length > 0 ? 'View active Echo Moment' : 'Customize Soul Avatar'}
                />
                <button
                  type="button"
                  className="avatar-quick-add-moment"
                  onClick={() => setMomentCreatorOpen(true)}
                  title="Add 24h Echo Moment"
                  aria-label="Add Echo Moment"
                >
                  <Plus size={13} />
                </button>
              </div>

              {/* Right Column: Name, Handle, Mood & Horizontal Clickable Stats */}
              <div className="myecho-identity-col">
                <div className="myecho-name-mood-row">
                  <h2 className="myecho-display-name">
                    {loadingProfile && !profile ? 'Awakening Soul...' : (profile?.displayName || 'Midnight Soul')}
                  </h2>
                  <button
                    type="button"
                    className="myecho-mood-pill"
                    onClick={() => setEditOpen(true)}
                    title="Change current mood"
                  >
                    <span>{moodMeta.emoji}</span>
                    <span>{moodMeta.id}</span>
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
                    <strong>{stats.echoes}</strong>
                    <span>Echoes</span>
                  </button>
                  <div className="myecho-stat-divider" />
                  <button
                    type="button"
                    className={`myecho-stat-btn ${activeTab === 'reflections' ? 'active' : ''}`}
                    onClick={() => setActiveTab('reflections')}
                  >
                    <strong>{stats.reflections}</strong>
                    <span>Reflections</span>
                  </button>
                  <div className="myecho-stat-divider" />
                  <button
                    type="button"
                    className={`myecho-stat-btn ${activeTab === 'connections' ? 'active' : ''}`}
                    onClick={() => setActiveTab('connections')}
                    title="Mutual Soul Connections"
                  >
                    <strong>{stats.connections}</strong>
                    <span>Connections</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bio & Personal Quote */}
            <div className="myecho-bio-block">
              {profile?.bio ? (
                <p className="myecho-bio-text">{profile.bio}</p>
              ) : (
                <p className="myecho-bio-placeholder" onClick={() => setEditOpen(true)}>
                  Tap &ldquo;Edit Profile&rdquo; to whisper a short bio for your anonymous space...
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
                <span>Edit Profile</span>
              </button>

              <button
                type="button"
                className="profile-btn-secondary"
                onClick={() => setShareProfileOpen(true)}
              >
                <Share2 size={14} />
                <span>Share Profile</span>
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
                <span>Release Echo</span>
              </button>
            </div>
          </section>

          {/* SECTION 2: ECHO MOMENTS (24h TEMPORARY EMOTIONAL BUBBLES) */}
          <section className="echo-moments-strip" aria-label="Echo Moments">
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
                <span className="moment-bubble-label">New Moment</span>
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
                    <span className="moment-bubble-label">{m.momentType}</span>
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
                  <span>Share a fleeting 24h Echo Moment — Today&apos;s Mood, A Memory, or A Whisper</span>
                </button>
              )}
            </div>
          </section>

          {/* SECTION 3: MINIMAL INSTAGRAM-STYLE CONTENT NAVIGATION BAR */}
          <nav className="profile-content-nav" aria-label="Profile Sections">
            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'echoes' ? 'active' : ''}`}
              onClick={() => setActiveTab('echoes')}
              title="My Echoes"
            >
              <Grid size={16} />
              <span>My Echoes</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'saved' ? 'active' : ''}`}
              onClick={() => setActiveTab('saved')}
              title="Saved Echoes"
            >
              <Bookmark size={16} />
              <span>Saved</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'reflections' ? 'active' : ''}`}
              onClick={() => setActiveTab('reflections')}
              title="My Reflections"
            >
              <MessageSquare size={16} />
              <span>Reflections</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'journey' ? 'active' : ''}`}
              onClick={() => setActiveTab('journey')}
              title="Story, Soul Badges & Emotional Journey"
            >
              <Compass size={16} />
              <span>Soul Story</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'connections' ? 'active' : ''}`}
              onClick={() => setActiveTab('connections')}
              title="My Soul Connections"
            >
              <HeartHandshake size={16} />
              <span>Connections</span>
            </button>

            <button
              type="button"
              className={`profile-nav-tab ${activeTab === 'activity' ? 'active' : ''}`}
              onClick={() => setActiveTab('activity')}
              title="Replies & Notices"
            >
              <Bell size={16} />
              <span>
                Activity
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
                        <h4>This corner is waiting for your first Echo</h4>
                        <p>
                          Whisper an unspoken letter, quiet regret, or midnight thought. Everything stays anonymous.
                        </p>
                        <button
                          type="button"
                          className="profile-btn-accent"
                          onClick={() => {
                            onClose();
                            onOpenComposer?.();
                          }}
                        >
                          <Plus size={15} />
                          <span>Release Your First Echo</span>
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
                                <span className="ig-tile-cat">{cat.label}</span>
                                <span className="ig-tile-date">{formatTimeAgo(post.timestamp)}</span>
                              </div>

                              <div className="ig-tile-middle">
                                <div className="ig-tile-recipient">{post.name || 'To: The Universe'}</div>
                                <p className="ig-tile-snippet">{post.message}</p>
                              </div>

                              <div className="ig-tile-bottom">
                                <div className="ig-tile-counts">
                                  <span><Heart size={12} /> {post.likes || 0}</span>
                                  <span><MessageCircle size={12} /> {post.comments?.length || 0}</span>
                                </div>
                                {post.status === 'under_review' && (
                                  <span className="ig-tile-review-dot" title="Under guardian review" />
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
                        <h4>No saved Echoes yet</h4>
                        <p>
                          Bookmark whispers across the sanctuary that speak to your heart, and revisit them privately here anytime.
                        </p>
                        <button type="button" className="profile-btn-secondary" onClick={onClose}>
                          <span>Explore Sanctuary</span>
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
                                <span className="ig-tile-cat">{cat.label}</span>
                                <button
                                  type="button"
                                  className="ig-tile-unsave-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveBookmark(bm.id);
                                  }}
                                  title="Remove from Saved"
                                  aria-label="Remove bookmark"
                                >
                                  <Bookmark size={13} fill="currentColor" />
                                </button>
                              </div>

                              <div className="ig-tile-middle">
                                <div className="ig-tile-recipient">{bm.name || 'Anonymous'}</div>
                                <p className="ig-tile-snippet">{bm.message}</p>
                              </div>

                              <div className="ig-tile-bottom">
                                <div className="ig-tile-counts">
                                  <span><Heart size={12} /> {bm.likes || 0}</span>
                                  <span><MessageCircle size={12} /> {bm.commentsCount || 0}</span>
                                </div>
                                <span className="ig-tile-saved-ago">Saved {formatTimeAgo(bm.savedAt)}</span>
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
                        <h4>You haven&apos;t left a reflection yet</h4>
                        <p>
                          Your comforting words and replies to fellow strangers will be gathered quietly here.
                        </p>
                        <button type="button" className="profile-btn-secondary" onClick={onClose}>
                          <span>Read Community Echoes</span>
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
                                  On whisper to <strong>{ref.echoRecipient}</strong> &middot; &ldquo;{ref.echoSnippet}&rdquo;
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
                                    {formatTimeAgo(ref.timestamp)}
                                  </span>

                                  {Number(ref.reactionsCount || 0) > 0 && (
                                    <span className="reflection-rx-pill" title="Reactions received from strangers">
                                      {rxEntries.slice(0, 3).map(([k]) => RX_EMOJI[k] || '❤️').join('')}
                                      <span>{ref.reactionsCount}</span>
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
                                    <span>Open Conversation</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="reflection-btn-del"
                                    onClick={() => setDeleteCommentConfirm(ref)}
                                    title="Delete reflection"
                                    aria-label="Delete reflection"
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
                        <h3>The Story Behind This Soul</h3>
                      </div>

                      <div className="soul-story-traits-grid">
                        <div className="soul-trait-box">
                          <span className="trait-label">Current Mood</span>
                          <span className="trait-value">{moodMeta.emoji} {moodMeta.id}</span>
                          <span className="trait-sub">{moodMeta.desc}</span>
                        </div>

                        <div className="soul-trait-box">
                          <span className="trait-label">Resonant Sanctuary Wall</span>
                          <span className="trait-value">
                            {topCatMeta ? topCatMeta.label : 'Undiscovered'}
                          </span>
                          <span className="trait-sub">
                            {topCatMeta
                              ? `${journey.topCategory.count} whisper${journey.topCategory.count > 1 ? 's' : ''} released here`
                              : 'Release an Echo to reveal your voice'}
                          </span>
                        </div>

                        <div className="soul-trait-box">
                          <span className="trait-label">Total Echoes Released</span>
                          <span className="trait-value">{stats.echoes}</span>
                          <span className="trait-sub">
                            {stats.connections > 0
                              ? `${stats.connections} heartfelt connections felt`
                              : 'Every word matters'}
                          </span>
                        </div>

                        <div className="soul-trait-box">
                          <span className="trait-label">Quietly Here Since</span>
                          <span className="trait-value">
                            {new Date(profile?.memberSince || Date.now()).toLocaleDateString('en-US', {
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                          <span className="trait-sub">Anonymous Sanctuary Soul</span>
                        </div>
                      </div>

                      <div className="soul-personal-quote-box">
                        <span className="quote-eyebrow">Personal Anonymous Quote</span>
                        {profile?.quote ? (
                          <p className="quote-featured">&ldquo;{profile.quote}&rdquo;</p>
                        ) : (
                          <button type="button" className="quote-add-prompt" onClick={() => setEditOpen(true)}>
                            + Add a line that defines your quiet corner
                          </button>
                        )}
                      </div>
                    </div>

                    {/* SECTION 5: MY EMOTIONAL JOURNEY */}
                    <div className="emotional-journey-card">
                      <div className="soul-section-heading">
                        <Calendar size={16} className="text-amber-400" />
                        <h3>My Emotional Journey</h3>
                      </div>

                      {stats.echoes === 0 && stats.reflections === 0 ? (
                        <div className="journey-insufficient-empty">
                          <p>
                            Your emotional timeline begins with your first unspoken word or comforting reflection to a stranger.
                          </p>
                          <button
                            type="button"
                            className="profile-btn-accent"
                            onClick={() => {
                              onClose();
                              onOpenComposer?.();
                            }}
                          >
                            <Plus size={14} />
                            <span>Begin Your Journey</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="journey-highlights-row">
                            <div className="journey-highlight-pill">
                              <strong>{journey?.echoesThisMonth || 0}</strong>
                              <span>Echoes this month</span>
                            </div>
                            <div className="journey-highlight-pill">
                              <strong>{journey?.echoesThisWeek || 0}</strong>
                              <span>Echoes this week</span>
                            </div>
                            <div className="journey-highlight-pill">
                              <strong>{journey?.reflectionsThisWeek || 0}</strong>
                              <span>Reflections this week</span>
                            </div>
                          </div>

                          {/* 14-Day Mood Rhythm Map */}
                          {journey?.dailyActivity && (
                            <div className="journey-rhythm-block">
                              <div className="rhythm-header">
                                <span>14-Day Quiet Presence</span>
                                <span className="rhythm-sub">Echoes &amp; Reflections</span>
                              </div>
                              <div className="rhythm-constellation">
                                {journey.dailyActivity.map((day) => {
                                  const intensity = day.total > 0 ? Math.max(0.32, day.total / maxDailyCount) : 0;
                                  return (
                                    <div key={day.date} className="rhythm-day-col" title={`${day.date}: ${day.echoes} Echoes, ${day.reflections} Reflections`}>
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
                              <h4 className="timeline-subhead">Chapters Released</h4>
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
                                          <span className="timeline-cat" style={{ color: tPalette.color }}>{cMeta.label}</span>
                                          <span className="timeline-date">{formatTimeAgo(item.timestamp)}</span>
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
                                onToast?.(nextVisible ? 'Soul Badges visible on public profile.' : 'Soul Badges hidden from public view.');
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
                          <span>Replies Received ({replies.length})</span>
                        </button>
                        <button
                          type="button"
                          className={`activity-pill-btn ${activitySubTab === 'notifications' ? 'active' : ''}`}
                          onClick={() => setActivitySubTab('notifications')}
                        >
                          <Bell size={13} />
                          <span>Notices ({notifications.length})</span>
                        </button>
                      </div>

                      {stats.unreadNotifications > 0 && (
                        <button type="button" className="mark-read-text-btn" onClick={handleMarkAllRead}>
                          Mark all read
                        </button>
                      )}
                    </div>

                    {activitySubTab === 'replies' ? (
                      replies.length === 0 ? (
                        <div className="sanctuary-empty-state compact">
                          <div className="sanctuary-empty-icon">
                            <CornerDownRight size={22} />
                          </div>
                          <h4>Quiet replies</h4>
                          <p>When a fellow stranger replies to your Echoes or comments, their words appear here.</p>
                        </div>
                      ) : (
                        <div className="activity-cards-list">
                          {replies.map((rep) => (
                            <div key={rep.id} className={`activity-item-card ${!rep.isRead ? 'unread' : ''}`}>
                              <div className="activity-item-top">
                                <span className="activity-actor">
                                  {!rep.isRead && <span className="unread-dot-inline" />}
                                  Stranger replied
                                </span>
                                <span className="activity-time">{formatTimeAgo(rep.replyTime)}</span>
                              </div>
                              <p className="activity-quote">&ldquo;{rep.replyText}&rdquo;</p>
                              <div className="activity-context-line">
                                On whisper: <em>&ldquo;{rep.echoSnippet}...&rdquo;</em>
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
                                  <span>Open Conversation</span>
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
                        <h4>No sanctuary notices yet</h4>
                        <p>Replies, emotional reactions, and safety notices will appear here.</p>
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
                                  ? `Stranger reflected: "${n.snippet}"`
                                  : n.type === 'comment_reply'
                                  ? `Stranger replied: "${n.snippet}"`
                                  : n.snippet}
                              </p>
                              <span>{formatTimeAgo(n.createdAt)}</span>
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
              <h4>Delete this reflection?</h4>
              <p>This action cannot be undone. Your reflection will dissolve from the conversation.</p>
              <div className="moment-delete-actions">
                <button
                  type="button"
                  className="submodal-btn-secondary compact"
                  onClick={() => setDeleteCommentConfirm(null)}
                  disabled={isDeletingComment}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="submodal-btn-danger compact"
                  onClick={handleConfirmDeleteComment}
                  disabled={isDeletingComment}
                >
                  {isDeletingComment ? 'Removing...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
