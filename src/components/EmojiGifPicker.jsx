import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Smile,
  Image as ImageIcon,
  Search,
  X,
  Loader2,
  Flame,
  Clock,
  RefreshCw,
  AlertTriangle,
  ShieldCheck
} from 'lucide-react';
import { searchGifs, fetchTrendingGifs } from '../utils/api';
import { formatNumber } from '../utils/formatters';

const EMOJI_CATEGORIES = [
  {
    id: 'emotions',
    name: 'Emotions',
    icon: '🥺',
    emojis: [
      { char: '🥺', name: 'pleading moved' },
      { char: '🥹', name: 'holding tears touched' },
      { char: '😌', name: 'relieved peace' },
      { char: '😔', name: 'pensive sad' },
      { char: '😢', name: 'crying tear' },
      { char: '😭', name: 'loud crying sobbing' },
      { char: '🫂', name: 'hug comfort together' },
      { char: '❤️', name: 'red heart love' },
      { char: '🤍', name: 'white heart pure peace' },
      { char: '💔', name: 'broken heart sorrow' },
      { char: '🕊️', name: 'dove peace freedom' },
      { char: '✨', name: 'sparkles hope shine' },
      { char: '🕯️', name: 'candle light memory here' },
      { char: '🌸', name: 'cherry blossom healing' },
      { char: '🌿', name: 'herb plant growth fresh' },
      { char: '🌙', name: 'crescent moon night thoughts' },
      { char: '🌧️', name: 'rain cloud rain sanctuary' },
      { char: '🌊', name: 'ocean wave deep thoughts' }
    ]
  },
  {
    id: 'comfort',
    name: 'Comfort',
    icon: '🫂',
    emojis: [
      { char: '🫂', name: 'hug embrace comfort' },
      { char: '🤍', name: 'warmth peace safe' },
      { char: '🕯️', name: 'candle vigil warmth' },
      { char: '✨', name: 'hope light shine' },
      { char: '🤲', name: 'palms open together' },
      { char: '🫶', name: 'heart hands care' },
      { char: '🙏', name: 'gratitude pray thank you' },
      { char: '💐', name: 'flowers kindness bouquet' },
      { char: '🩹', name: 'bandage healing recover' },
      { char: '🌤️', name: 'sun behind cloud brighter days' },
      { char: '🌈', name: 'rainbow promise after storm' },
      { char: '🌻', name: 'sunflower bright warmth' },
      { char: '🌱', name: 'seedling new beginning sprout' },
      { char: '☕', name: 'warm cup gentle rest' },
      { char: '🧘', name: 'calm meditation stillness' }
    ]
  },
  {
    id: 'hearts',
    name: 'Hearts',
    icon: '❤️',
    emojis: [
      { char: '❤️', name: 'red heart classic love' },
      { char: '🧡', name: 'orange heart warmth sunset' },
      { char: '💛', name: 'yellow heart friendship light' },
      { char: '💚', name: 'green heart growth heal' },
      { char: '💙', name: 'blue heart ocean deep' },
      { char: '💜', name: 'purple heart mystery soft' },
      { char: '🖤', name: 'black heart grief midnight' },
      { char: '🤍', name: 'white heart pure peaceful' },
      { char: '🤎', name: 'brown heart earth grounded' },
      { char: '💖', name: 'sparkling heart adoration' },
      { char: '💗', name: 'growing heart emotion' },
      { char: '💓', name: 'beating heart alive' },
      { char: '💞', name: 'revolving hearts connection' },
      { char: '💕', name: 'two hearts soul bond' },
      { char: '💌', name: 'love letter unspoken words' }
    ]
  },
  {
    id: 'nature',
    name: 'Nature',
    icon: '🌿',
    emojis: [
      { char: '🌙', name: 'moon midnight solace' },
      { char: '⭐', name: 'star wish night' },
      { char: '🌟', name: 'glowing star bright' },
      { char: '🌧️', name: 'cloud rain tears' },
      { char: '⛈️', name: 'storm thunder chaos' },
      { char: '🍂', name: 'fallen leaf autumn nostalgia' },
      { char: '🍁', name: 'maple leaf season change' },
      { char: '🍃', name: 'leaves fluttering wind release' },
      { char: '🌿', name: 'herb soothing tranquility' },
      { char: '🌊', name: 'wave emotional tide' },
      { char: '🌌', name: 'milky way universe infinity' },
      { char: '🌅', name: 'sunrise new hope dawn' }
    ]
  },
  {
    id: 'symbols',
    name: 'Symbols',
    icon: '🕯️',
    emojis: [
      { char: '🕯️', name: 'candle memory presence' },
      { char: '✨', name: 'magic spark hope' },
      { char: '💫', name: 'dizzy star dream' },
      { char: '🕊️', name: 'dove quiet peace' },
      { char: '⚓', name: 'anchor safe grounded' },
      { char: '🗝️', name: 'key secret heart' },
      { char: '⏳', name: 'hourglass time passing' },
      { char: '🪔', name: 'diya lamp holy light' },
      { char: '🪷', name: 'lotus blooming out of dark' },
      { char: '🫧', name: 'bubbles release gentle' }
    ]
  }
];

