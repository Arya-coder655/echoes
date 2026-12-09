import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  HeartHandshake,
  Send,
  Trash2,
  ShieldBan,
  VolumeX,
  Flag,
  UserMinus,
  Check,
  X,
  MessageCircleHeart,
  Clock,
  ArrowLeft,
  Sparkles,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Compass
} from 'lucide-react';
import SoulAvatar, { getMoodMeta } from './SoulAvatar';
import { SoulListSkeleton } from './SoulSkeletons';
import SafetyReportModal from './SafetyReportModal';
import { formatRelativeTime, formatDateShort, formatNumber } from '../utils/formatters';
import {
  fetchSoulConnectionsInDb,
  respondToConnectionRequestInDb,
  fetchSoulConnectionMessagesInDb,
  sendSoulMessageInDb,
  deleteSoulMessageInDb,
  disconnectSoulConnectionInDb,
  blockUserInDb,
  muteUserInDb
} from '../utils/api';

const QUICK_EMOJIS = ['🤍', '🫂', '✨', '🌙', '🙏', '❤️', '🌿', '🕊️'];

export default function SoulConnectionsPanel({
  initialConnectionToken = null,
  onToast,
  onConnectionsChanged,
  onOpenPublicProfile,
  onDiscoverEchoes
}) {
  const { t, i18n } = useTranslation();
  // Explicit state machine: 'initial' | 'loading' | 'success' | 'empty' | 'error'
  const [status, setStatus] = useState('initial');
  const [errorMessage, setErrorMessage] = useState('');
  const [activeConnections, setActiveConnections] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [selectedToken, setSelectedToken] = useState(initialConnectionToken || null);
  const [respondingId, setRespondingId] = useState(null);

  // Conversation view state
  const [chatStatus, setChatStatus] = useState('initial'); // 'initial' | 'loading' | 'success' | 'error'
  const [chatError, setChatError] = useState('');
  const [chatData, setChatData] = useState(null);
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);

  // Refs prevent unstable inline parent callbacks from triggering infinite useEffect loops
  const onToastRef = useRef(onToast);
  const onConnectionsChangedRef = useRef(onConnectionsChanged);
  onToastRef.current = onToast;
  onConnectionsChangedRef.current = onConnectionsChanged;

  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const loadAbortRef = useRef(null);
  const chatSeqRef = useRef(0);
  const chatAbortRef = useRef(null);
  const isFetchingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadAbortRef.current?.abort();
      chatAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (initialConnectionToken) {
      setSelectedToken(initialConnectionToken);
    }
  }, [initialConnectionToken]);

  const loadConnections = useCallback(async ({ silent = false } = {}) => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = ++loadSeqRef.current;
    isFetchingRef.current = true;

    if (!silent) {
      setStatus('loading');
      setErrorMessage('');
    }

    try {
      const res = await fetchSoulConnectionsInDb({ signal: controller.signal, timeoutMs: 15000 });
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      if (res?.aborted) return;

      if (!res || !res.success || !Array.isArray(res.activeConnections)) {
        setStatus('error');
        setErrorMessage(res?.error || 'Could not load your Soul Connections right now.');
        return;
      }

      const active = res.activeConnections;
      const incoming = Array.isArray(res.incomingRequests) ? res.incomingRequests : [];
      const outgoing = Array.isArray(res.outgoingRequests) ? res.outgoingRequests : [];

      setActiveConnections(active);
      setIncomingRequests(incoming);
      setOutgoingRequests(outgoing);
      setErrorMessage('');
      setStatus(active.length === 0 && incoming.length === 0 && outgoing.length === 0 ? 'empty' : 'success');

      onConnectionsChangedRef.current?.(active.length, incoming.length);
    } catch (err) {
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setStatus('error');
      setErrorMessage(err?.message || 'Unable to reach Echoes right now.');
    } finally {
      if (seq === loadSeqRef.current) {
        isFetchingRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  // Lightweight visibility & event-driven sync (never polling)
  useEffect(() => {
    const handleSync = () => {
      if (!isFetchingRef.current) {
        loadConnections({ silent: true });
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !isFetchingRef.current) {
        loadConnections({ silent: true });
      }
    };
    window.addEventListener('echoes:connections-updated', handleSync);
    window.addEventListener('echoes:safety-updated', handleSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('echoes:connections-updated', handleSync);
      window.removeEventListener('echoes:safety-updated', handleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadConnections]);

  const loadMessages = useCallback(async (token) => {
    if (!token) return;
    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;
    const seq = ++chatSeqRef.current;

    setChatStatus('loading');
    setChatError('');

    try {
      const res = await fetchSoulConnectionMessagesInDb(token, { signal: controller.signal, timeoutMs: 15000 });
      if (!mountedRef.current || seq !== chatSeqRef.current) return;
      if (res?.aborted) return;

      if (res && res.success && Array.isArray(res.messages)) {
        setChatData(res);
        setChatStatus('success');
      } else {
        setChatStatus('error');
        setChatError(res?.error || 'Could not open this conversation.');
      }
    } catch (err) {
      if (!mountedRef.current || seq !== chatSeqRef.current) return;
      setChatStatus('error');
      setChatError(err?.message || 'Could not load conversation.');
    }
  }, []);

  useEffect(() => {
    if (selectedToken) {
      setConfirmDisconnect(false);
      loadMessages(selectedToken);
    } else {
      setChatData(null);
      setChatStatus('initial');
      setChatError('');
    }
  }, [selectedToken, loadMessages]);

  const handleRespond = async (requestId, decision) => {
    if (!requestId || respondingId) return;
    setRespondingId(requestId);
    try {
      const res = await respondToConnectionRequestInDb(requestId, decision);
      if (!res.success) {
        onToastRef.current?.(res.error || 'Could not update request.');
        return;
      }
      onToastRef.current?.(decision === 'accept' ? t('connections.toastAccepted') : t('connections.toastDeclined'));
      window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
      await loadConnections({ silent: true });
      if (decision === 'accept' && res.connectionToken) {
        setSelectedToken(res.connectionToken);
      }
    } finally {
      if (mountedRef.current) setRespondingId(null);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const clean = messageInput.trim();
    if (!clean || !selectedToken || sendingMessage) return;
    setSendingMessage(true);
    try {
      const res = await sendSoulMessageInDb(selectedToken, clean);
      if (!res.success) {
        onToastRef.current?.(res.error || 'Message could not be delivered.');
        return;
      }
      setMessageInput('');
      setChatData((prev) =>
        prev ? { ...prev, messages: [...(prev.messages || []), res.message] } : prev
      );
      loadConnections({ silent: true });
    } finally {
      if (mountedRef.current) setSendingMessage(false);
    }
  };

  const handleDeleteMsg = async (msgId) => {
    if (!selectedToken) return;
    const res = await deleteSoulMessageInDb(selectedToken, msgId);
    if (res.success) {
      setChatData((prev) =>
        prev ? { ...prev, messages: (prev.messages || []).filter((m) => m.id !== msgId) } : prev
      );
      onToastRef.current?.('Message removed.');
    }
  };

  const handleDisconnect = async () => {
    if (!selectedToken) return;
    const res = await disconnectSoulConnectionInDb(selectedToken);
    if (res.success) {
      onToastRef.current?.(t('connections.toastDisconnected'));
      setSelectedToken(null);
      setConfirmDisconnect(false);
      window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
      await loadConnections();
    } else {
      onToastRef.current?.(res.error || t('common.errorGeneric'));
    }
  };

  const handleSafetyAction = async (kind) => {
    if (!selectedToken) return;
    if (kind === 'block') {
      const res = await blockUserInDb('connection', selectedToken);
      if (res.success) {
        onToastRef.current?.(t('card.toastBlocked'));
        setSelectedToken(null);
        window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
        await loadConnections();
      } else {
        onToastRef.current?.(res.error || t('common.errorGeneric'));
      }
    } else if (kind === 'mute') {
      const res = await muteUserInDb('connection', selectedToken);
      if (res.success) {
        onToastRef.current?.(t('card.toastMuted'));
      } else {
        onToastRef.current?.(res.error || t('common.errorGeneric'));
      }
    }
  };

  // Active Chat Thread View
  if (selectedToken) {
    const listMatch = activeConnections.find((c) => c.token === selectedToken);
    const partner = chatData?.partner || listMatch?.partner;
    const moodMeta = getMoodMeta(partner?.mood);

    return (
      <div className="soul-chat-view">
        <div className="soul-chat-header">
          <div className="soul-chat-header-left">
            <button
              type="button"
              className="myecho-topbar-icon-btn"
              onClick={() => setSelectedToken(null)}
              aria-label={t('connections.backToList')}
            >
              <ArrowLeft size={16} />
            </button>
            {partner && (
              <div
                className="soul-chat-partner-btn"
                onClick={() => partner.username && onOpenPublicProfile?.(partner.username)}
                role="button"
                tabIndex={0}
              >
                <SoulAvatar
                  themeId={partner.avatarTheme}
                  patternId={partner.avatarPattern}
                  accent={partner.avatarAccent}
                  size="sm"
                />
                <div className="soul-chat-partner-meta">
                  <strong>{partner.displayName || t('common.stranger')}</strong>
                  <span>{partner.username ? `@${partner.username} · ` : ''}{moodMeta.emoji} {t(`moods.${moodMeta.label}.name`, { defaultValue: moodMeta.label })}</span>
                </div>
              </div>
            )}
          </div>

          <div className="soul-chat-actions">
            <button
              type="button"
              className="soul-chat-action-pill"
              onClick={() => handleSafetyAction('mute')}
              title={t('publicProfile.muteSoul')}
            >
              <VolumeX size={14} />
            </button>
            <button
              type="button"
              className="soul-chat-action-pill danger"
              onClick={() => handleSafetyAction('block')}
              title={t('publicProfile.blockSoul')}
            >
              <ShieldBan size={14} />
            </button>
            {partner?.username && (
              <button
                type="button"
                className="soul-chat-action-pill"
                onClick={() =>
                  setReportTarget({
                    type: 'connection',
                    id: partner.username,
                    label: `@${partner.username}`
                  })
                }
                title={t('publicProfile.reportProfile')}
              >
                <Flag size={14} />
              </button>
            )}
            <button
              type="button"
              className="soul-chat-action-pill"
              onClick={() => setConfirmDisconnect((v) => !v)}
              title={t('connections.disconnectBtn')}
            >
              <UserMinus size={14} />
            </button>
          </div>
        </div>

        {confirmDisconnect && (
          <div className="soul-chat-confirm-bar">
            <span>{t('connections.disconnectTitle')}</span>
            <div>
              <button type="button" className="myecho-btn-ghost" onClick={() => setConfirmDisconnect(false)}>
                {t('common.keep')}
              </button>
              <button type="button" className="myecho-btn-danger-solid" onClick={handleDisconnect}>
                {t('connections.disconnectBtn')}
              </button>
            </div>
          </div>
        )}

        <div className="soul-chat-messages">
          {chatStatus === 'loading' || chatStatus === 'initial' ? (
            <SoulListSkeleton count={3} />
          ) : chatStatus === 'error' ? (
            <div className="soul-conn-error-state">
              <AlertTriangle size={26} style={{ color: '#FF704F' }} />
              <h4>{t('connections.chatErrorTitle')}</h4>
              <p>{chatError}</p>
              <div className="soul-conn-error-actions">
                <button type="button" className="myecho-btn-primary compact" onClick={() => loadMessages(selectedToken)}>
                  <RefreshCw size={14} />
                  <span>{t('common.retry')}</span>
                </button>
                <button type="button" className="myecho-btn-ghost compact" onClick={() => setSelectedToken(null)}>
                  {t('connections.backToList')}
                </button>
              </div>
            </div>
          ) : (chatData?.messages || []).length === 0 ? (
            <div className="soul-chat-empty">
              <MessageCircleHeart size={32} style={{ color: '#FF704F' }} />
              <p>{t('connections.chatEmptyTitle')}</p>
              <span>{t('connections.chatEmptySub')}</span>
            </div>
          ) : (
            (chatData?.messages || []).map((msg) => (
              <div key={msg.id} className={`soul-msg-row ${msg.isOwn ? 'own' : 'partner'}`}>
                <div className={`soul-msg-bubble ${msg.isOwn ? 'own' : 'partner'}`}>
                  <p>{msg.text}</p>
                  <div className="soul-msg-meta">
                    <span>{formatRelativeTime(msg.createdAt, i18n.language)}</span>
                    {msg.isOwn && (
                      <button
                        type="button"
                        className="soul-msg-delete-btn"
                        onClick={() => handleDeleteMsg(msg.id)}
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <form className="soul-chat-composer" onSubmit={handleSendMessage}>
          <div className="soul-chat-emoji-bar">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                className="soul-emoji-chip"
                onClick={() => setMessageInput((prev) => `${prev}${em}`)}
              >
                {em}
              </button>
            ))}
          </div>
          <div className="soul-chat-input-row">
            <input
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              maxLength={1000}
              placeholder={t('connections.messagePlaceholder')}
            />
            <button type="submit" className="myecho-btn-primary" disabled={!messageInput.trim() || sendingMessage || chatStatus === 'error'}>
              {sendingMessage ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
              <span>{t('common.submit')}</span>
            </button>
          </div>
        </form>

        <SafetyReportModal
          isOpen={Boolean(reportTarget)}
          targetType={reportTarget?.type || 'connection'}
          targetId={reportTarget?.id}
          targetLabel={reportTarget?.label}
          onClose={() => setReportTarget(null)}
          onToast={onToast}
        />
      </div>
    );
  }

  // 1 & 2. Loading State
  if (status === 'initial' || status === 'loading') {
    return <SoulListSkeleton count={4} />;
  }

  // 5. Error State (never impersonates empty state)
  if (status === 'error') {
    return (
      <div className="soul-conn-error-state" role="alert">
        <div className="myecho-empty-icon">
          <AlertTriangle size={26} style={{ color: '#FF704F' }} />
        </div>
        <h4>{t('connections.errorTitle')}</h4>
        <p>{errorMessage || t('connections.errorFallback')}</p>
        <button type="button" className="myecho-btn-primary" onClick={() => loadConnections()}>
          <RefreshCw size={15} />
          <span>{t('common.retry')}</span>
        </button>
      </div>
    );
  }

  // 4. Empty State (API succeeded with 0 active, 0 incoming, 0 outgoing)
  if (status === 'empty') {
    return (
      <div className="myecho-empty-panel soul-conn-empty-state">
        <div className="myecho-empty-icon">
          <HeartHandshake size={28} />
        </div>
        <h4>{t('connections.emptyAllTitle')}</h4>
        <p>{t('connections.emptyAllDesc')}</p>
        <button
          type="button"
          className="myecho-btn-primary"
          onClick={() => onDiscoverEchoes?.()}
        >
          <Compass size={15} />
          <span>{t('connections.discoverEchoes')}</span>
        </button>
      </div>
    );
  }

  // 3. Success State
  return (
    <div className="soul-connections-panel">
      {/* Incoming Requests */}
      {incomingRequests.length > 0 && (
        <div className="soul-conn-section">
          <h4 className="soul-conn-section-title">
            <Sparkles size={15} style={{ color: '#FF704F' }} />
            <span>{t('connections.incomingTitle', { count: formatNumber(incomingRequests.length, i18n.language) })}</span>
          </h4>
          <div className="soul-conn-list">
            {incomingRequests.map((req) => {
              const reqKey = req.requestId || req.id;
              const actor = req.partner || req.sender;
              const echoContext = req.originEchoSnippet || req.originEchoTitle || req.echoTitle;
              const busy = respondingId === reqKey;
              return (
                <div key={reqKey} className="soul-conn-card request">
                  <div className="soul-conn-card-left">
                    <SoulAvatar
                      themeId={actor?.avatarTheme}
                      patternId={actor?.avatarPattern}
                      accent={actor?.avatarAccent}
                      size="sm"
                    />
                    <div>
                      <div className="soul-conn-name">
                        <strong>{actor?.displayName || t('common.stranger')}</strong>
                        {actor?.username && <span>@{actor.username}</span>}
                      </div>
                      {echoContext && (
                        <p className="soul-conn-origin">{t('connections.connectedVia', { text: echoContext })}</p>
                      )}
                      {req.introMessage && <p className="soul-conn-intro">“{req.introMessage}”</p>}
                      <span className="soul-conn-time">{formatRelativeTime(req.createdAt, i18n.language)}</span>
                    </div>
                  </div>
                  <div className="soul-conn-req-actions">
                    <button
                      type="button"
                      className="myecho-btn-primary"
                      disabled={Boolean(respondingId)}
                      onClick={() => handleRespond(reqKey, 'accept')}
                    >
                      {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                      <span>{t('card.accept')}</span>
                    </button>
                    <button
                      type="button"
                      className="myecho-btn-ghost"
                      disabled={Boolean(respondingId)}
                      onClick={() => handleRespond(reqKey, 'decline')}
                    >
                      <X size={14} />
                      <span>{t('card.decline')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Soul Connections */}
      <div className="soul-conn-section">
        <h4 className="soul-conn-section-title">
          <HeartHandshake size={16} style={{ color: '#FF704F' }} />
          <span>{t('connections.myConnectionsTitle', { count: formatNumber(activeConnections.length, i18n.language) })}</span>
        </h4>

        {activeConnections.length === 0 ? (
          <div className="myecho-empty-panel soul-conn-empty-state compact">
            <h4>{t('connections.emptyAcceptedTitle')}</h4>
            <p>{t('connections.emptyAcceptedDesc')}</p>
          </div>
        ) : (
          <div className="soul-conn-list">
            {activeConnections.map((conn) => {
              const mood = getMoodMeta(conn.partner?.mood);
              const previewText =
                conn.lastMessage?.text ||
                conn.lastMessagePreview ||
                (conn.originEchoSnippet || conn.originEchoTitle
                  ? t('connections.bondedVia', { text: conn.originEchoSnippet || conn.originEchoTitle })
                  : t('connections.tapToShare'));
              const connectedDate = conn.createdAt ? formatDateShort(conn.createdAt, i18n.language) : '';

              return (
                <button
                  key={conn.token}
                  type="button"
                  className="soul-conn-card active-conn"
                  onClick={() => setSelectedToken(conn.token)}
                >
                  <div className="soul-conn-card-left">
                    <SoulAvatar
                      themeId={conn.partner?.avatarTheme}
                      patternId={conn.partner?.avatarPattern}
                      accent={conn.partner?.avatarAccent}
                      size="sm"
                    />
                    <div className="soul-conn-meta">
                      <div className="soul-conn-name">
                        <strong>{conn.partner?.displayName || t('common.stranger')}</strong>
                        <span>
                          {conn.partner?.username ? `@${conn.partner.username} · ` : ''}
                          {mood.emoji}
                        </span>
                      </div>
                      <p className="soul-conn-preview">{previewText}</p>
                      {connectedDate && (
                        <span className="soul-conn-date">{t('connections.connectedDate', { date: connectedDate })}</span>
                      )}
                    </div>
                  </div>
                  <div className="soul-conn-right">
                    <span className="soul-conn-time">
                      {formatRelativeTime(conn.lastMessage?.createdAt || conn.updatedAt || conn.createdAt, i18n.language)}
                    </span>
                    <span className="soul-conn-open-pill">{t('connections.openConversation')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Outgoing Pending */}
      {outgoingRequests.length > 0 && (
        <div className="soul-conn-section">
          <h4 className="soul-conn-section-title muted">
            <Clock size={14} />
            <span>{t('connections.outgoingTitle', { count: formatNumber(outgoingRequests.length, i18n.language) })}</span>
          </h4>
          <div className="soul-conn-list">
            {outgoingRequests.map((req) => {
              const reqKey = req.requestId || req.id;
              const target = req.partner || req.recipient;
              const echoContext = req.originEchoSnippet || req.originEchoTitle || req.echoTitle;
              return (
                <div key={reqKey} className="soul-conn-card outgoing">
                  <div className="soul-conn-card-left">
                    <SoulAvatar
                      themeId={target?.avatarTheme}
                      patternId={target?.avatarPattern}
                      accent={target?.avatarAccent}
                      size="sm"
                    />
                    <div>
                      <div className="soul-conn-name">
                        <strong>{target?.displayName || t('common.stranger')}</strong>
                        {target?.username && <span>@{target.username}</span>}
                      </div>
                      {echoContext && <p className="soul-conn-origin">{t('connections.connectedVia', { text: echoContext })}</p>}
                    </div>
                  </div>
                  <span className="soul-conn-pending-tag">{t('connections.pendingBadge')}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
