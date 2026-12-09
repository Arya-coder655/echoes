import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import Navbar from './components/Navbar';
import AmbientBackground from './components/AmbientBackground';
import Hero from './components/Hero';
import SearchFilterBar from './components/SearchFilterBar';
import EchoCard from './components/EchoCard';
import Toast from './components/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import SplashScreen from './components/SplashScreen';
import CircleLoader from './components/CircleLoader';
import PullToRefresh from './components/PullToRefresh';
import { INITIAL_ECHOES } from './data/initialEchoes';
import { soundscape } from './utils/audio';
import { formatNumber } from './utils/formatters';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  fetchEchoesFromDb,
  createEchoInDb,
  toggleLikeInDb,
  recordShareInDb,
  addCommentInDb,
  sendSoulHeartbeat,
  fetchActiveSouls,
  sendSoulLeave,
  syncAnonymousIdentityWithServer,
  fetchMyEchoNotifications,
  fetchMyEchoProfile,
  addMyEchoBookmark,
  removeMyEchoBookmark
} from './utils/api';
import { Sparkles, Heart, PlusCircle, ArrowUp, Flame, CloudRain, Tv, Info, ChevronDown, User } from 'lucide-react';

// Code-split / Lazy-loaded Modals & Secondary Experiences (Loaded on-demand)
const EchoComposer = lazy(() => import('./components/EchoComposer'));
const CommentsDrawer = lazy(() => import('./components/CommentsDrawer'));
const ShareModal = lazy(() => import('./components/ShareModal'));
const AboutModal = lazy(() => import('./components/AboutModal'));
const BeerEasterEggModal = lazy(() => import('./components/BeerEasterEggModal'));
const SoundscapeMixerModal = lazy(() => import('./components/SoundscapeMixerModal'));
const ZenCinemaModal = lazy(() => import('./components/ZenCinemaModal'));
const CatharsisRitualModal = lazy(() => import('./components/CatharsisRitualModal'));
const ReportModal = lazy(() => import('./components/ReportModal'));
const AdminDashboardModal = lazy(() => import('./components/AdminDashboardModal'));
const InstallAppModal = lazy(() => import('./components/InstallAppModal'));
const MyEchoModal = lazy(() => import('./components/MyEchoModal'));
const PublicProfileModal = lazy(() => import('./components/PublicProfileModal'));

// Sanctuary Elegant Pure Black Circle Loader Fallback
function SanctuaryModalFallback() {
  const { t } = useTranslation();
  return (
    <CircleLoader 
      message={t('system.openingPortal')} 
      subtext={t('system.openingSubtext')} 
      isFullScreen={true} 
    />
  );
}

const STORAGE_KEY_POSTS = 'echoes_of_heart_posts_v2';
const STORAGE_KEY_BOOKMARKS = 'echoes_of_heart_bookmarks_v2';
const STORAGE_KEY_REPORTED = 'echoes_of_heart_reported_ids_v2';