const GIF_CATEGORY_GROUPS = [
  {
    id: 'emotions',
    label: 'Emotions',
    icon: '🎭',
    subcategories: [
      { id: 'happy', label: 'Happy', query: 'happy joyful' },
      { id: 'sad', label: 'Sad', query: 'sad feeling down' },
      { id: 'crying', label: 'Crying', query: 'crying tears emotional' },
      { id: 'laughing', label: 'Laughing', query: 'laughing happy' },
      { id: 'angry', label: 'Angry', query: 'angry frustrated reaction' },
      { id: 'shocked', label: 'Shocked', query: 'shocked omg reaction' },
      { id: 'excited', label: 'Excited', query: 'excited yay' },
      { id: 'confused', label: 'Confused', query: 'confused puzzled' },
      { id: 'heartbroken', label: 'Heartbroken', query: 'heartbroken crying' },
      { id: 'emotional', label: 'Emotional', query: 'emotional touched' }
    ]
  },
  {
    id: 'love',
    label: 'Love & Relationships',
    icon: '💕',
    subcategories: [
      { id: 'love', label: 'Love', query: 'love heart' },
      { id: 'romantic', label: 'Romantic', query: 'romantic love' },
      { id: 'hugs', label: 'Hugs', query: 'warm hug' },
      { id: 'kisses', label: 'Kisses', query: 'sweet kiss love' },
      { id: 'missing-you', label: 'Missing You', query: 'miss you' },
      { id: 'friendship', label: 'Friendship', query: 'best friends hug' },
      { id: 'cute-couple', label: 'Cute Couple', query: 'cute couple love' },
      { id: 'heart-reactions', label: 'Heart Reactions', query: 'heart reaction love' }
    ]
  },
  {
    id: 'comfort',
    label: 'Comfort & Support',
    icon: '🫂',
    subcategories: [
      { id: 'warm-hugs', label: 'Warm Hugs', query: 'warm hug comfort' },
      { id: 'not-alone', label: 'You Are Not Alone', query: 'you are not alone support' },
      { id: 'sending-love', label: 'Sending Love', query: 'sending love hugs' },
      { id: 'stay-strong', label: 'Stay Strong', query: 'stay strong encouragement' },
      { id: 'comfort', label: 'Comfort', query: 'comforting pat back' },
      { id: 'encouragement', label: 'Encouragement', query: 'you got this encouragement' },
      { id: 'healing', label: 'Healing', query: 'healing calm peace' },
      { id: 'hope', label: 'Hope', query: 'hope rainbow light' }
    ]
  },
  {
    id: 'funny',
    label: 'Funny & Memes',
    icon: '😂',
    subcategories: [
      { id: 'funny', label: 'Funny', query: 'funny reaction' },
      { id: 'lol', label: 'LOL', query: 'lol laughing' },
      { id: 'facepalm', label: 'Facepalm', query: 'facepalm' },
      { id: 'sarcasm', label: 'Sarcasm', query: 'sarcasm eye roll' },
      { id: 'epic-reactions', label: 'Epic Reactions', query: 'mind blown epic reaction' },
      { id: 'internet-memes', label: 'Internet Memes', query: 'viral meme reaction' },
      { id: 'unexpected', label: 'Unexpected', query: 'unexpected plot twist' },
      { id: 'laughing-hard', label: 'Laughing Hard', query: 'laughing hard lol' }
    ]
  },
  {
    id: 'movies',
    label: 'Movies & Entertainment',
    icon: '🎬',
    subcategories: [
      { id: 'bollywood', label: 'Bollywood', query: 'bollywood' },
      { id: 'hollywood', label: 'Hollywood', query: 'hollywood movie' },
      { id: 'movie-reactions', label: 'Movie Reactions', query: 'movie reaction' },
      { id: 'famous-scenes', label: 'Famous Scenes', query: 'iconic cinema scene' },
      { id: 'drama', label: 'Drama', query: 'dramatic gasp scene' },
      { id: 'comedy', label: 'Comedy', query: 'comedy movie funny' },
      { id: 'celebrity-reactions', label: 'Celebrity Reactions', query: 'celebrity applause reaction' }
    ]
  },
  {
    id: 'anime',
    label: 'Anime & Cartoons',
    icon: '🎌',
    subcategories: [
      { id: 'anime', label: 'Anime', query: 'anime reaction' },
      { id: 'anime-love', label: 'Anime Love', query: 'anime love heart' },
      { id: 'anime-crying', label: 'Anime Crying', query: 'anime crying' },
      { id: 'anime-reactions', label: 'Anime Reactions', query: 'anime shocked happy' },
      { id: 'cartoon-reactions', label: 'Cartoon Reactions', query: 'cartoon reaction' },
      { id: 'cute-characters', label: 'Cute Characters', query: 'kawaii cute animation' },
      { id: 'gaming-characters', label: 'Gaming Characters', query: 'video game character animation' }
    ]
  },
  {
    id: 'animals',
    label: 'Animals',
    icon: '🐾',
    subcategories: [
      { id: 'cats', label: 'Cats', query: 'cute cat reaction' },
      { id: 'dogs', label: 'Dogs', query: 'happy dog' },
      { id: 'cute-animals', label: 'Cute Animals', query: 'cute baby animals' },
      { id: 'funny-animals', label: 'Funny Animals', query: 'funny animals' },
      { id: 'puppies', label: 'Puppies', query: 'cute puppy' },
      { id: 'kittens', label: 'Kittens', query: 'cute kitten' }
    ]
  },
  {
    id: 'lifestyle',
    label: 'Lifestyle & Activities',
    icon: '✨',
    subcategories: [
      { id: 'good-morning', label: 'Good Morning', query: 'good morning sunshine' },
      { id: 'good-night', label: 'Good Night', query: 'good night moon' },
      { id: 'sleepy', label: 'Sleepy', query: 'sleepy tired mood' },
      { id: 'coffee', label: 'Coffee', query: 'cozy coffee cup' },
      { id: 'food', label: 'Food', query: 'yummy food treat' },
      { id: 'dancing', label: 'Dancing', query: 'happy dance celebration' },
      { id: 'music', label: 'Music', query: 'music vibe headphones' },
      { id: 'gaming', label: 'Gaming', query: 'gaming video games' },
      { id: 'sports', label: 'Sports', query: 'sports victory cheer' },
      { id: 'celebration', label: 'Celebration', query: 'celebration confetti party' },
      { id: 'birthday', label: 'Birthday', query: 'happy birthday cake' },
      { id: 'congratulations', label: 'Congratulations', query: 'congratulations applause' }
    ]
  }
];

