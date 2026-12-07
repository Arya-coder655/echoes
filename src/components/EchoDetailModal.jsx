import React, { useState, useEffect } from 'react';
import {
  X,
  Heart,
  MessageCircle,
  Share2,
  Trash2,
  Bookmark,
  ExternalLink,
  Clock,
  AlertTriangle,
  Loader2,
  MoreHorizontal,
  ShieldBan,
  VolumeX,
  HeartHandshake,
  Send
} from 'lucide-react';
import { CATEGORIES, THEME_PALETTES } from '../data/initialEchoes';
import {
  fetchCommentsForEcho,
  blockUserInDb,
  muteUserInDb,
  sendSoulConnectionRequestInDb
} from '../utils/api';

function formatDetailTime(timestamp) {
  if (!timestamp) return '';
  const sec = Math.floor((Date.now() - Number(timestamp)) / 1000);
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function EchoDetailModal({
  isOpen,
  echo,
  mode = 'owner', // 'owner' | 'saved' | 'public'
  onClose,
  onOpenComments,
  onOpenShare,
  onSelectInFeed,
  onDeletePost,
  onRemoveBookmark,
  onSafetyUpdated,
  onToast
}) {
  const [commentsPreview, setCommentsPreview] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectIntro, setConnectIntro] = useState('');
  const [sendingConnect, setSendingConnect] = useState(false);
  const [connectSent, setConnectSent] = useState(false);

  useEffect(() => {
    if (!isOpen || !echo?.id) return;
    setConfirmDelete(false);
    setMenuOpen(false);
    setConnectOpen(false);
    setConnectSent(false);
    setConnectIntro('');

    if (Array.isArray(echo.comments) && echo.comments.length > 0 && mode !== 'public') {
      setCommentsPreview(echo.comments);
    }

    setLoadingComments(true);
    fetchCommentsForEcho(echo.id, 'newest')
      .then((res) => {
        if (res && Array.isArray(res.data)) {
          setCommentsPreview(res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingComments(false));
  }, [isOpen, echo, mode]);

  if (!isOpen || !echo) return null;

  const theme = THEME_PALETTES.find((t) => t.id === echo.themeId) || THEME_PALETTES[0];
  const category = CATEGORIES.find((c) => c.id === echo.category) || { label: echo.category || 'Sanctuary' };
  const activeCommentsCount = commentsPreview.length || echo.commentsCount || echo.comments?.length || 0;

  const handleConfirmDelete = async () => {
    if (!onDeletePost) return;
    setIsDeleting(true);
    try {
      await onDeletePost(echo.id);
      setConfirmDelete(false);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="myecho-submodal-backdrop echo-detail-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Echo Detail">
      <div
        className="echo-detail-window"
        style={{
          '--detail-accent': theme.color,
          '--detail-border': theme.border,
          '--detail-glow': theme.glow
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="echo-detail-header">
          <div className="echo-detail-badges">
            <span className="echo-detail-cat-pill" style={{ color: theme.color, borderColor: theme.border, background: theme.bg }}>
              {category.label}
            </span>
            <span className="echo-detail-date">
              <Clock size={12} />
              <span>{formatDetailTime(echo.timestamp)}</span>
            </span>
            {echo.status === 'under_review' && (
              <span className="echo-detail-review-pill">
                <AlertTriangle size={11} />
                Under Review
              </span>
            )}
          </div>

          <div className="echo-detail-header-actions">
            {mode !== 'owner' && echo.canBlockOrMute !== false && !echo.isOwnEcho && (
              <div className="echo-detail-menu-wrap">
                <button
                  type="button"
                  className="submodal-close-btn"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Echo safety options"
                >
                  <MoreHorizontal size={18} />
                </button>
                {menuOpen && (
                  <div className="safety-dropdown-menu" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        const res = await muteUserInDb('echo', echo.id);
                        if (res.success) {
                          onToast?.('Author muted quietly from your Sanctuary.');
                          onSafetyUpdated?.();
                          window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                          onClose();
                        } else {
                          onToast?.(res.error || 'Could not mute this author.');
                        }
                      }}
                    >
                      <VolumeX size={14} />
                      <span>Mute Author</span>
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={async () => {
                        setMenuOpen(false);
                        const res = await blockUserInDb('echo', echo.id);
                        if (res.success) {
                          onToast?.('Soul blocked safely. Their content is hidden.');
                          onSafetyUpdated?.();
                          window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                          onClose();
                        } else {
                          onToast?.(res.error || 'Could not block this author.');
                        }
                      }}
                    >
                      <ShieldBan size={14} />
                      <span>Block Author</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            <button type="button" className="submodal-close-btn" onClick={onClose} aria-label="Close Echo Detail">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Story + Reflections Area */}
        <div className="echo-detail-body">
          <div className="echo-detail-recipient">{echo.name || 'To: The Universe (Anonymous)'}</div>

          <blockquote className="echo-detail-message">{echo.message}</blockquote>

          {echo.image && (
            <div className="echo-detail-image-wrap">
              <img src={echo.image} alt="Memory attachment" />
            </div>
          )}

          {/* Reaction & Activity Bar */}
          <div className="echo-detail-stats-bar">
            <div className="detail-stat-chip">
              <Heart size={15} className="text-rose-400" />
              <span><strong>{echo.likes || 0}</strong> Heartbeats</span>
            </div>
            <div className="detail-stat-chip">
              <MessageCircle size={15} className="text-sky-400" />
              <span><strong>{activeCommentsCount}</strong> Reflections</span>
            </div>
            <div className="detail-stat-chip">
              <Share2 size={15} className="text-amber-400" />
              <span><strong>{echo.shares || 0}</strong> Shares</span>
            </div>
          </div>

          {/* Reflections Preview */}
          <div className="echo-detail-reflections">
            <div className="detail-reflections-head">
              <h4>Reflections ({activeCommentsCount})</h4>
              <button
                type="button"
                className="detail-open-drawer-link"
                onClick={() => {
                  onClose();
                  onOpenComments?.(echo);
                }}
              >
                Open Full Conversation
              </button>
            </div>

            {loadingComments ? (
              <div className="detail-reflections-loading">
                <Loader2 size={16} className="animate-spin" />
                <span>Gathering stranger reflections...</span>
              </div>
            ) : commentsPreview.length === 0 ? (
              <p className="detail-reflections-empty">
                No reflections left yet. Be the first stranger to leave warmth here.
              </p>
            ) : (
              <div className="detail-reflections-list">
                {commentsPreview.slice(0, 5).map((c) => (
                  <div key={c.id || c.time} className="detail-reflection-row">
                    <div className="detail-reflection-meta">
                      <span className="detail-reflection-author">Stranger</span>
                      <span>&middot;</span>
                      <span>{formatDetailTime(c.time || c.timestamp)}</span>
                      {Number(c.reactionsCount || 0) > 0 && (
                        <span className="detail-reflection-rx">❤️ {c.reactionsCount}</span>
                      )}
                    </div>
                    <p>{c.text}</p>
                  </div>
                ))}
                {commentsPreview.length > 5 && (
                  <button
                    type="button"
                    className="detail-more-reflections-btn"
                    onClick={() => {
                      onClose();
                      onOpenComments?.(echo);
                    }}
                  >
                    Read all {commentsPreview.length} reflections &rarr;
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions */}
        {connectOpen && !connectSent && (
          <div className="echo-connect-drawer">
            <p>Send a gentle anonymous request to connect over this Echo.</p>
            <div className="echo-connect-input-row">
              <input
                type="text"
                maxLength={280}
                value={connectIntro}
                onChange={(e) => setConnectIntro(e.target.value)}
                placeholder="Optional note: “Your words resonated deeply with me…”"
              />
              <button
                type="button"
                className="myecho-btn-primary compact"
                disabled={sendingConnect}
                onClick={async () => {
                  setSendingConnect(true);
                  try {
                    const res = await sendSoulConnectionRequestInDb(echo.id, connectIntro.trim());
                    if (res.success) {
                      setConnectSent(true);
                      setConnectOpen(false);
                      onToast?.('Soul Connection request sent anonymously.');
                      window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
                    } else {
                      onToast?.(res.error || 'Could not send request.');
                    }
                  } finally {
                    setSendingConnect(false);
                  }
                }}
              >
                {sendingConnect ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
                <span>Send Request</span>
              </button>
            </div>
          </div>
        )}
        <div className="echo-detail-footer">
          <div className="echo-detail-footer-left">
            {onSelectInFeed && (
              <button
                type="button"
                className="detail-action-btn"
                onClick={() => {
                  onClose();
                  onSelectInFeed(echo.id);
                }}
              >
                <ExternalLink size={14} />
                <span>Open in Feed</span>
              </button>
            )}
            <button
              type="button"
              className="detail-action-btn"
              onClick={() => {
                onClose();
                onOpenComments?.(echo);
              }}
            >
              <MessageCircle size={14} />
              <span>Reflect</span>
            </button>
            <button
              type="button"
              className="detail-action-btn"
              onClick={() => onOpenShare?.(echo)}
            >
              <Share2 size={14} />
              <span>Share</span>
            </button>
            {mode !== 'owner' && !echo.isOwnEcho && (
              <button
                type="button"
                className="detail-action-btn connect"
                onClick={() => setConnectOpen((v) => !v)}
                disabled={
                  connectSent ||
                  echo.connectionStatus === 'pending_sent' ||
                  echo.connectionStatus === 'connected' ||
                  echo.connectionStatus === 'unavailable' ||
                  echo.canConnect === false
                }
              >
                <HeartHandshake size={14} />
                <span>
                  {connectSent || echo.connectionStatus === 'pending_sent'
                    ? 'Request Sent'
                    : echo.connectionStatus === 'connected'
                    ? 'Connected'
                    : echo.connectionStatus === 'unavailable' || echo.canConnect === false
                    ? 'Unavailable'
                    : 'Connect Through This Echo'}
                </span>
              </button>
            )}
          </div>

          <div className="echo-detail-footer-right">
            {mode === 'saved' && onRemoveBookmark && (
              <button
                type="button"
                className="detail-action-btn danger"
                onClick={() => {
                  onRemoveBookmark(echo.id);
                  onClose();
                }}
              >
                <Bookmark size={14} />
                <span>Unsave</span>
              </button>
            )}
            {mode === 'owner' && onDeletePost && (
              <button
                type="button"
                className="detail-action-btn danger"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Delete Confirmation Overlay */}
        {confirmDelete && (
          <div className="moment-delete-overlay" onClick={() => !isDeleting && setConfirmDelete(false)}>
            <div className="moment-delete-card" onClick={(e) => e.stopPropagation()}>
              <h4>Erase this Echo forever?</h4>
              <p>All heartbeats and reflections attached to it will dissolve permanently from the sanctuary.</p>
              <div className="moment-delete-actions">
                <button type="button" className="submodal-btn-secondary compact" onClick={() => setConfirmDelete(false)} disabled={isDeleting}>
                  Cancel
                </button>
                <button type="button" className="submodal-btn-danger compact" onClick={handleConfirmDelete} disabled={isDeleting}>
                  {isDeleting ? 'Erasing...' : 'Erase Forever'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
