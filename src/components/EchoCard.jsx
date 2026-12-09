import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Clock,
  User,
  Quote,
  Copy,
  Check,
  Maximize2,
  Flag,
  MoreHorizontal,
  ShieldBan,
  VolumeX,
  HeartHandshake,
  Send,
  Loader2,
  X
} from 'lucide-react';
import { THEME_PALETTES } from '../data/initialEchoes';
import { formatRelativeTime, formatNumber, formatDateTime } from '../utils/formatters';
import {
  blockUserInDb,
  muteUserInDb,
  sendSoulConnectionRequestInDb,
  respondToConnectionRequestInDb
} from '../utils/api';

const MESSAGE_PREVIEW_LIMIT = 260;

function getInitialConnState(echo) {
  const status =
    echo?.connectionStatus ||
    (echo?.isOwnEcho ? 'own' : echo?.canConnect === false ? 'unavailable' : 'none');
  return {
    status,
    requestId: echo?.connectionRequestId || null,
    token: echo?.connectionToken || null
  };
}

function EchoCard({
  echo,
  onLike,
  onOpenComments,
  onOpenShare,
  onOpenReport,
  onOpenConnection,
  isBookmarked,
  onToggleBookmark,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [copiedQuote, setCopiedQuote] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [heartAnim, setHeartAnim] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const [cardMenuOpen, setCardMenuOpen] = useState(false);
  const [connectBoxOpen, setConnectBoxOpen] = useState(false);
  const [connectNote, setConnectNote] = useState('');
  const [connActionLoading, setConnActionLoading] = useState(false);
  const [connState, setConnState] = useState(() => getInitialConnState(echo));

  useEffect(() => {
    setConnState(getInitialConnState(echo));
  }, [echo?.connectionStatus, echo?.connectionRequestId, echo?.connectionToken, echo?.isOwnEcho, echo?.canConnect]);

  const theme = THEME_PALETTES.find((t) => t.id === echo.themeId) || THEME_PALETTES[0];
  const fullMessage = echo.message || '';
  const isLongMessage = fullMessage.length > MESSAGE_PREVIEW_LIMIT;
  const displayedMessage =
    isLongMessage && !isExpanded
      ? `${fullMessage.slice(0, MESSAGE_PREVIEW_LIMIT).trimEnd()}…`
      : fullMessage;

  const handleHeartClick = () => {
    setHeartAnim(true);
    setTimeout(() => setHeartAnim(false), 600);
    onLike(echo.id);
  };

  const handleCopyQuote = () => {
    const textToCopy = `"${echo.message}" ${echo.name ? `— ${echo.name}` : ''} (#${echo.id} via ${t('brand.fullName')})`;
    navigator.clipboard.writeText(textToCopy);
    setCopiedQuote(true);
    onToast(t('card.toastQuoteCopied'));
    setTimeout(() => setCopiedQuote(false), 2000);
  };

  const handleSendConnect = async (customNote = '') => {
    if (connActionLoading || connState.status !== 'none') return;
    setConnActionLoading(true);
    try {
      const res = await sendSoulConnectionRequestInDb(echo.id, customNote.trim());
      if (res.success) {
        setConnState({ status: 'pending_sent', requestId: res.requestId || null, token: null });
        setConnectBoxOpen(false);
        setConnectNote('');
        onToast?.(t('card.toastConnectSent'));
        window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
      } else {
        if (res.status === 409) {
          setConnState((prev) => ({
            ...prev,
            status: res.error?.includes('already share') ? 'connected' : 'pending_sent'
          }));
        } else if (res.status === 403 || res.status === 429) {
          setConnState({ status: 'unavailable', requestId: null, token: null });
        }
        onToast?.(res.error || t('common.errorGeneric'));
      }
    } finally {
      setConnActionLoading(false);
    }
  };

  const handleRespondIncoming = async (decision) => {
    if (connActionLoading || !connState.requestId) return;
    setConnActionLoading(true);
    try {
      const res = await respondToConnectionRequestInDb(connState.requestId, decision);
      if (res.success) {
        if (decision === 'accept') {
          setConnState({ status: 'connected', requestId: null, token: res.connectionToken || null });
          onToast?.(t('card.toastConnectAccepted'));
        } else {
          setConnState({ status: 'unavailable', requestId: null, token: null });
          onToast?.(t('card.toastConnectDeclined'));
        }
        window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
      } else {
        onToast?.(res.error || t('common.errorGeneric'));
      }
    } finally {
      setConnActionLoading(false);
    }
  };

  const getCategoryTitle = (cat) => {
    if (cat === 'last-words') return t('categories.lastWordsShort');
    return t(`categories.${cat}`, { defaultValue: t('categories.defaultEcho') });
  };

  return (
    <>
      <article
        className={`echo-card ${cardMenuOpen ? 'menu-open' : ''}`}
        id={echo.id}
        style={{
          '--theme-color': theme.color,
          '--theme-secondary': theme.secondary,
          '--theme-bg': theme.bg,
          '--theme-border': theme.border,
          '--theme-glow': theme.glow
        }}
      >
        <div className="echo-card-top-glow" />

        {/* Card Header */}
        <div className="echo-card-header">
          <div className="header-left">
            <span className="echo-category-badge">
              {getCategoryTitle(echo.category)}
            </span>
            <span className="echo-id-pill">#{echo.id}</span>
          </div>

          <div className="header-right">
            <span className="echo-timestamp" title={formatDateTime(echo.timestamp, i18n.language)}>
              <Clock size={12} className="time-icon" />
              {formatRelativeTime(echo.timestamp, i18n.language)}
            </span>
            <button
              type="button"
              onClick={() => onToggleBookmark(echo.id)}
              className={`echo-bookmark-btn ${isBookmarked ? 'saved' : ''}`}
              title={isBookmarked ? t('card.bookmarkRemove') : t('card.bookmarkSave')}
              aria-label={isBookmarked ? t('card.bookmarkRemove') : t('card.bookmarkSave')}
            >
              <Bookmark size={16} fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        {/* Recipient Line */}
        {echo.name && (
          <div className="echo-recipient-row">
            <User size={13} className="recipient-icon" />
            <span className="echo-recipient-text">{echo.name}</span>
          </div>
        )}

        {/* Card Body / Message with Read More (UGC preserved verbatim!) */}
        <div className="echo-card-body">
          <Quote className="quote-mark" size={22} />
          <p className="echo-message-text">{displayedMessage}</p>
          {isLongMessage && (
            <button
              type="button"
              className="echo-read-more-btn"
              onClick={() => setIsExpanded((v) => !v)}
            >
              {isExpanded ? t('card.showLess') : t('card.readMore')}
            </button>
          )}
        </div>

        {/* Optional User Attached Image */}
        {echo.image && (
          <div className="echo-image-container" onClick={() => setImageModalOpen(true)}>
            <img
              src={echo.image}
              alt={t('card.enlargeImage')}
              className="echo-attached-img"
              loading="lazy"
              decoding="async"
            />
            <div className="image-zoom-overlay">
              <Maximize2 size={16} />
              <span>{t('card.enlargeImage')}</span>
            </div>
          </div>
        )}

        {/* Card Actions Footer: Felt · Replies · Connect · Share · More */}
        <div className="echo-card-footer">
          <div className="footer-left-actions">
            {/* ❤️ Felt */}
            <button
              type="button"
              onClick={handleHeartClick}
              className={`action-pill like-pill ${echo.liked ? 'felt' : ''} ${heartAnim ? 'heart-burst' : ''}`}
              title={echo.liked ? t('card.feltActive') : t('card.feltIdle')}
            >
              <Heart size={15} fill={echo.liked ? 'currentColor' : 'none'} />
              <span className="action-counter">{formatNumber(echo.likes || 0, i18n.language)}</span>
              <span className="action-label">{t('card.felt')}</span>
            </button>

            {/* 💬 Replies */}
            <button
              type="button"
              onClick={() => onOpenComments(echo)}
              className="action-pill comment-pill"
              title={t('card.repliesTitle')}
            >
              <MessageCircle size={15} />
              <span className="action-counter">{formatNumber((echo.comments && echo.comments.length) || 0, i18n.language)}</span>
              <span className="action-label">{t('card.replies')}</span>
            </button>

            {/* ♡ Connect & Connection Lifecycle States */}
            {connState.status === 'none' && (
              <button
                type="button"
                onClick={() => handleSendConnect('')}
                disabled={connActionLoading}
                className="action-pill connect-pill"
                title={t('card.connectTitle')}
                aria-label={t('card.connect')}
              >
                {connActionLoading ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <HeartHandshake size={15} />
                )}
                <span className="connect-label">{connActionLoading ? t('card.connectSending') : t('card.connect')}</span>
              </button>
            )}

            {connState.status === 'pending_sent' && (
              <button
                type="button"
                disabled
                className="action-pill connect-pill sent"
                title={t('card.requestSentTitle')}
                aria-label={t('card.requestSent')}
              >
                <Check size={14} />
                <span className="connect-label">{t('card.requestSent')}</span>
              </button>
            )}

            {connState.status === 'pending_received' && (
              <div className="connect-respond-group" role="group" aria-label={t('card.acceptTitle')}>
                <button
                  type="button"
                  disabled={connActionLoading}
                  onClick={() => handleRespondIncoming('accept')}
                  className="action-pill connect-pill accept"
                  title={t('card.acceptTitle')}
                >
                  {connActionLoading ? <Loader2 size={13} className="spin" /> : <Check size={14} />}
                  <span className="connect-label">{t('card.accept')}</span>
                </button>
                <button
                  type="button"
                  disabled={connActionLoading}
                  onClick={() => handleRespondIncoming('decline')}
                  className="action-pill connect-pill decline"
                  title={t('card.declineTitle')}
                  aria-label={t('card.decline')}
                >
                  <X size={14} />
                  <span className="connect-label">{t('card.decline')}</span>
                </button>
              </div>
            )}

            {connState.status === 'connected' && (
              <button
                type="button"
                onClick={() => onOpenConnection?.(connState.token)}
                className="action-pill connect-pill connected"
                title={t('card.connectedTitle')}
                aria-label={t('card.connected')}
              >
                <HeartHandshake size={15} />
                <span className="connect-label">{t('card.connected')}</span>
              </button>
            )}

            {connState.status === 'unavailable' && (
              <button
                type="button"
                disabled
                className="action-pill connect-pill unavailable"
                title={t('card.unavailableTitle')}
                aria-label={t('common.unavailable')}
              >
                <HeartHandshake size={14} />
                <span className="connect-label">{t('common.unavailable')}</span>
              </button>
            )}
          </div>

          <div className="footer-right-actions">
            {/* Share */}
            <button
              type="button"
              onClick={() => onOpenShare(echo)}
              className="action-pill share-pill"
              title={t('card.shareTitle')}
              aria-label={t('card.shareTitle')}
            >
              <Share2 size={15} />
              <span className="action-counter">{formatNumber(echo.shares || 0, i18n.language)}</span>
              <span className="action-label">{t('card.share')}</span>
            </button>

            {/* More Options Menu */}
            <div className="echo-detail-menu-wrap">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCardMenuOpen((o) => !o);
                }}
                className="action-icon-btn more-actions-btn"
                title={t('card.more')}
                aria-label={t('card.more')}
              >
                <MoreHorizontal size={16} />
              </button>
              {cardMenuOpen && (
                <div
                  className="safety-dropdown-menu"
                  onMouseLeave={() => setCardMenuOpen(false)}
                  onClick={(e) => e.stopPropagation()}
                >
                  {connState.status === 'none' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCardMenuOpen(false);
                        setConnectBoxOpen((v) => !v);
                      }}
                    >
                      <HeartHandshake size={14} />
                      <span>{t('card.connectWithNote')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCardMenuOpen(false);
                      handleCopyQuote();
                    }}
                  >
                    {copiedQuote ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{t('card.copyQuote')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardMenuOpen(false);
                      onOpenReport && onOpenReport(echo);
                    }}
                  >
                    <Flag size={14} />
                    <span>{t('card.reportEcho')}</span>
                  </button>
                  {!echo.isOwnEcho && echo.canBlockOrMute !== false && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          setCardMenuOpen(false);
                          const res = await muteUserInDb('echo', echo.id);
                          if (res.success) {
                            onToast?.(t('card.toastMuted'));
                            window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                          } else {
                            onToast?.(res.error || t('common.errorGeneric'));
                          }
                        }}
                      >
                        <VolumeX size={14} />
                        <span>{t('card.muteAuthor')}</span>
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={async () => {
                          setCardMenuOpen(false);
                          const res = await blockUserInDb('echo', echo.id);
                          if (res.success) {
                            setConnState({ status: 'unavailable', requestId: null, token: null });
                            onToast?.(t('card.toastBlocked'));
                            window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                          } else {
                            onToast?.(res.error || t('common.errorGeneric'));
                          }
                        }}
                      >
                        <ShieldBan size={14} />
                        <span>{t('card.blockAuthor')}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Optional Note Drawer (from More -> Connect with a Note) */}
        {connectBoxOpen && connState.status === 'none' && (
          <div className="echo-connect-drawer card-inline" onClick={(e) => e.stopPropagation()}>
            <p>{t('card.notePrompt')}</p>
            <div className="echo-connect-input-row">
              <input
                type="text"
                maxLength={280}
                value={connectNote}
                onChange={(e) => setConnectNote(e.target.value)}
                placeholder={t('card.notePlaceholder')}
              />
              <button
                type="button"
                className="myecho-btn-primary compact"
                disabled={connActionLoading}
                onClick={() => handleSendConnect(connectNote)}
              >
                {connActionLoading ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
                <span>{connActionLoading ? t('card.connectSending') : t('card.sendRequest')}</span>
              </button>
            </div>
          </div>
        )}
      </article>

      {/* Image Zoom Lightbox Modal */}
      {imageModalOpen && (
        <div className="image-modal-backdrop" onClick={() => setImageModalOpen(false)}>
          <div className="image-modal-content" onClick={(e) => e.stopPropagation()}>
            <img src={echo.image} alt="Enlarged attachment" className="image-modal-img" decoding="async" />
            <button type="button" className="image-modal-close" onClick={() => setImageModalOpen(false)}>
              &times;
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default React.memo(EchoCard);