const RECOMMENDED_REACTIONS = [
  { label: 'Warm Hug', query: 'warm hug comfort', groupId: 'comfort', subId: 'warm-hugs' },
  { label: 'Happy', query: 'happy joyful', groupId: 'emotions', subId: 'happy' },
  { label: 'Bollywood', query: 'bollywood', groupId: 'movies', subId: 'bollywood' },
  { label: 'Anime', query: 'anime reaction', groupId: 'anime', subId: 'anime' },
  { label: 'Funny', query: 'funny reaction', groupId: 'funny', subId: 'funny' },
  { label: 'Cats', query: 'cute cat reaction', groupId: 'animals', subId: 'cats' },
  { label: 'Love', query: 'love heart', groupId: 'love', subId: 'love' },
  { label: 'Celebration', query: 'celebration confetti party', groupId: 'lifestyle', subId: 'celebration' }
];

const RECENT_GIFS_KEY = 'echoes_recent_gifs_v1';

function readRecentGifs() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_GIFS_KEY);
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((g) => g?.url).slice(0, 16) : [];
  } catch {
    return [];
  }
}

function saveRecentGif(gif) {
  if (typeof window === 'undefined' || !gif?.url) return [];
  const next = [gif, ...readRecentGifs().filter((g) => g.url !== gif.url)].slice(0, 16);
  try {
    localStorage.setItem(RECENT_GIFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

function GifTile({ gif, onPick, loopLabel }) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const videoRef = useRef(null);
  const useVideo = Boolean((gif.previewMp4 || gif.previewWebm) && !videoFailed);

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (videoRef.current && videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
    }
  };

  return (
    <button
      type="button"
      className={`gif-card-btn ${isHovered ? 'hovered' : ''}`}
      onClick={() => onPick(gif)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setIsHovered(false)}
      title={gif.title}
      aria-label={`Select GIF: ${gif.title}`}
    >
      {useVideo ? (
        <video
          ref={videoRef}
          className="gif-card-video"
          src={gif.previewMp4 || gif.previewWebm}
          poster={gif.preview || gif.url}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          disablePictureInPicture
          onError={() => setVideoFailed(true)}
        />
      ) : (
        <img
          src={gif.preview || gif.url}
          alt={gif.title}
          loading="lazy"
          decoding="async"
          className="gif-card-img"
        />
      )}
      {gif.isAnimatedVideo && <span className="gif-clip-badge">{loopLabel}</span>}
      <span className="gif-card-overlay-label">{gif.title}</span>
    </button>
  );
}

export default function EmojiGifPicker({ isOpen, onClose, onSelectEmoji, onSelectGif, activeTab = 'emoji' }) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState(activeTab); // 'emoji' | 'gif'
  const [activeCategory, setActiveCategory] = useState('emotions');
  const [searchQuery, setSearchQuery] = useState('');

  // GIF Explorer State
  const [activeGroupId, setActiveGroupId] = useState('trending'); // 'trending' | 'recent' | group.id
  const [activeSubId, setActiveSubId] = useState('');
  const [gifResults, setGifResults] = useState([]);
  const [recentGifs, setRecentGifs] = useState(() => readRecentGifs());
  const [gifSource, setGifSource] = useState('giphy');
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingGifs, setIsLoadingGifs] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [gifError, setGifError] = useState('');

  const searchInputRef = useRef(null);
  const gridRef = useRef(null);
  const abortRef = useRef(null);
  const seqRef = useRef(0);

  useEffect(() => {
    setTab(activeTab);
  }, [activeTab]);

  const currentGroup = useMemo(
    () => GIF_CATEGORY_GROUPS.find((g) => g.id === activeGroupId) || null,
    [activeGroupId]
  );

  const activeSubcategory = useMemo(() => {
    if (!currentGroup) return null;
    return currentGroup.subcategories.find((s) => s.id === activeSubId) || currentGroup.subcategories[0] || null;
  }, [currentGroup, activeSubId]);

  const activeTarget = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (trimmed) {
      return { mode: 'search', query: trimmed };
    }
    if (activeGroupId === 'recent') {
      return { mode: 'recent', query: '' };
    }
    if (activeGroupId === 'trending') {
      return { mode: 'trending', query: '' };
    }
    return {
      mode: 'search',
      query: activeSubcategory?.query || currentGroup?.label || 'happy'
    };
  }, [searchQuery, activeGroupId, activeSubcategory, currentGroup]);

  const loadGifsPage = useCallback(async ({ mode, query, cursor = '', append = false }) => {
    if (mode === 'recent') {
      setGifResults(readRecentGifs());
      setHasMore(false);
      setNextCursor(null);
      setGifError('');
      setIsLoadingGifs(false);
      setIsLoadingMore(false);
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const mySeq = ++seqRef.current;

    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoadingGifs(true);
      setGifError('');
    }

    try {
      const res = mode === 'trending' && !query
        ? await fetchTrendingGifs({ cursor, limit: 24, signal: controller.signal })
        : await searchGifs(query, { mode: 'search', cursor, limit: 24, signal: controller.signal });

      if (mySeq !== seqRef.current || res?.aborted) return;

      if (!res?.success) {
        if (!append) {
          setGifError(res?.error || 'Could not load GIFs right now.');
          setGifResults([]);
        }
        return;
      }

      const incoming = res.results || [];
      setGifSource(res.source || 'giphy');
      setNextCursor(res.nextCursor || null);
      setHasMore(Boolean(res.hasMore && res.nextCursor));

      setGifResults((prev) => {
        if (!append) return incoming;
        const seen = new Set(prev.map((x) => x.id));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
    } catch {
      if (mySeq === seqRef.current && !append) {
        setGifError('Network error while loading GIFs.');
      }
    } finally {
      if (mySeq === seqRef.current) {
        setIsLoadingGifs(false);
        setIsLoadingMore(false);
      }
    }
  }, []);

  // Load whenever GIF tab opens or category/search changes (debounced for typing)
  useEffect(() => {
    if (!isOpen || tab !== 'gif') return undefined;
    const delay = searchQuery.trim() ? 320 : 0;
    const timer = setTimeout(() => {
      if (gridRef.current) gridRef.current.scrollTop = 0;
      loadGifsPage({ mode: activeTarget.mode, query: activeTarget.query, cursor: '', append: false });
    }, delay);

    return () => clearTimeout(timer);
  }, [isOpen, tab, activeTarget.mode, activeTarget.query, searchQuery, loadGifsPage]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleLoadMore = useCallback(() => {
    if (isLoadingGifs || isLoadingMore || !hasMore || !nextCursor) return;
    loadGifsPage({
      mode: activeTarget.mode,
      query: activeTarget.query,
      cursor: nextCursor,
      append: true
    });
  }, [isLoadingGifs, isLoadingMore, hasMore, nextCursor, activeTarget, loadGifsPage]);

  const handleGridScroll = useCallback((e) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 70) {
      handleLoadMore();
    }
  }, [handleLoadMore]);

  const handleSelectGroup = (groupId) => {
    setSearchQuery('');
    setActiveGroupId(groupId);
    if (groupId === 'trending' || groupId === 'recent') {
      setActiveSubId('');
    } else {
      const grp = GIF_CATEGORY_GROUPS.find((g) => g.id === groupId);
      setActiveSubId(grp?.subcategories?.[0]?.id || '');
    }
  };

  const handlePickGif = (gif) => {
    const updatedRecent = saveRecentGif({
      id: gif.id,
      title: gif.title,
      preview: gif.preview,
      previewMp4: gif.previewMp4 || null,
      url: gif.url,
      isAnimatedVideo: Boolean(gif.isAnimatedVideo),
      provider: gif.provider || gifSource
    });
    setRecentGifs(updatedRecent);
    onSelectGif(gif.url);
  };

  const handleGifSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    loadGifsPage({ mode: 'search', query: searchQuery.trim(), cursor: '', append: false });
  };

  const filteredEmojis = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) {
      const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
      return cat ? cat.emojis : [];
    }
    const all = [];
    EMOJI_CATEGORIES.forEach((cat) => {
      cat.emojis.forEach((em) => {
        if (em.name.toLowerCase().includes(q) || em.char.includes(q)) {
          all.push(em);
        }
      });
    });
    return all;
  }, [searchQuery, activeCategory]);

  if (!isOpen) return null;

  return (
    <div className="emoji-gif-popover-card" onClick={(e) => e.stopPropagation()}>
      {/* Header Tabs */}
      <div className="picker-tabs-header">
        <div className="picker-tabs-group">
          <button
            type="button"
            className={`picker-tab-btn ${tab === 'emoji' ? 'active' : ''}`}
            onClick={() => { setTab('emoji'); setSearchQuery(''); }}
          >
            <Smile size={16} />
            <span>{t('emoji.tabsEmojis')}</span>
          </button>
          <button
            type="button"
            className={`picker-tab-btn ${tab === 'gif' ? 'active' : ''}`}
            onClick={() => { setTab('gif'); setSearchQuery(''); }}
          >
            <ImageIcon size={16} />
            <span>{t('emoji.tabsGifs')}</span>
          </button>
        </div>
        <button type="button" className="picker-close-btn" onClick={onClose} aria-label={t('common.close')}>
          <X size={15} />
        </button>
      </div>

      {/* Search Bar */}
      <div className="picker-search-bar">
        <Search size={14} className="picker-search-icon" />
        <input
          ref={searchInputRef}
          type="text"
          placeholder={
            tab === 'emoji'
              ? t('emoji.searchEmojis')
              : t('emoji.searchGifs')
          }
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (tab === 'gif') {
                handleGifSearchSubmit(e);
              }
            }
          }}
          className="picker-search-input"
          aria-label={tab === 'emoji' ? t('emoji.searchEmojis') : t('emoji.searchGifs')}
        />
        {searchQuery && (
          <button
            type="button"
            className="picker-search-clear"
            onClick={() => setSearchQuery('')}
            aria-label={t('common.clearSearch')}
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* EMOJI TAB VIEW */}
      {tab === 'emoji' && (
        <div className="picker-emoji-view">
          {!searchQuery && (
            <div className="emoji-category-nav">
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`emoji-cat-pill ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                  title={t(`emoji.cats.${cat.id}`, { defaultValue: cat.name })}
                >
                  <span className="cat-icon">{cat.icon}</span>
                  <span className="cat-name">{t(`emoji.cats.${cat.id}`, { defaultValue: cat.name })}</span>
                </button>
              ))}
            </div>
          )}

          <div className="emoji-grid-container">
            {filteredEmojis.length === 0 ? (
              <div className="picker-empty-state">{t('emoji.emptyEmojis')}</div>
            ) : (
              filteredEmojis.map((em, idx) => (
                <button
                  key={`${em.char}-${idx}`}
                  type="button"
                  className="emoji-grid-item"
                  onClick={() => onSelectEmoji(em.char)}
                  title={em.name}
                >
                  {em.char}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* GIF TAB VIEW */}
      {tab === 'gif' && (
        <div className="picker-gif-view">
          {/* Tier 1: Parent Category Groups (Clean Horizontal Scroll) */}
          {!searchQuery.trim() && (
            <div className="gif-groups-nav" role="tablist" aria-label={t('emoji.tabsGifs')}>
              <button
                type="button"
                className={`gif-group-pill ${activeGroupId === 'trending' ? 'active' : ''}`}
                onClick={() => handleSelectGroup('trending')}
              >
                <Flame size={12} />
                <span>{t('gif.trending')}</span>
              </button>
              <button
                type="button"
                className={`gif-group-pill ${activeGroupId === 'recent' ? 'active' : ''}`}
                onClick={() => handleSelectGroup('recent')}
              >
                <Clock size={12} />
                <span>{t('gif.recent')}{recentGifs.length > 0 ? ` (${formatNumber(recentGifs.length, i18n.language)})` : ''}</span>
              </button>
              {GIF_CATEGORY_GROUPS.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  className={`gif-group-pill ${activeGroupId === grp.id ? 'active' : ''}`}
                  onClick={() => handleSelectGroup(grp.id)}
                >
                  <span>{grp.icon}</span>
                  <span>{t(`gif.groups.${grp.id}`, { defaultValue: grp.label })}</span>
                </button>
              ))}
            </div>
          )}

          {/* Tier 2: Subcategories for Selected Group OR Recommended Reactions on Trending */}
          {!searchQuery.trim() && activeGroupId === 'trending' && (
            <div className="gif-quick-tags-nav" aria-label={t('gif.trending')}>
              {RECOMMENDED_REACTIONS.map((rec) => (
                <button
                  key={rec.subId}
                  type="button"
                  className="gif-tag-pill"
                  onClick={() => {
                    setActiveGroupId(rec.groupId);
                    setActiveSubId(rec.subId);
                  }}
                >
                  {t(`gif.subs.${rec.subId}`, { defaultValue: rec.label })}
                </button>
              ))}
            </div>
          )}

          {!searchQuery.trim() && currentGroup && (
            <div className="gif-quick-tags-nav" aria-label={t(`gif.groups.${currentGroup.id}`, { defaultValue: currentGroup.label })}>
              {currentGroup.subcategories.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  className={`gif-tag-pill ${(activeSubcategory?.id === sub.id) ? 'active' : ''}`}
                  onClick={() => setActiveSubId(sub.id)}
                >
                  {t(`gif.subs.${sub.id}`, { defaultValue: sub.label })}
                </button>
              ))}
            </div>
          )}

          {/* GIF Results Grid with Skeletons & Infinite Scroll Pagination */}
          <div className="gif-grid-container" ref={gridRef} onScroll={handleGridScroll}>
            {isLoadingGifs ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div key={`gif-skel-${idx}`} className="gif-skeleton-card" aria-hidden="true" />
              ))
            ) : gifError ? (
              <div className="picker-empty-state picker-error-state">
                <AlertTriangle size={20} style={{ color: '#fbbf24' }} />
                <span>{t('gif.loadError')}</span>
                <button
                  type="button"
                  className="gif-retry-btn"
                  onClick={() => loadGifsPage({ mode: activeTarget.mode, query: activeTarget.query, cursor: '', append: false })}
                >
                  <RefreshCw size={12} />
                  <span>{t('common.retry')}</span>
                </button>
              </div>
            ) : gifResults.length === 0 ? (
              <div className="picker-empty-state">
                {activeGroupId === 'recent' && !searchQuery.trim()
                  ? t('gif.emptyRecent')
                  : t('gif.emptySearch')}
              </div>
            ) : (
              <>
                {gifResults.map((gif) => (
                  <GifTile key={gif.id} gif={gif} onPick={handlePickGif} loopLabel={t('gif.loopBadge')} />
                ))}

                {hasMore && (
                  <div className="gif-load-more-row">
                    <button
                      type="button"
                      className="gif-load-more-btn"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>{t('gif.loadingMore')}</span>
                        </>
                      ) : (
                        <span>{t('gif.loadMore')}</span>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Attribution & Safe Content Footer */}
          <div className="gif-attribution-bar">
            <span className="gif-safe-pill">
              <ShieldCheck size={11} />
              <span>{t('gif.safeFilter')}</span>
            </span>
            <span className="gif-provider-credit">
              {gifSource === 'giphy'
                ? t('gif.poweredByGiphy')
                : gifSource === 'klipy'
                  ? t('gif.poweredByKlipy')
                  : gifSource === 'tenor'
                    ? t('gif.poweredByTenor')
                    : t('gif.echoesCollection')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