export default function App() {
  const { t, i18n } = useTranslation();
  const [reportedIds, setReportedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_REPORTED);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Failed reading reported echoes', e);
    }
    return [];
  });

  // Initialize state with local storage fallback
  const [echoes, setEchoes] = useState(() => {
    try {
      let currentReported = [];
      try {
        const raw = localStorage.getItem(STORAGE_KEY_REPORTED);
        if (raw) currentReported = JSON.parse(raw);
      } catch {}
      const saved = localStorage.getItem(STORAGE_KEY_POSTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((e) => !currentReported.includes(e.id));
        }
      }
    } catch (e) {
      console.error('Failed reading local storage', e);
    }
    return INITIAL_ECHOES;
  });

  const [bookmarks, setBookmarks] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BOOKMARKS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Failed reading bookmarks', e);
    }
    return [];
  });

  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  // Modals & Drawers state
  const [composerOpen, setComposerOpen] = useState(false);
  const [commentsEcho, setCommentsEcho] = useState(null);
  const [shareEcho, setShareEcho] = useState(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [beerModalOpen, setBeerModalOpen] = useState(false);
  const [beerSadState, setBeerSadState] = useState(false);
  const [beerSadToast, setBeerSadToast] = useState(false);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [zenCinemaOpen, setZenCinemaOpen] = useState(false);
  const [ritualOpen, setRitualOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [reportEchoTarget, setReportEchoTarget] = useState(null);
  const [myEchoOpen, setMyEchoOpen] = useState(false);
  const [myEchoInitialTab, setMyEchoInitialTab] = useState(null);
  const [myEchoInitialConnToken, setMyEchoInitialConnToken] = useState(null);
  const [publicProfileUsername, setPublicProfileUsername] = useState(() => {
    if (typeof window === 'undefined') return null;
    const pMatch = window.location.pathname.match(/\/profile\/@?([a-zA-Z0-9_.-]+)/);
    if (pMatch && pMatch[1]) return pMatch[1];
    const hMatch = window.location.hash.match(/^#\/?profile\/@?([a-zA-Z0-9_.-]+)/);
    if (hMatch && hMatch[1]) return hMatch[1];
    return null;
  });
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(0);
  const [isDbConnected, setIsDbConnected] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [activeSouls, setActiveSouls] = useState(null);
  const [presenceStatus, setPresenceStatus] = useState('loading'); // 'loading' | 'live' | 'offline'
  const [footerDropdowns, setFooterDropdowns] = useState({
    experiences: false,
    walls: false,
    about: false
  });
  const [masonryCols, setMasonryCols] = useState(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth >= 1200) return 3;
    if (window.innerWidth >= 340) return 2;
    return 1;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const desktopMq = window.matchMedia('(min-width: 1200px)');
    const mobileTwoColMq = window.matchMedia('(min-width: 340px)');

    const syncCols = () => {
      const next = desktopMq.matches ? 3 : mobileTwoColMq.matches ? 2 : 1;
      setMasonryCols((prev) => (prev === next ? prev : next));
    };

    syncCols();
    desktopMq.addEventListener('change', syncCols);
    mobileTwoColMq.addEventListener('change', syncCols);
    return () => {
      desktopMq.removeEventListener('change', syncCols);
      mobileTwoColMq.removeEventListener('change', syncCols);
    };
  }, []);

  // PWA Installation Hook
  const {
    isInstallable,
    isInstalled,
    isIOS,
    hasNativePrompt,
    isInstallModalOpen,
    openInstallModal,
    closeInstallModal,
    triggerInstall
  } = usePwaInstall();

  const toggleFooterDropdown = (key) => {
    setFooterDropdowns((prev) => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const [isAppReady, setIsAppReady] = useState(false);

  // Fetch real echoes from MySQL database on mount & sync in real-time
  const loadDatabaseEchoes = useCallback(async () => {
    try {
      const result = await fetchEchoesFromDb();
      if (result.data && Array.isArray(result.data)) {
        let currentReported = [];
        try {
          const raw = localStorage.getItem(STORAGE_KEY_REPORTED);
          if (raw) currentReported = JSON.parse(raw);
        } catch {}
        const cleanData = result.data.filter((e) => !currentReported.includes(e.id));
        setEchoes(cleanData);
        setIsDbConnected(true);
      } else {
        setIsDbConnected(false);
      }
    } catch {
      setIsDbConnected(false);
    } finally {
      setIsAppReady(true);
    }
  }, []);

  const handlePullRefresh = useCallback(async () => {
    await Promise.all([
      loadDatabaseEchoes(),
      sendSoulHeartbeat().then((res) => {
        if (res && res.isOnline && typeof res.activeSouls === 'number') {
          setActiveSouls(res.activeSouls);
          setPresenceStatus('live');
        } else if (res && !res.isOnline) {
          setPresenceStatus('offline');
        }
      })
    ]);
  }, [loadDatabaseEchoes]);

  useEffect(() => {
    loadDatabaseEchoes();

    // Auto-sync new posts from MySQL every 15 seconds
    const interval = setInterval(loadDatabaseEchoes, 15000);

    // Refresh instantly when user switches back to the tab or updates safety / connection states
    const handleFocus = () => loadDatabaseEchoes();
    window.addEventListener('focus', handleFocus);
    window.addEventListener('echoes:safety-updated', handleFocus);
    window.addEventListener('echoes:connections-updated', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('echoes:safety-updated', handleFocus);
      window.removeEventListener('echoes:connections-updated', handleFocus);
    };
  }, [loadDatabaseEchoes]);

  // Synchronize anonymous identity, warm profile avatar, & notification counter
  useEffect(() => {
    let isMounted = true;
    syncAnonymousIdentityWithServer()
      .then(() => fetchMyEchoProfile())
      .catch(() => {});

    async function checkNotifications() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const res = await fetchMyEchoNotifications();
        if (isMounted && res && typeof res.unreadCount === 'number') {
          setUnreadNotifsCount(res.unreadCount);
        }
      } catch {}
    }

    checkNotifications();
    const notifTimer = setInterval(checkNotifications, 40000);
    return () => {
      isMounted = false;
      clearInterval(notifTimer);
    };
  }, []);

  // Synchronize Active Souls presence heartbeat & real-time counter
  useEffect(() => {
    let isMounted = true;
    let heartbeatTimer = null;
    let pollTimer = null;

    async function doHeartbeat() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const res = await sendSoulHeartbeat();
      if (!isMounted) return;
      if (res && res.isOnline && typeof res.activeSouls === 'number') {
        setActiveSouls(res.activeSouls);
        setPresenceStatus('live');
      } else if (res && !res.isOnline) {
        setPresenceStatus('offline');
      }
    }

    async function doPoll() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const res = await fetchActiveSouls();
      if (!isMounted) return;
      if (res && res.isOnline && typeof res.activeSouls === 'number') {
        setActiveSouls(res.activeSouls);
        setPresenceStatus('live');
      } else if (res && !res.isOnline) {
        setPresenceStatus('offline');
      }
    }

    // Initial heartbeat on mount
    doHeartbeat();

    function startTimers() {
      stopTimers();
      // Send heartbeat every 25 seconds while active
      heartbeatTimer = setInterval(doHeartbeat, 25000);
      // Read count every 10 seconds to reflect worldwide visitor changes smoothly
      pollTimer = setInterval(doPoll, 10000);
    }

    function stopTimers() {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (pollTimer) clearInterval(pollTimer);
      heartbeatTimer = null;
      pollTimer = null;
    }

    startTimers();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        doHeartbeat();
        startTimers();
      } else {
        stopTimers();
      }
    };

    const handlePageShow = () => {
      doHeartbeat();
      startTimers();
    };

    const handlePageHide = () => {
      stopTimers();
      sendSoulLeave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('focus', doHeartbeat);

    return () => {
      isMounted = false;
      stopTimers();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('focus', doHeartbeat);
      sendSoulLeave();
    };
  }, []);

  // Listen for #admin, #guardian, or /profile/@username deep links
  useEffect(() => {
    const handleRouteSync = () => {
      if (window.location.hash === '#admin' || window.location.hash === '#guardian') {
        setAdminOpen(true);
        return;
      }
      const pMatch = window.location.pathname.match(/\/profile\/@?([a-zA-Z0-9_.-]+)/);
      if (pMatch && pMatch[1]) {
        setPublicProfileUsername(pMatch[1]);
        return;
      }
      const hMatch = window.location.hash.match(/^#\/?profile\/@?([a-zA-Z0-9_.-]+)/);
      if (hMatch && hMatch[1]) {
        setPublicProfileUsername(hMatch[1]);
      }
    };
    handleRouteSync();
    window.addEventListener('hashchange', handleRouteSync);
    window.addEventListener('popstate', handleRouteSync);
    return () => {
      window.removeEventListener('hashchange', handleRouteSync);
      window.removeEventListener('popstate', handleRouteSync);
    };
  }, []);

  // Proactive background keep-alive ping on page load
  useEffect(() => {
    const pingEndpoint = window.location.hostname.includes('github.io')
      ? 'https://echoes-9wsj.onrender.com/api/ping'
      : '/api/ping';

    fetch(pingEndpoint).catch(() => {});
  }, []);

  // Real rain & soundscape state
  const [isAudioPlaying, setIsAudioPlaying] = useState(soundscape.isPlaying);
  const [sessionDuration, setSessionDuration] = useState('0 min');

  // Subscribe to audio engine
  useEffect(() => {
    const unsub = soundscape.subscribe((eng) => {
      setIsAudioPlaying(eng.isPlaying);
      setSessionDuration(eng.getSessionDurationFormatted());
    });

    const timer = setInterval(() => {
      setSessionDuration(soundscape.getSessionDurationFormatted());
    }, 15000);

    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  // Sync to local storage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_POSTS, JSON.stringify(echoes));
    } catch (e) {
      console.error('Failed saving to local storage', e);
    }
  }, [echoes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_BOOKMARKS, JSON.stringify(bookmarks));
    } catch (e) {
      console.error('Failed saving bookmarks', e);
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_REPORTED, JSON.stringify(reportedIds));
    } catch (e) {
      console.error('Failed saving reported echoes', e);
    }
  }, [reportedIds]);

  // Deep link handling (e.g. #ECHO-10829 or #echo-ECHO-10829?comment=comm-123)
  useEffect(() => {
    if (window.location.hash) {
      const rawHash = window.location.hash.replace(/^#/, '');
      const [echoPart, queryPart] = rawHash.split('?');
      const cleanEchoId = echoPart.replace(/^echo-/, '');
      const matched = echoes.find((e) => e.id.toLowerCase() === cleanEchoId.toLowerCase());
      if (matched) {
        setTimeout(() => {
          const el = document.getElementById(matched.id);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('highlight-target');
            setTimeout(() => el.classList.remove('highlight-target'), 3000);
          }
          if (queryPart && queryPart.includes('comment=')) {
            setCommentsEcho(matched);
          }
        }, 500);
      }
    }
  }, [echoes]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
  }, []);

  const handleLike = useCallback(async (id) => {
    let wasLiked = false;

    setEchoes((prev) => {
      const target = prev.find((e) => e.id === id);
      wasLiked = target ? target.liked : false;
      return prev.map((echo) => {
        if (echo.id === id) {
          const liked = !echo.liked;
          const likes = liked ? (echo.likes || 0) + 1 : Math.max(0, (echo.likes || 0) - 1);
          return { ...echo, liked, likes };
        }
        return echo;
      });
    });

    // Sync to persistent database
    const res = await toggleLikeInDb(id, wasLiked);
    if (res && typeof res.likes === 'number') {
      setEchoes((prev) =>
        prev.map((e) => (e.id === id ? { ...e, likes: res.likes } : e))
      );
    }
  }, []);

  const handleShareSuccess = useCallback(async (id) => {
    setEchoes((prev) =>
      prev.map((echo) => {
        if (echo.id === id) {
          return { ...echo, shares: (echo.shares || 0) + 1 };
        }
        return echo;
      })
    );
    await recordShareInDb(id);
  }, []);

  const handleToggleBookmark = useCallback((id) => {
    setBookmarks((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((bId) => bId !== id) : [...prev, id];
      showToast(exists ? t('card.toastBookmarkRemoved') : t('card.toastBookmarkSaved'));
      if (exists) {
        removeMyEchoBookmark(id).catch(() => {});
      } else {
        addMyEchoBookmark(id).catch(() => {});
      }
      return next;
    });
  }, [showToast]);

  const handleAddComment = useCallback(async (id, text, parentId = null, gifUrl = null, isWarmth = false) => {
    const res = await addCommentInDb(id, text, parentId, gifUrl, isWarmth);
    const newComment = (res && res.data) || {
      id: `comm-${Date.now()}`,
      echo_id: id,
      text,
      time: Date.now(),
      parentId: parentId || null,
      gifUrl: gifUrl || null,
      isWarmth: Boolean(isWarmth),
      candleCount: 0,
      reactionsCount: 0
    };

    setEchoes((prev) =>
      prev.map((echo) => {
        if (echo.id === id) {
          const updatedComments = [...(echo.comments || []), newComment];
          return { ...echo, comments: updatedComments };
        }
        return echo;
      })
    );

    setCommentsEcho((prev) => {
      if (prev && prev.id === id) {
        return {
          ...prev,
          comments: [...(prev.comments || []), newComment]
        };
      }
      return prev;
    });

    if (isWarmth) {
      showToast(t('comments.toastWarmth'));
    } else if (parentId) {
      showToast(t('comments.toastReplyShared'));
    } else {
      showToast(t('comments.toastShared'));
    }
    return { success: true, comment: newComment };
  }, [showToast, t]);

  const handlePublishEcho = useCallback(async (newEcho) => {
    // Save to persistent database
    const res = await createEchoInDb(newEcho);
    const echoToSave = (res && res.data) || newEcho;

    setEchoes((prev) => [echoToSave, ...prev]);
    setActiveCategory((prevCat) => {
      if (prevCat !== 'all' && prevCat !== echoToSave.category) {
        return 'all';
      }
      return prevCat;
    });
    window.scrollTo({ top: 350, behavior: 'smooth' });

    if (res && res.error) {
      showToast(res.error);
    } else {
      showToast(t('composer.toastSavedDb'));
    }
  }, [showToast, t]);

  const handleReportSubmitted = useCallback((echoId) => {
    setReportedIds((prev) => {
      const next = prev.includes(echoId) ? prev : [...prev, echoId];
      try {
        localStorage.setItem(STORAGE_KEY_REPORTED, JSON.stringify(next));
      } catch {}
      return next;
    });
    setEchoes((prev) => prev.filter((e) => e.id !== echoId));
    showToast(t('report.receivedDesc'));
  }, [showToast, t]);

  // Lazy dynamic confetti on Easter egg close without tip
  const handleCloseBeerModal = useCallback(async (didPay) => {
    setBeerModalOpen(false);

    if (didPay) {
      showToast(t('footer.cheersToast'));
      return;
    }

    // User checked Easter egg and closed without paying -> Minimal Sad Animation!
    try {
      const confettiModule = await import('canvas-confetti');
      const confetti = confettiModule.default || confettiModule;
      confetti({
        particleCount: 22,
        angle: 270, // downwards like falling tears / rain
        spread: 35,
        origin: { y: 0.25, x: 0.5 },
        colors: ['#38bdf8', '#60a5fa', '#93c5fd', '#cbd5e1'],
        gravity: 1.6,
        scalar: 0.7,
        ticks: 120,
        shapes: ['circle']
      });
    } catch {
      // safe fallback
    }

    setBeerSadState(true);
    setBeerSadToast(true);

    setTimeout(() => {
      setBeerSadToast(false);
    }, 3800);

    setTimeout(() => {
      setBeerSadState(false);
    }, 6000);
  }, [showToast]);

  // Stable callback triggers for modals & drawers
  const handleOpenComposer = useCallback(() => setComposerOpen(true), []);
  const handleOpenMixer = useCallback(() => setMixerOpen(true), []);
  const handleOpenZenCinema = useCallback(() => setZenCinemaOpen(true), []);
  const handleOpenRitual = useCallback(() => setRitualOpen(true), []);
  const handleOpenAbout = useCallback(() => setAboutOpen(true), []);
  const handleOpenBeer = useCallback(() => {
    setBeerSadToast(false);
    setBeerModalOpen(true);
  }, []);
  const handleCloseAdmin = useCallback(() => {
    setAdminOpen(false);
    if (window.location.hash === '#admin' || window.location.hash === '#guardian') {
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch {}
    }
  }, []);

  const handleOpenComments = useCallback((targetEcho) => setCommentsEcho(targetEcho), []);
  const handleOpenShare = useCallback((targetEcho) => setShareEcho(targetEcho), []);
  const handleOpenReport = useCallback((targetEcho) => setReportEchoTarget(targetEcho), []);

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts = { 
      all: 0, 
      regret: 0, 
      unsent: 0, 
      'midnight-thoughts': 0, 
      'healing-corner': 0, 
      'random-chaos': 0, 
      'last-words': 0, 
      'love-notes': 0, 
      themed: 0 
    };
    const visible = echoes.filter((e) => !reportedIds.includes(e.id));
    counts.all = visible.length;
    visible.forEach((e) => {
      if (counts[e.category] !== undefined) {
        counts[e.category]++;
      }
    });
    return counts;
  }, [echoes, reportedIds]);

  // Filter & Sort logic
  const filteredEchoes = useMemo(() => {
    let list = echoes.filter((e) => !reportedIds.includes(e.id));

    if (activeCategory === 'bookmarks') {
      list = list.filter((e) => bookmarks.includes(e.id));
    } else if (activeCategory !== 'all') {
      list = list.filter((e) => e.category === activeCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((e) => {
        return (
          e.message.toLowerCase().includes(q) ||
          (e.name && e.name.toLowerCase().includes(q)) ||
          e.id.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
        );
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'newest') return (b.timestamp || 0) - (a.timestamp || 0);
      if (sortBy === 'most-felt') return (b.likes || 0) - (a.likes || 0);
      if (sortBy === 'most-shared') return (b.shares || 0) - (a.shares || 0);
      if (sortBy === 'most-discussed') {
        const aCount = a.comments ? a.comments.length : 0;
        const bCount = b.comments ? b.comments.length : 0;
        return bCount - aCount;
      }
      return 0;
    });

    return list;
  }, [echoes, bookmarks, activeCategory, searchQuery, sortBy, reportedIds]);

  const masonryColumns = useMemo(() => {
    const cols = Array.from({ length: masonryCols }, () => []);
    filteredEchoes.forEach((echo, idx) => {
      cols[idx % masonryCols].push(echo);
    });
    return cols;
  }, [filteredEchoes, masonryCols]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-root">
      {/* Modern Minimal Pure Black Splash Screen */}
      <SplashScreen isReady={isAppReady} minDuration={1100} />

      {/* Background Animated Particles */}
      <AmbientBackground />

      {/* Floating Minimal Navbar */}
      <Navbar
        onSelectCategory={setActiveCategory}
        onOpenComposer={handleOpenComposer}
        onOpenAbout={handleOpenAbout}
        onOpenBeer={handleOpenBeer}
        beerSadState={beerSadState}
        onOpenMixer={handleOpenMixer}
        onOpenZenCinema={handleOpenZenCinema}
        onOpenRitual={handleOpenRitual}
        onOpenMyEcho={() => setMyEchoOpen(true)}
        unreadNotifs={unreadNotifsCount}
        isAudioPlaying={isAudioPlaying}
        sessionDuration={sessionDuration}
        activeSouls={activeSouls}
        isInstallable={isInstallable}
        onOpenInstall={openInstallModal}
      />

      <PullToRefresh onRefresh={handlePullRefresh}>
        <main className="main-content-wrapper">
        {/* Poetic Hero Section with Experience Cards */}
        <Hero
          echoes={echoes}
          onOpenComposer={handleOpenComposer}
          onOpenMixer={handleOpenMixer}
          onOpenZenCinema={handleOpenZenCinema}
          onOpenRitual={handleOpenRitual}
          activeSouls={activeSouls}
          presenceStatus={presenceStatus}
        />

        {/* Search, Filter Tabs & Sort Controls */}
        <section className="feed-controls-section">
          <SearchFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            sortBy={sortBy}
            onSortChange={setSortBy}
            categoryCounts={categoryCounts}
          />
        </section>

        {/* Section Header Indicator */}
        <div className="section-feed-header">
          <div className="feed-header-left">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h2 className="feed-title">
                {activeCategory === 'all' && t('feed.titleAll')}
                {activeCategory === 'regret' && t('feed.titleRegret')}
                {activeCategory === 'unsent' && t('categories.unsent')}
                {activeCategory === 'midnight-thoughts' && t('categories.midnight-thoughts')}
                {activeCategory === 'healing-corner' && t('categories.healing-corner')}
                {activeCategory === 'random-chaos' && t('categories.random-chaos')}
                {activeCategory === 'last-words' && t('feed.titleLastWords')}
                {activeCategory === 'love-notes' && t('categories.love-notes')}
                {activeCategory === 'themed' && t('categories.themed')}
                {activeCategory === 'bookmarks' && t('categories.bookmarks')}
              </h2>
              <div className="db-status-badge" title={t('feed.storiesLive')}>
                <span className={`db-status-dot ${isDbConnected ? '' : 'offline'}`} />
                <span>{isDbConnected ? t('feed.storiesLive') : t('feed.savedOffline')}</span>
              </div>
            </div>
            <span className="feed-subtitle">
              {t('feed.echoesFound', {
                count: filteredEchoes.length,
                formattedCount: formatNumber(filteredEchoes.length, i18n.language)
              })}
              {searchQuery && ` ${t('feed.forQuery', { query: searchQuery })}`}
            </span>
          </div>

          <button
            onClick={handleOpenComposer}
            className="quick-compose-trigger"
          >
            <PlusCircle size={16} />
            <span>{t('feed.leaveAnEcho')}</span>
          </button>
        </div>

        {/* Echo Cards Grid / Stream */}
        <section className="echoes-feed-stream">
          {filteredEchoes.length > 0 ? (
            <div className="echoes-grid echoes-masonry">
              {masonryColumns.map((colEchoes, colIdx) => (
                <div key={colIdx} className="echoes-masonry-column">
                  {colEchoes.map((echo) => (
                    <EchoCard
                      key={echo.id}
                      echo={echo}
                      onLike={handleLike}
                      onOpenComments={handleOpenComments}
                      onOpenShare={handleOpenShare}
                      onOpenReport={handleOpenReport}
                      onOpenConnection={(token) => {
                        setMyEchoInitialTab('connections');
                        setMyEchoInitialConnToken(token || null);
                        setMyEchoOpen(true);
                      }}
                      isBookmarked={bookmarks.includes(echo.id)}
                      onToggleBookmark={handleToggleBookmark}
                      onToast={showToast}
                    />
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-feed-card">
              <div className="empty-icon-wrap">
                <Sparkles size={36} className="text-accent" />
              </div>
              <h3 className="empty-title">
                {activeCategory === 'bookmarks'
                  ? t('feed.emptyBookmarksTitle')
                  : t('feed.emptyFeedTitle')}
              </h3>
              <p className="empty-description">
                {activeCategory === 'bookmarks'
                  ? t('feed.emptyBookmarksDesc')
                  : searchQuery
                  ? t('feed.emptySearchDesc', { query: searchQuery })
                  : t('feed.emptyWallDesc')}
              </p>
              <button
                onClick={() => {
                  if (activeCategory === 'bookmarks') {
                    setActiveCategory('all');
                  } else {
                    setComposerOpen(true);
                  }
                }}
                className="empty-action-btn"
              >
                {activeCategory === 'bookmarks' ? t('feed.exploreFeed') : t('feed.shareUnspoken')}
              </button>
            </div>
          )}
        </section>
      </main>
      </PullToRefresh>

      {/* Floating Bottom Quick Action on Mobile */}
      <div className="mobile-bottom-bar">
        <button
          onClick={() => setActiveCategory('all')}
          className={`mobile-tab-btn ${activeCategory === 'all' && !myEchoOpen ? 'active' : ''}`}
        >
          <Sparkles size={18} />
          <span>{t('nav.bottomFeed')}</span>
        </button>
        <button
          onClick={() => setMyEchoOpen(true)}
          className={`mobile-tab-btn ${myEchoOpen ? 'active' : ''}`}
          aria-label={t('nav.myEcho')}
        >
          <div style={{ position: 'relative', display: 'inline-flex' }}>
            <User size={18} />
            {unreadNotifsCount > 0 && (
              <span className="my-echo-nav-badge" style={{ top: '-6px', right: '-8px' }}>
                {unreadNotifsCount > 9 ? '9+' : formatNumber(unreadNotifsCount, i18n.language)}
              </span>
            )}
          </div>
          <span>{t('nav.myEcho')}</span>
        </button>
        <button
          onClick={handleOpenComposer}
          className="mobile-center-compose-btn"
          aria-label={t('nav.echoTitle')}
        >
          <PlusCircle size={24} />
        </button>
        <button
          onClick={handleOpenMixer}
          className="mobile-tab-btn"
        >
          <CloudRain size={18} />
          <span>{t('nav.bottomRain')}</span>
        </button>
        <button
          onClick={handleOpenRitual}
          className="mobile-tab-btn"
        >
          <Flame size={18} />
          <span>{t('nav.bottomBurn')}</span>
        </button>
      </div>

      {/* Footer */}
      <footer className="main-footer">
        <div className="footer-content-wrap">
          <div className="footer-top-row">
            <div className="footer-brand">
              <div className="footer-logo">
                <Heart size={20} className="text-accent" />
                <span className="footer-title">{t('brand.name')}</span>
              </div>
              <p className="footer-quote">
                {t('footer.quote')}
              </p>
            </div>

            {/* Sanctuary Experiences Accordion */}
            <div className={`footer-links-group accordion-group ${footerDropdowns.experiences ? 'is-open' : ''}`}>
              <button
                type="button"
                className="footer-accordion-header"
                onClick={() => toggleFooterDropdown('experiences')}
                aria-expanded={footerDropdowns.experiences}
              >
                <h4 className="footer-heading">{t('footer.experiencesHeading')}</h4>
                <ChevronDown size={17} className="footer-accordion-icon" />
              </button>
              <ul className={`footer-links-list ${footerDropdowns.experiences ? 'mobile-open' : ''}`}>
                <li><button type="button" onClick={handleOpenMixer}>{t('nav.mobileMixer')}</button></li>
                <li><button type="button" onClick={handleOpenZenCinema}>{t('nav.mobileZen')}</button></li>
                <li><button type="button" onClick={handleOpenRitual}>{t('nav.mobileHearth')}</button></li>
                <li><button type="button" onClick={openInstallModal}>📱 {t('nav.mobileInstall')}</button></li>
              </ul>
            </div>

            {/* Sanctuary Walls Accordion */}
            <div className={`footer-links-group accordion-group ${footerDropdowns.walls ? 'is-open' : ''}`}>
              <button
                type="button"
                className="footer-accordion-header"
                onClick={() => toggleFooterDropdown('walls')}
                aria-expanded={footerDropdowns.walls}
              >
                <h4 className="footer-heading">{t('footer.wallsHeading')}</h4>
                <ChevronDown size={17} className="footer-accordion-icon" />
              </button>
              <ul className={`footer-links-list ${footerDropdowns.walls ? 'mobile-open' : ''}`}>
                <li><button type="button" onClick={() => { setActiveCategory('regret'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.regret')}</button></li>
                <li><button type="button" onClick={() => { setActiveCategory('unsent'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.unsent')}</button></li>
                <li><button type="button" onClick={() => { setActiveCategory('midnight-thoughts'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.midnight-thoughts')}</button></li>
                <li><button type="button" onClick={() => { setActiveCategory('healing-corner'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.healing-corner')}</button></li>
                <li><button type="button" onClick={() => { setActiveCategory('random-chaos'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.random-chaos')}</button></li>
                <li><button type="button" onClick={() => { setActiveCategory('last-words'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.last-words')}</button></li>
                <li><button type="button" onClick={() => { setActiveCategory('love-notes'); window.scrollTo({ top: 400, behavior: 'smooth' }); }}>{t('categories.love-notes')}</button></li>
              </ul>
            </div>

            {/* About Us Accordion */}
            <div className={`footer-links-group accordion-group ${footerDropdowns.about ? 'is-open' : ''}`}>
              <button
                type="button"
                className="footer-accordion-header"
                onClick={() => toggleFooterDropdown('about')}
                aria-expanded={footerDropdowns.about}
              >
                <h4 className="footer-heading">{t('footer.aboutHeading')}</h4>
                <ChevronDown size={17} className="footer-accordion-icon" />
              </button>
              <ul className={`footer-links-list ${footerDropdowns.about ? 'mobile-open' : ''}`}>
                <li><button type="button" onClick={handleOpenAbout}>{t('footer.aboutEchoes')}</button></li>
                <li><button type="button" onClick={handleOpenAbout}>{t('footer.whyExists')}</button></li>
                <li><button type="button" onClick={handleOpenAbout}>{t('footer.anonPromise')}</button></li>
                <li><button type="button" onClick={handleOpenAbout}>{t('footer.principles')}</button></li>
              </ul>
            </div>
          </div>

          {/* Beer Easter Egg Trigger */}
          <div className="beer-trigger-section">
            <button
              type="button"
              onClick={handleOpenBeer}
              className={`beer-icon-circle-btn ${beerSadState ? 'sad-wobble' : ''}`}
              title={beerSadState ? t('nav.beerSad') : t('footer.beerNormalCaption')}
              aria-label={t('nav.beerTip')}
            >
              <span className="beer-emoji">{beerSadState ? '🥺' : '🍺'}</span>
            </button>
            <p className="beer-trigger-caption">
              {beerSadState ? t('footer.beerSadCaption') : t('footer.beerNormalCaption')}
            </p>
          </div>

          <div className="footer-divider" />

          <div className="footer-bottom-row">
            <p className="footer-copy">
              {t('footer.copyright', { year: new Date().getFullYear(), duration: sessionDuration })}
            </p>
            <div className="footer-bottom-actions">
              <button 
                type="button"
                onClick={handleOpenAbout}
                className="footer-about-pill-btn"
                aria-label={t('footer.aboutHeading')}
              >
                <Info size={14} />
                <span>{t('footer.aboutHeading')}</span>
              </button>
              <button onClick={scrollToTop} className="back-to-top-btn" aria-label={t('footer.backToTop')}>
                <ArrowUp size={16} />
                <span>{t('footer.backToTop')}</span>
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Code-split / Lazy-loaded Modals & Drawers */}
      {composerOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <EchoComposer
            isOpen={composerOpen}
            onClose={() => setComposerOpen(false)}
            onPublish={handlePublishEcho}
            onToast={showToast}
          />
        </Suspense>
      )}

      {Boolean(commentsEcho) && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <CommentsDrawer
            isOpen={Boolean(commentsEcho)}
            echo={commentsEcho}
            onClose={() => setCommentsEcho(null)}
            onAddComment={handleAddComment}
            onToast={showToast}
          />
        </Suspense>
      )}

      {Boolean(shareEcho) && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <ShareModal
            isOpen={Boolean(shareEcho)}
            echo={shareEcho}
            onClose={() => setShareEcho(null)}
            onShareSuccess={handleShareSuccess}
            onToast={showToast}
          />
        </Suspense>
      )}

      {aboutOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <AboutModal
            isOpen={aboutOpen}
            onClose={() => setAboutOpen(false)}
            onOpenBeer={handleOpenBeer}
          />
        </Suspense>
      )}

      {/* Beer Easter Egg Modal */}
      {beerModalOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <BeerEasterEggModal
            isOpen={beerModalOpen}
            onClose={handleCloseBeerModal}
          />
        </Suspense>
      )}

      {/* Real Rain Soundscape Lounge */}
      {mixerOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <SoundscapeMixerModal
            isOpen={mixerOpen}
            onClose={() => setMixerOpen(false)}
          />
        </Suspense>
      )}

      {/* Zen Cinema Full-screen Auto-Stream */}
      {zenCinemaOpen && (
        <ErrorBoundary
          key="zen-cinema-lazy"
          fallback={() => {
            setZenCinemaOpen(false);
            return null;
          }}
        >
          <Suspense fallback={<SanctuaryModalFallback />}>
            <ZenCinemaModal
              isOpen={zenCinemaOpen}
              echoes={echoes}
              onClose={() => setZenCinemaOpen(false)}
              onToast={showToast}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Sacred Hearth (Catharsis Burn Ritual) */}
      {ritualOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <CatharsisRitualModal
            isOpen={ritualOpen}
            onClose={() => setRitualOpen(false)}
            onToast={showToast}
          />
        </Suspense>
      )}

      {/* Report Modal */}
      {Boolean(reportEchoTarget) && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <ReportModal
            isOpen={Boolean(reportEchoTarget)}
            echo={reportEchoTarget}
            onClose={() => setReportEchoTarget(null)}
            onToast={showToast}
            onReportSubmitted={handleReportSubmitted}
          />
        </Suspense>
      )}

      {/* Sanctuary Guardian / Admin Dashboard Modal (Accessible via #admin in URL) */}
      {adminOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <AdminDashboardModal
            isOpen={adminOpen}
            onClose={handleCloseAdmin}
            onToast={showToast}
            echoes={echoes}
            activeSouls={typeof activeSouls === 'number' ? activeSouls : 0}
          />
        </Suspense>
      )}

      {/* Install App Modal */}
      {isInstallModalOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <InstallAppModal
            isOpen={isInstallModalOpen}
            onClose={closeInstallModal}
            hasNativePrompt={hasNativePrompt}
            isIOS={isIOS}
            isInstalled={isInstalled}
            onTriggerInstall={triggerInstall}
            onToast={showToast}
          />
        </Suspense>
      )}

      {/* My Echo Personal Anonymous Space */}
      {myEchoOpen && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <MyEchoModal
            isOpen={myEchoOpen}
            initialTab={myEchoInitialTab}
            initialConnectionToken={myEchoInitialConnToken}
            onClose={() => {
              setMyEchoOpen(false);
              setMyEchoInitialTab(null);
              setMyEchoInitialConnToken(null);
              fetchMyEchoNotifications().then((res) => {
                if (res && typeof res.unreadCount === 'number') setUnreadNotifsCount(res.unreadCount);
              }).catch(() => {});
            }}
            onOpenComposer={handleOpenComposer}
            onOpenComments={(targetEcho) => {
              setCommentsEcho(targetEcho);
            }}
            onOpenShare={(targetEcho) => {
              setShareEcho(targetEcho);
            }}
            onSelectEcho={(echoId) => {
              const el = document.getElementById(echoId) || document.querySelector(`[data-id="${echoId}"]`);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              } else {
                setSearchQuery(echoId);
              }
            }}
            onPreviewPublicProfile={(uname) => setPublicProfileUsername(uname)}
            onEchoDeleted={(deletedId) => {
              setEchoes((prev) => prev.filter((e) => e.id !== deletedId));
            }}
            onBookmarkRemoved={(echoId) => {
              setBookmarks((prev) => prev.filter((id) => id !== echoId));
            }}
            onToast={showToast}
          />
        </Suspense>
      )}

      {/* Public Anonymous Profile Viewer (/profile/@username) */}
      {Boolean(publicProfileUsername) && (
        <Suspense fallback={<SanctuaryModalFallback />}>
          <PublicProfileModal
            username={publicProfileUsername}
            onClose={() => {
              setPublicProfileUsername(null);
              if (window.location.pathname.includes('/profile/') || window.location.hash.includes('profile/')) {
                try {
                  const basePath = window.location.pathname.startsWith('/echoes') ? '/echoes/' : '/';
                  history.replaceState(null, '', basePath);
                } catch {}
              }
            }}
            onOpenComments={(targetEcho) => setCommentsEcho(targetEcho)}
            onOpenShare={(targetEcho) => setShareEcho(targetEcho)}
            onSelectEcho={(echoId) => {
              const el = document.getElementById(echoId) || document.querySelector(`[data-id="${echoId}"]`);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              } else {
                setSearchQuery(echoId);
              }
            }}
            onToast={showToast}
          />
        </Suspense>
      )}

      {/* Minimal Sad Reaction Toast */}
      {beerSadToast && (
        <aside className="beer-sad-toast" role="status" aria-live="polite">
          <span className="beer-sad-toast-emoji">🥺💧</span>
          <div className="beer-sad-toast-body">
            <span className="beer-sad-toast-title">{t('footer.sadToastTitle')}</span>
            <span className="beer-sad-toast-sub">{t('footer.sadToastSub')}</span>
          </div>
        </aside>
      )}

      <Toast
        message={toastMessage}
        onDismiss={() => setToastMessage('')}
      />
    </div>
  );
}
