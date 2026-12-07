import React, { useState, useEffect, useCallback } from 'react';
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
  Loader2
} from 'lucide-react';
import SoulAvatar, { getMoodMeta } from './SoulAvatar';
import { SoulListSkeleton } from './SoulSkeletons';
import SafetyReportModal from './SafetyReportModal';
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

function formatRelativeTime(ts) {
  if (!ts) return '';
  const sec = Math.max(1, Math.floor((Date.now() - Number(ts)) / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

export default function SoulConnectionsPanel({
  initialConnectionToken = null,
  onToast,
  onConnectionsChanged,
  onOpenPublicProfile
}) {
  const [loading, setLoading] = useState(true);
  const [activeConnections, setActiveConnections] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [selectedToken, setSelectedToken] = useState(initialConnectionToken || null);

  useEffect(() => {
    if (initialConnectionToken) {
      setSelectedToken(initialConnectionToken);
    }
  }, [initialConnectionToken]);

  const [chatData, setChatData] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);

  const loadConnections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSoulConnectionsInDb();
      if (res.success) {
        const active = res.activeConnections || [];
        setActiveConnections(active);
        setIncomingRequests(res.incomingRequests || []);
        setOutgoingRequests(res.outgoingRequests || []);
        onConnectionsChanged?.(active.length, (res.incomingRequests || []).length);
      }
    } finally {
      setLoading(false);
    }
  }, [onConnectionsChanged]);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  const loadMessages = useCallback(async (token) => {
    if (!token) return;
    setChatLoading(true);
    try {
      const res = await fetchSoulConnectionMessagesInDb(token);
      if (res.success) {
        setChatData(res);
      } else {
        onToast?.(res.error || 'Could not open this conversation.');
        setSelectedToken(null);
      }
    } finally {
      setChatLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (selectedToken) {
      setConfirmDisconnect(false);
      loadMessages(selectedToken);
    } else {
      setChatData(null);
    }
  }, [selectedToken, loadMessages]);

  const handleRespond = async (requestId, decision) => {
    const res = await respondToConnectionRequestInDb(requestId, decision);
    if (!res.success) {
      onToast?.(res.error || 'Could not update request.');
      return;
    }
    onToast?.(decision === 'accept' ? 'Soul Connection accepted.' : 'Connection request declined.');
    window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
    await loadConnections();
    if (decision === 'accept' && res.connectionToken) {
      setSelectedToken(res.connectionToken);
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
        onToast?.(res.error || 'Message could not be delivered.');
        return;
      }
      setMessageInput('');
      setChatData((prev) =>
        prev ? { ...prev, messages: [...(prev.messages || []), res.message] } : prev
      );
      loadConnections();
    } finally {
      setSendingMessage(false);
    }
  };

  const handleDeleteMsg = async (msgId) => {
    if (!selectedToken) return;
    const res = await deleteSoulMessageInDb(selectedToken, msgId);
    if (res.success) {
      setChatData((prev) =>
        prev ? { ...prev, messages: (prev.messages || []).filter((m) => m.id !== msgId) } : prev
      );
      onToast?.('Message removed.');
    }
  };

  const handleDisconnect = async () => {
    if (!selectedToken) return;
    const res = await disconnectSoulConnectionInDb(selectedToken);
    if (res.success) {
      onToast?.('Soul Connection gently ended.');
      setSelectedToken(null);
      setConfirmDisconnect(false);
      window.dispatchEvent(new CustomEvent('echoes:connections-updated'));
      await loadConnections();
    } else {
      onToast?.(res.error || 'Could not disconnect.');
    }
  };

  const handleSafetyAction = async (kind) => {
    if (!selectedToken) return;
    if (kind === 'block') {
      const res = await blockUserInDb('connection', selectedToken);
      if (res.success) {
        onToast?.('Soul blocked safely. This connection has been closed.');
        setSelectedToken(null);
        window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
        await loadConnections();
      } else {
        onToast?.(res.error || 'Could not block.');
      }
    } else if (kind === 'mute') {
      const res = await muteUserInDb('connection', selectedToken);
      if (res.success) {
        onToast?.('Soul muted from your feed and notifications.');
      } else {
        onToast?.(res.error || 'Could not mute.');
      }
    }
  };

  if (loading) {
    return <SoulListSkeleton count={4} />;
  }

  // Active Chat Thread View
  if (selectedToken) {
    const partner = chatData?.partner || activeConnections.find((c) => c.token === selectedToken)?.partner;
    const moodMeta = getMoodMeta(partner?.mood);

    return (
      <div className="soul-chat-view">
        <div className="soul-chat-header">
          <div className="soul-chat-header-left">
            <button
              type="button"
              className="myecho-topbar-icon-btn"
              onClick={() => setSelectedToken(null)}
              aria-label="Back to Soul Connections"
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
                  <strong>{partner.displayName || 'Stranger'}</strong>
                  <span>@{partner.username} · {moodMeta.emoji} {moodMeta.label}</span>
                </div>
              </div>
            )}
          </div>

          <div className="soul-chat-actions">
            <button
              type="button"
              className="soul-chat-action-pill"
              onClick={() => handleSafetyAction('mute')}
              title="Mute notifications and posts from this soul"
            >
              <VolumeX size={14} />
            </button>
            <button
              type="button"
              className="soul-chat-action-pill danger"
              onClick={() => handleSafetyAction('block')}
              title="Block this soul"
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
                title="Report connection"
              >
                <Flag size={14} />
              </button>
            )}
            <button
              type="button"
              className="soul-chat-action-pill"
              onClick={() => setConfirmDisconnect((v) => !v)}
              title="Disconnect"
            >
              <UserMinus size={14} />
            </button>
          </div>
        </div>

        {confirmDisconnect && (
          <div className="soul-chat-confirm-bar">
            <span>End this Soul Connection? Both histories will close quietly.</span>
            <div>
              <button type="button" className="myecho-btn-ghost" onClick={() => setConfirmDisconnect(false)}>
                Keep
              </button>
              <button type="button" className="myecho-btn-danger-solid" onClick={handleDisconnect}>
                Disconnect
              </button>
            </div>
          </div>
        )}

        <div className="soul-chat-messages">
          {chatLoading ? (
            <SoulListSkeleton count={3} />
          ) : (chatData?.messages || []).length === 0 ? (
            <div className="soul-chat-empty">
              <MessageCircleHeart size={32} style={{ color: '#FF704F' }} />
              <p>A quiet space for two strangers who felt the same Echo.</p>
              <span>Say something gentle to begin.</span>
            </div>
          ) : (
            (chatData?.messages || []).map((msg) => (
              <div key={msg.id} className={`soul-msg-row ${msg.isOwn ? 'own' : 'partner'}`}>
                <div className={`soul-msg-bubble ${msg.isOwn ? 'own' : 'partner'}`}>
                  <p>{msg.text}</p>
                  <div className="soul-msg-meta">
                    <span>{formatRelativeTime(msg.createdAt)}</span>
                    {msg.isOwn && (
                      <button
                        type="button"
                        className="soul-msg-delete-btn"
                        onClick={() => handleDeleteMsg(msg.id)}
                        title="Delete your message"
                        aria-label="Delete message"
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
              placeholder="Write something supportive and kind..."
            />
            <button type="submit" className="myecho-btn-primary" disabled={!messageInput.trim() || sendingMessage}>
              {sendingMessage ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
              <span>Send</span>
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

  return (
    <div className="soul-connections-panel">
      {/* Incoming Requests */}
      {incomingRequests.length > 0 && (
        <div className="soul-conn-section">
          <h4 className="soul-conn-section-title">
            <Sparkles size={15} style={{ color: '#FF704F' }} />
            <span>Incoming Soul Requests ({incomingRequests.length})</span>
          </h4>
          <div className="soul-conn-list">
            {incomingRequests.map((req) => (
              <div key={req.id} className="soul-conn-card request">
                <div className="soul-conn-card-left">
                  <SoulAvatar
                    themeId={req.sender?.avatarTheme}
                    patternId={req.sender?.avatarPattern}
                    accent={req.sender?.avatarAccent}
                    size="sm"
                  />
                  <div>
                    <div className="soul-conn-name">
                      <strong>{req.sender?.displayName || 'Stranger'}</strong>
                      <span>@{req.sender?.username}</span>
                    </div>
                    {req.echoTitle && (
                      <p className="soul-conn-origin">Connected via: “{req.echoTitle}”</p>
                    )}
                    {req.introMessage && <p className="soul-conn-intro">“{req.introMessage}”</p>}
                    <span className="soul-conn-time">{formatRelativeTime(req.createdAt)}</span>
                  </div>
                </div>
                <div className="soul-conn-req-actions">
                  <button
                    type="button"
                    className="myecho-btn-primary"
                    onClick={() => handleRespond(req.id, 'accept')}
                  >
                    <Check size={14} />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    className="myecho-btn-ghost"
                    onClick={() => handleRespond(req.id, 'decline')}
                  >
                    <X size={14} />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Soul Connections */}
      <div className="soul-conn-section">
        <h4 className="soul-conn-section-title">
          <HeartHandshake size={16} style={{ color: '#FF704F' }} />
          <span>My Soul Connections ({activeConnections.length})</span>
        </h4>

        {activeConnections.length === 0 ? (
          <div className="myecho-empty-panel">
            <div className="myecho-empty-icon">
              <HeartHandshake size={26} />
            </div>
            <h4>No mutual Soul Connections yet</h4>
            <p>
              When an Echo truly speaks to your heart, open its detail view and choose{' '}
              <strong>Connect Through This Echo</strong> to invite an anonymous conversation.
            </p>
          </div>
        ) : (
          <div className="soul-conn-list">
            {activeConnections.map((conn) => {
              const mood = getMoodMeta(conn.partner?.mood);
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
                        <strong>{conn.partner?.displayName || 'Stranger'}</strong>
                        <span>@{conn.partner?.username} · {mood.emoji}</span>
                      </div>
                      <p className="soul-conn-preview">
                        {conn.lastMessagePreview || (conn.originEchoTitle ? `Bonded via “${conn.originEchoTitle}”` : 'Tap to share a supportive word')}
                      </p>
                    </div>
                  </div>
                  <div className="soul-conn-right">
                    <span className="soul-conn-time">{formatRelativeTime(conn.updatedAt)}</span>
                    <span className="soul-conn-open-pill">Open Chat</span>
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
            <span>Awaiting Response ({outgoingRequests.length})</span>
          </h4>
          <div className="soul-conn-list">
            {outgoingRequests.map((req) => (
              <div key={req.id} className="soul-conn-card outgoing">
                <div className="soul-conn-card-left">
                  <SoulAvatar
                    themeId={req.recipient?.avatarTheme}
                    patternId={req.recipient?.avatarPattern}
                    accent={req.recipient?.avatarAccent}
                    size="sm"
                  />
                  <div>
                    <div className="soul-conn-name">
                      <strong>{req.recipient?.displayName || 'Stranger'}</strong>
                      <span>@{req.recipient?.username}</span>
                    </div>
                    {req.echoTitle && <p className="soul-conn-origin">From: “{req.echoTitle}”</p>}
                  </div>
                </div>
                <span className="soul-conn-pending-tag">Pending</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
