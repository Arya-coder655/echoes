import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Send,
  MessageCircle,
  Heart,
  User,
  CornerDownRight,
  Smile,
  Image as ImageIcon,
  Share2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Flag,
  Flame,
  ArrowLeft,
  Loader2,
  MoreHorizontal,
  Trash2,
  ShieldBan,
  VolumeX
} from 'lucide-react';
import EmojiGifPicker from './EmojiGifPicker';
import CommentShareModal from './CommentShareModal';
import CommentReportModal from './CommentReportModal';
import { formatRelativeTime, formatNumber } from '../utils/formatters';
import {
  addCommentInDb,
  toggleCommentReactionInDb,
  deleteCommentInDb,
  reportCommentInDb,
  fetchCommentsForEcho,
  getAnonymousIdentity,
  blockUserInDb,
  muteUserInDb
} from '../utils/api';

export const EMOTIONAL_REACTIONS = [
  { id: 'heart', emoji: '❤️', label: 'Heart', desc: 'This touched me' },
  { id: 'hug', emoji: '🫂', label: 'Hug', desc: 'Sending comfort' },
  { id: 'moved', emoji: '🥺', label: 'Moved', desc: 'I felt this' },
  { id: 'hope', emoji: '✨', label: 'Hope', desc: 'I wish you healing' },
  { id: 'peace', emoji: '🤍', label: 'Peace', desc: 'Sending warmth' },
  { id: 'powerful', emoji: '🔥', label: 'Powerful', desc: 'These words matter' },
  { id: 'gratitude', emoji: '🙏', label: 'Gratitude', desc: 'Thank you for sharing' }
];

const QUICK_WARMTH_PILLS = [
  { text: "You're not alone.", emoji: '🫂' },
  { text: 'Sending you a warm hug.', emoji: '✨' },
  { text: 'I hope tomorrow feels lighter.', emoji: '🤍' },
  { text: 'Your words matter to someone.', emoji: '🔥' },
  { text: 'Someone hears you right now.', emoji: '🕯️' }
];

const CRISIS_KEYWORDS = [
  'kill myself', 'suicide', 'end my life', 'want to die',
  'hurt myself', 'self harm', 'hang myself', 'no reason to live'
];

/**
 * Organizes comments into tree hierarchy with collapse states and depth tracking.
 */
function buildCommentTree(comments) {
  if (!comments || !Array.isArray(comments)) return [];

  const map = new Map();
  const roots = [];

  const normalized = comments.map((c) => ({
    ...c,
    id: String(c.id || c.time),
    parentId: c.parentId || c.parent_id || null,
    reactionsCount: Number(c.reactionsCount || c.likes || 0),
    reactionBreakdown: c.reactionBreakdown || {},
    userReaction: c.userReaction || null,
    isWarmth: Boolean(c.isWarmth),
    isDeleted: Boolean(c.isDeleted || c.is_deleted),
    isOwn: Boolean(c.isOwn),
    authorId: c.authorId || c.author_id || null,
    gifUrl: c.gifUrl || c.gif_url || null,
    replies: []
  }));

  normalized.forEach((c) => map.set(c.id, c));

  normalized.forEach((c) => {
    if (c.parentId && map.has(String(c.parentId))) {
      map.get(String(c.parentId)).replies.push(c);
    } else {
      roots.push(c);
    }
  });

  return roots;
}

export default function CommentsDrawer({ isOpen, echo, onClose, onAddComment, onToast, onCommentDeleted }) {
  const { t, i18n } = useTranslation();
  const [commentsList, setCommentsList] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState(null); // { id, text, author }
  const [attachedGif, setAttachedGif] = useState(null);
  const [sortBy, setSortBy] = useState('relevance'); // 'relevance' | 'newest' | 'oldest' | 'loved'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState('emoji');
  const [activeReactionMenuId, setActiveReactionMenuId] = useState(null);
  const [activeOptionsMenuId, setActiveOptionsMenuId] = useState(null);
  const [confirmDeleteComment, setConfirmDeleteComment] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [collapsedThreads, setCollapsedThreads] = useState(new Set());
  const [focusedThreadRootId, setFocusedThreadRootId] = useState(null);
  const [shareModalComment, setShareModalComment] = useState(null);
  const [reportModalComment, setReportModalComment] = useState(null);
  const [highlightedCommentId, setHighlightedCommentId] = useState(null);
  const [burstCommentId, setBurstCommentId] = useState(null);

  const [authoredCommentIds, setAuthoredCommentIds] = useState(() => {
    try {
      const raw = localStorage.getItem('echoes_my_authored_comments');
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  });

  const markCommentAuthored = (id) => {
    setAuthoredCommentIds((prev) => {
      const next = new Set(prev);
      next.add(String(id));
      try {
        localStorage.setItem('echoes_my_authored_comments', JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  const inputRef = useRef(null);
  const drawerListRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const submitLockRef = useRef(false);
  const pendingRequestRef = useRef({ signature: null, requestId: null });
  const fetchSeqRef = useRef(0);

  // Re-fetch comments with server authentication and sorting (ignores stale in-flight responses)
  const refreshComments = useCallback(async () => {
    if (!echo?.id) return;
    const seq = ++fetchSeqRef.current;
    try {
      const res = await fetchCommentsForEcho(echo.id, sortBy);
      if (seq !== fetchSeqRef.current) return;
      if (res && res.data) {
        setCommentsList(res.data);
      }
    } catch (err) {
      console.warn('Could not refresh reflections:', err);
    }
  }, [echo?.id, sortBy]);

  useEffect(() => {
    if (isOpen && echo?.id) {
      refreshComments();
    }
  }, [isOpen, echo?.id, sortBy, refreshComments]);

  // Seed comments when switching Echoes and reset pending idempotency key on Echo change
  const prevEchoIdRef = useRef(null);
  useEffect(() => {
    const nextEchoId = echo?.id || null;
    if (prevEchoIdRef.current !== nextEchoId) {
      prevEchoIdRef.current = nextEchoId;
      pendingRequestRef.current = { signature: null, requestId: null };
      setCommentsList(echo?.comments || []);
    }
  }, [echo]);

  // Deep Link Handling: Check URL for target comment
  useEffect(() => {
    if (!isOpen || !echo) return;

    if (typeof window !== 'undefined' && window.location.hash) {
      const match = window.location.hash.match(/comment=([^&]+)/);
      if (match && match[1]) {
        const targetId = decodeURIComponent(match[1]);
        setHighlightedCommentId(targetId);

        // Auto-expand all threads so target comment is visible
        setCollapsedThreads(new Set());

        setTimeout(() => {
          const el = document.getElementById(`comment-${targetId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 300);

        // Clear highlight pulse after 4s
        const t = setTimeout(() => setHighlightedCommentId(null), 4000);
        return () => clearTimeout(t);
      }
    }
  }, [isOpen, echo]);

  // Check for crisis phrases
  const detectedCrisis = useMemo(() => {
    const lower = commentText.toLowerCase();
    return CRISIS_KEYWORDS.some((kw) => lower.includes(kw));
  }, [commentText]);

  // Comment Tree
  const commentTree = useMemo(() => {
    return buildCommentTree(commentsList);
  }, [commentsList]);

  // Focused thread tree
  const displayedTree = useMemo(() => {
    if (focusedThreadRootId) {
      return commentTree.filter((c) => c.id === focusedThreadRootId);
    }
    return commentTree;
  }, [commentTree, focusedThreadRootId]);

  if (!isOpen || !echo) return null;

  // Toggle thread expand / collapse
  const toggleThreadCollapse = (commentId) => {
    setCollapsedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      return next;
    });
  };

  // Reply Initiation
  const handleStartReply = (targetComment) => {
    setReplyingTo({
      id: String(targetComment.id || targetComment.time),
      text: targetComment.text || '',
      author: 'Stranger'
    });

    // Make sure thread is expanded
    setCollapsedThreads((prev) => {
      const next = new Set(prev);
      next.delete(targetComment.id);
      return next;
    });

    setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
  };

  const handleCancelReply = () => {
    setReplyingTo(null);
  };

  // One-click heart toggle or specific emotion reaction
  const handleReaction = async (commentId, reactionType = 'heart') => {
    setActiveReactionMenuId(null);
    setBurstCommentId(commentId);
    setTimeout(() => setBurstCommentId(null), 800);

    // Optimistic UI update
    setCommentsList((prev) =>
      prev.map((c) => {
        if (String(c.id || c.time) === String(commentId)) {
          const currentRx = c.userReaction;
          const isSame = currentRx === reactionType;
          const nextRx = isSame ? null : reactionType;
          const diff = isSame ? -1 : currentRx ? 0 : 1;
          const curCount = Number(c.reactionsCount || c.likes || 0);

          const breakdown = { ...(c.reactionBreakdown || {}) };
          if (currentRx && breakdown[currentRx]) {
            breakdown[currentRx] = Math.max(0, breakdown[currentRx] - 1);
          }
          if (nextRx) {
            breakdown[nextRx] = (breakdown[nextRx] || 0) + 1;
          }

          return {
            ...c,
            userReaction: nextRx,
            reactionsCount: Math.max(0, curCount + diff),
            reactionBreakdown: breakdown
          };
        }
        return c;
      })
    );

    try {
      const res = await toggleCommentReactionInDb(commentId, reactionType);
      if (res?.success && res.data) {
        setCommentsList((prev) =>
          prev.map((c) => {
            if (String(c.id || c.time) === String(commentId)) {
              return {
                ...c,
                userReaction: res.data.userReaction,
                reactionsCount: res.data.reactionsCount,
                reactionBreakdown: res.data.breakdown
              };
            }
            return c;
          })
        );
      }
    } catch {
      // rollback handled gracefully
    }
  };

  // Delete a reflection owned by current user
  const executeDeleteComment = async (commentToDelete) => {
    if (!commentToDelete || !commentToDelete.id) return;
    setIsDeleting(true);

    const targetId = String(commentToDelete.id || commentToDelete.time);
    const hasChildReplies = commentsList.some((c) => String(c.parentId || c.parent_id) === targetId);
    fetchSeqRef.current += 1;

    // Optimistic update
    if (hasChildReplies) {
      setCommentsList((prev) =>
        prev.map((c) => {
          if (String(c.id || c.time) === targetId) {
            return {
              ...c,
              text: '[This reflection was deleted by its author.]',
              isDeleted: true,
              isOwn: false,
              authorId: null,
              gifUrl: null,
              reactionsCount: 0,
              reactionBreakdown: {},
              userReaction: null
            };
          }
          return c;
        })
      );
    } else {
      setCommentsList((prev) => prev.filter((c) => String(c.id || c.time) !== targetId));
    }

    try {
      const res = await deleteCommentInDb(commentToDelete.id);
      if (!res.success) {
        if (res.status === 403) {
          onToast?.(t('common.errorGeneric'));
        } else {
          onToast?.(res.error || t('comments.toastFailed'));
        }
        refreshComments();
      } else {
        onToast?.(t('comments.toastDeleted'));
        if (onCommentDeleted) onCommentDeleted(echo.id, commentToDelete.id);
      }
    } catch (err) {
      console.error('Delete reflection error:', err);
      refreshComments();
    } finally {
      setIsDeleting(false);
      setConfirmDeleteComment(null);
    }
  };

  // Mobile long-press detection for own reflections
  const handleTouchStart = (item, isOwn) => {
    if (!isOwn || item.isDeleted) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setConfirmDeleteComment(item);
    }, 550);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Desktop right-click context menu for own reflections
  const handleContextMenu = (e, item, isOwn) => {
    if (isOwn && !item.isDeleted) {
      e.preventDefault();
      setConfirmDeleteComment(item);
    }
  };

  // Send a Quick Warmth or Reflection through a single synchronous-locked submission path
  const translatedWarmthTexts = t('comments.warmthPills', { returnObjects: true });

  const submitReflectionPayload = async ({ text, parentId = null, gifUrl = null, isWarmth = false }) => {
    if (submitLockRef.current || !echo?.id) return null;
    submitLockRef.current = true;
    setIsSubmitting(true);

    const signature = JSON.stringify({
      echoId: echo.id,
      text,
      parentId: parentId || null,
      gifUrl: gifUrl || null,
      isWarmth: Boolean(isWarmth)
    });

    if (pendingRequestRef.current.signature !== signature || !pendingRequestRef.current.requestId) {
      const rand = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().slice(0, 12)
        : Math.random().toString(36).slice(2, 10);
      pendingRequestRef.current = {
        signature,
        requestId: `req-${Date.now()}-${rand}`
      };
    }

    try {
      const res = await addCommentInDb(
        echo.id,
        text,
        parentId,
        gifUrl,
        isWarmth,
        pendingRequestRef.current.requestId
      );

      if (!res?.success || !res?.data?.id) {
        onToast?.(res?.error || t('comments.toastFailed'));
        return null;
      }

      pendingRequestRef.current = { signature: null, requestId: null };
      fetchSeqRef.current += 1;
      const newComment = res.data;
      markCommentAuthored(newComment.id);

      setCommentsList((prev) =>
        prev.some((c) => String(c.id || c.time) === String(newComment.id))
          ? prev
          : [...prev, newComment]
      );

      if (onAddComment) {
        onAddComment(echo.id, newComment);
      } else {
        onToast?.(isWarmth ? t('comments.toastWarmth') : t('comments.toastShared'));
      }

      return newComment;
    } catch (err) {
      console.error('Failed submitting reflection:', err);
      onToast?.(t('comments.toastFailed'));
      return null;
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSendQuickWarmth = async (pill, idx) => {
    const localizedLabel = Array.isArray(translatedWarmthTexts) && translatedWarmthTexts[idx] ? translatedWarmthTexts[idx] : pill.text;
    const warmthText = `${pill.emoji} ${localizedLabel}`;
    const parentId = replyingTo ? replyingTo.id : null;
    const created = await submitReflectionPayload({
      text: warmthText,
      parentId,
      gifUrl: null,
      isWarmth: true
    });
    if (created) {
      setReplyingTo(null);
    }
  };

  // Emoji insertion at cursor
  const handleInsertEmoji = (emojiChar) => {
    const input = inputRef.current;
    if (!input) {
      setCommentText((prev) => prev + emojiChar);
      return;
    }
    const start = input.selectionStart || 0;
    const end = input.selectionEnd || 0;
    const nextText = commentText.slice(0, start) + emojiChar + commentText.slice(end);
    setCommentText(nextText);
    setTimeout(() => {
      input.focus();
      input.setSelectionRange(start + emojiChar.length, start + emojiChar.length);
    }, 40);
  };

  // Attach GIF
  const handleSelectGif = (gifUrl) => {
    setAttachedGif(gifUrl);
    setPickerOpen(false);
    onToast?.(t('comments.toastGifAttached'));
  };

  // Submit comment
  const handleSubmit = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (submitLockRef.current) return;

    const trimmed = commentText.trim();
    if (!trimmed && !attachedGif) return;

    const parentId = replyingTo ? replyingTo.id : null;
    const created = await submitReflectionPayload({
      text: trimmed,
      parentId,
      gifUrl: attachedGif || null,
      isWarmth: false
    });

    if (created) {
      setCommentText('');
      setAttachedGif(null);
      setReplyingTo(null);
      setPickerOpen(false);

      // Auto-scroll to newly posted comment
      setTimeout(() => {
        if (drawerListRef.current) {
          drawerListRef.current.scrollTop = drawerListRef.current.scrollHeight;
        }
      }, 100);
    }
  };

  // Report handler
  const handleReportCommentSubmit = async (commentId, echoId, reason, details) => {
    await reportCommentInDb(commentId, echoId, reason, details);
  };

  // Recursive Comment Node Renderer
  const renderCommentItem = (item, depth = 0) => {
    const isReply = depth > 0;
    const hasReplies = item.replies && item.replies.length > 0;
    const isCollapsed = collapsedThreads.has(item.id);
    const isHighlighted = highlightedCommentId === item.id;
    const isBursting = burstCommentId === item.id;

    // Visual depth caps at 3 to prevent mobile clipping while preserving parent hierarchy
    const visualDepth = Math.min(depth, 3);

    // Active reaction icon
    const activeReactionDef = EMOTIONAL_REACTIONS.find((r) => r.id === item.userReaction);

    const currentAnonId = getAnonymousIdentity()?.identityId;
    const isOwn = !item.isDeleted && (
      Boolean(item.isOwn) ||
      (currentAnonId && (item.authorId === currentAnonId || item.author_id === currentAnonId)) ||
      authoredCommentIds.has(String(item.id))
    );

    return (
      <div
        id={`comment-${item.id}`}
        key={item.id}
        className={`comment-node ${isReply ? 'comment-reply-node' : 'comment-root-node'} depth-${visualDepth} ${
          isHighlighted ? 'comment-shared-highlight' : ''
        }`}
      >
        {item.isDeleted ? (
          <div className="comment-bubble comment-bubble-deleted">
            <div className="comment-author muted-author">
              <span className="comment-author-name">{t('common.stranger')}</span>
              <span className="comment-author-sep">&middot;</span>
              <span className="comment-time">{formatRelativeTime(item.time || item.timestamp, i18n.language)}</span>
            </div>
            <p className="comment-deleted-text">{t('comments.deletedText')}</p>
          </div>
        ) : (
          <div
            className={`comment-bubble ${isReply ? 'comment-bubble-reply' : ''} ${
              item.isWarmth ? 'comment-bubble-warmth' : ''
            } ${isOwn ? 'comment-bubble-own' : ''}`}
            onContextMenu={(e) => handleContextMenu(e, item, isOwn)}
            onTouchStart={() => handleTouchStart(item, isOwn)}
            onTouchEnd={handleTouchEnd}
            onTouchMove={handleTouchEnd}
          >
            {/* Top Row: Author, Time & Options */}
            <div className="comment-top">
              <div className="comment-author">
                {isReply && <span className="reply-indicator-arrow">↳</span>}
                <div className="avatar-placeholder">
                  <User size={12} />
                </div>
                <span className="comment-author-name">{t('common.stranger')}</span>
                {isOwn && <span className="own-reflection-badge">{t('common.you')}</span>}
                {item.isWarmth && <span className="warmth-badge">{t('comments.warmthBadge')}</span>}
                <span className="comment-author-sep">&middot;</span>
                <span className="comment-time">{formatRelativeTime(item.time || item.timestamp, i18n.language)}</span>
              </div>

              {/* Quick Actions Menu (Share, Report, Options for Own) */}
              <div className="comment-top-actions">
                <button
                  type="button"
                  className="comment-top-icon-btn"
                  onClick={() => setShareModalComment(item)}
                  title={t('comments.shareReflection')}
                  aria-label={t('comments.shareReflection')}
                >
                  <Share2 size={13} />
                </button>
                <button
                  type="button"
                  className="comment-top-icon-btn report-btn"
                  onClick={() => setReportModalComment(item)}
                  title={t('comments.reportReflection')}
                  aria-label={t('comments.reportReflection')}
                >
                  <Flag size={12} />
                </button>

                {/* Reflection Options (Delete for own, Mute/Block for other strangers) */}
                {(isOwn || (!isOwn && !item.isDeleted)) && (
                  <div className="comment-options-wrapper">
                    <button
                      type="button"
                      className="comment-top-icon-btn comment-options-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveOptionsMenuId(activeOptionsMenuId === item.id ? null : item.id);
                      }}
                      title={t('comments.options')}
                      aria-label={t('comments.options')}
                    >
                      <MoreHorizontal size={13} />
                    </button>
                    {activeOptionsMenuId === item.id && (
                      <div
                        className="comment-options-dropdown"
                        onMouseLeave={() => setActiveOptionsMenuId(null)}
                      >
                        {isOwn ? (
                          <button
                            type="button"
                            className="comment-options-item delete-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveOptionsMenuId(null);
                              setConfirmDeleteComment(item);
                            }}
                          >
                            <Trash2 size={13} />
                            <span>{t('comments.deleteReflection')}</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="comment-options-item"
                              onClick={async (e) => {
                                e.stopPropagation();
                                setActiveOptionsMenuId(null);
                                const res = await muteUserInDb('comment', item.id);
                                if (res.success) {
                                  onToast?.(t('comments.toastMuted'));
                                  window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                                  refreshComments();
                                } else {
                                  onToast?.(res.error || t('common.errorGeneric'));
                                }
                              }}
                            >
                              <VolumeX size={13} />
                              <span>{t('comments.muteStranger')}</span>
                            </button>
                            <button
                              type="button"
                              className="comment-options-item delete-item"
                              onClick={async (e) => {
                                e.stopPropagation();
                                setActiveOptionsMenuId(null);
                                const res = await blockUserInDb('comment', item.id);
                                if (res.success) {
                                  onToast?.(t('comments.toastBlocked'));
                                  window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                                  refreshComments();
                                } else {
                                  onToast?.(res.error || t('common.errorGeneric'));
                                }
                              }}
                            >
                              <ShieldBan size={13} />
                              <span>{t('comments.blockStranger')}</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Comment Body (UGC preserved verbatim!) */}
            {item.text && <p className="comment-body">{item.text}</p>}

            {/* Attached GIF preview */}
            {item.gifUrl && (
              <div className="comment-attached-gif-view">
                {/\.(mp4|webm)(\?|$)/i.test(item.gifUrl) ? (
                  <video
                    src={item.gifUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    disablePictureInPicture
                    className="comment-gif-img"
                  />
                ) : (
                  <img src={item.gifUrl} alt="Reflection GIF" loading="lazy" className="comment-gif-img" />
                )}
              </div>
            )}

            {/* Actions Bar: Reaction Pill, Reply, Focus */}
            <div className="comment-actions-bar">
              {/* Heart / Emotion Reaction Pill */}
              <div className="reaction-wrapper">
                <button
                  type="button"
                  className={`comment-reaction-btn ${item.userReaction ? 'reacted' : ''} ${
                    isBursting ? 'heart-burst-animate' : ''
                  }`}
                  onClick={() => handleReaction(item.id, item.userReaction ? item.userReaction : 'heart')}
                  onMouseEnter={() => setActiveReactionMenuId(item.id)}
                  title={t('comments.heart')}
                  aria-label={t('comments.heart')}
                >
                  <span className="reaction-btn-icon">
                    {activeReactionDef ? activeReactionDef.emoji : <Heart size={13} />}
                  </span>
                  <span className="reaction-count-text">
                    {item.reactionsCount > 0 ? formatNumber(item.reactionsCount, i18n.language) : t('comments.heart')}
                  </span>
                </button>

                {/* Hover / Click Emotional Reaction Selector */}
                {activeReactionMenuId === item.id && (
                  <div
                    className="emotional-reaction-popover"
                    onMouseLeave={() => setActiveReactionMenuId(null)}
                  >
                    {EMOTIONAL_REACTIONS.map((rx) => {
                      const rxLabel = t(`comments.reactions.${rx.id}.label`, { defaultValue: rx.label });
                      const rxDesc = t(`comments.reactions.${rx.id}.desc`, { defaultValue: rx.desc });
                      return (
                        <button
                          key={rx.id}
                          type="button"
                          className={`emotion-select-pill ${item.userReaction === rx.id ? 'active' : ''}`}
                          onClick={() => handleReaction(item.id, rx.id)}
                          title={`${rxLabel} — "${rxDesc}"`}
                        >
                          <span className="emotion-emoji">{rx.emoji}</span>
                          <span className="emotion-tooltip">{rxLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Reply Button */}
              <button
                type="button"
                className="comment-reply-action-btn"
                onClick={() => handleStartReply(item)}
                title={t('comments.reply')}
                aria-label={t('comments.reply')}
              >
                <CornerDownRight size={12} />
                <span>{t('comments.reply')}</span>
              </button>

              {/* Focus Thread View (for root comments with replies) */}
              {!isReply && hasReplies && (
                <button
                  type="button"
                  className="comment-focus-thread-btn"
                  onClick={() => setFocusedThreadRootId(focusedThreadRootId === item.id ? null : item.id)}
                  title={t('comments.focus')}
                >
                  <Sparkles size={11} />
                  <span>{t('comments.focus')}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Thread Collapse / Expand Control */}
        {hasReplies && (
          <div className="thread-collapse-bar">
            <button
              type="button"
              className="thread-toggle-btn"
              onClick={() => toggleThreadCollapse(item.id)}
            >
              {isCollapsed ? (
                <>
                  <ChevronDown size={13} />
                  <span>
                    {t('comments.showReplies', { count: item.replies.length })}
                  </span>
                </>
              ) : (
                <>
                  <ChevronUp size={13} />
                  <span>
                    {t('comments.hideReplies', { count: item.replies.length })}
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Nested Child Replies */}
        {hasReplies && !isCollapsed && (
          <div className="comment-replies-container">
            {item.replies.map((child) => renderCommentItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose}>
        <div className="drawer-panel advanced-comment-drawer" onClick={(e) => e.stopPropagation()}>
          {/* Drawer Header */}
          <div className="drawer-header">
            <div className="drawer-header-info">
              {focusedThreadRootId ? (
                <button
                  type="button"
                  className="drawer-back-btn"
                  onClick={() => setFocusedThreadRootId(null)}
                  title={t('comments.allReflections')}
                >
                  <ArrowLeft size={16} />
                  <span>{t('comments.allReflections')}</span>
                </button>
              ) : (
                <>
                  <MessageCircle size={20} className="text-accent" />
                  <h3 className="drawer-title">{t('comments.title')}</h3>
                  <span className="drawer-counter">{formatNumber(commentsList.length, i18n.language)}</span>
                </>
              )}
            </div>

            {/* Sorting controls */}
            {!focusedThreadRootId && (
              <div className="drawer-sorting-controls">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="drawer-sort-select"
                  aria-label={t('comments.title')}
                >
                  <option value="relevance">{t('comments.sortRelevance')}</option>
                  <option value="newest">{t('comments.sortNewest')}</option>
                  <option value="oldest">{t('comments.sortOldest')}</option>
                  <option value="loved">{t('comments.sortLoved')}</option>
                </select>
              </div>
            )}

            <button className="drawer-close-btn" onClick={onClose} aria-label={t('common.close')}>
              <X size={20} />
            </button>
          </div>

          {/* Echo Mini Context Card */}
          <div className="drawer-echo-summary">
            <div className="summary-recipient">{echo.name || t('common.anonymous')}</div>
            <p className="summary-message">"{echo.message}"</p>
          </div>

          {/* Quick Warmth Bar */}
          <div className="quick-warmth-strip">
            <span className="warmth-strip-label">
              <Flame size={12} className="text-amber-400" />
              <span>{t('comments.sendWarmth')}</span>
            </span>
            <div className="warmth-pills-row">
              {QUICK_WARMTH_PILLS.map((pill, i) => {
                const label = Array.isArray(translatedWarmthTexts) && translatedWarmthTexts[i] ? translatedWarmthTexts[i] : pill.text;
                return (
                  <button
                    key={i}
                    type="button"
                    className="warmth-pill-btn"
                    onClick={() => handleSendQuickWarmth(pill, i)}
                    disabled={isSubmitting}
                    title={label}
                  >
                    <span className="warmth-pill-emoji">{pill.emoji}</span>
                    <span className="warmth-pill-text">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comments Scrollable List */}
          <div ref={drawerListRef} className="drawer-comments-list">
            {commentsList.length === 0 ? (
              <div className="no-comments-state">
                <Heart size={32} className="empty-heart-icon" />
                <p className="no-comments-text">{t('comments.emptyTitle')}</p>
                <span className="no-comments-sub">
                  {t('comments.emptySub')}
                </span>
              </div>
            ) : (
              <div className="comments-tree-wrapper">
                {displayedTree.map((rootComment) => renderCommentItem(rootComment, 0))}
              </div>
            )}
          </div>

          {/* Crisis Gentle Guidance Banner */}
          {detectedCrisis && (
            <div className="drawer-crisis-support-banner">
              <Sparkles size={16} className="text-amber-400 flex-shrink-0" />
              <div className="crisis-banner-text">
                <strong>{t('comments.crisisStrong')}</strong> {t('comments.crisisBody')}{' '}
                <span className="crisis-helplines">988 (US/CA) &bull; 112 (EU) &bull; 9152987821 (AASRA)</span>.
              </div>
            </div>
          )}

          {/* Comment Input Footer */}
          <form onSubmit={handleSubmit} noValidate className="drawer-input-form advanced-composer">
            {/* Active Reply Context Banner */}
            {replyingTo && (
              <div className="drawer-reply-banner">
                <div className="reply-banner-content">
                  <CornerDownRight size={13} className="reply-banner-icon" />
                  <span className="reply-banner-text">
                    {t('comments.replyingTo', { author: t('common.stranger') })}: &ldquo;
                    {replyingTo.text.slice(0, 36)}
                    {replyingTo.text.length > 36 ? '…' : ''}
                    &rdquo;
                  </span>
                </div>
                <button
                  type="button"
                  className="reply-banner-cancel-btn"
                  onClick={handleCancelReply}
                  aria-label={t('comments.cancelReply')}
                  title={t('comments.cancelReply')}
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {/* Attached GIF Preview in Composer */}
            {attachedGif && (
              <div className="composer-gif-attachment-preview">
                {/\.(mp4|webm)(\?|$)/i.test(attachedGif) ? (
                  <video
                    src={attachedGif}
                    autoPlay
                    loop
                    muted
                    playsInline
                    disablePictureInPicture
                    className="composer-preview-img"
                  />
                ) : (
                  <img src={attachedGif} alt="Attached reaction GIF" className="composer-preview-img" />
                )}
                <button
                  type="button"
                  className="remove-attached-gif-btn"
                  onClick={() => setAttachedGif(null)}
                  disabled={isSubmitting}
                  title={t('common.close')}
                  aria-label={t('common.close')}
                >
                  <X size={12} />
                </button>
              </div>
            )}

            {/* Composer Input Row */}
            <div className="drawer-input-wrapper composer-main-box">
              <textarea
                ref={inputRef}
                placeholder={
                  replyingTo
                    ? t('comments.replyPlaceholder')
                    : t('comments.placeholder')
                }
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSubmit(e);
                  }
                }}
                className="drawer-comment-textarea"
                maxLength={500}
                rows={2}
              />

              {/* Composer Toolbar: Emoji, GIF, Counter, Send */}
              <div className="composer-toolbar-row">
                <div className="composer-tools-left">
                  {/* Emoji Picker Toggle */}
                  <button
                    type="button"
                    className={`composer-tool-btn ${pickerOpen && pickerTab === 'emoji' ? 'active' : ''}`}
                    onClick={() => {
                      if (pickerOpen && pickerTab === 'emoji') {
                        setPickerOpen(false);
                      } else {
                        setPickerTab('emoji');
                        setPickerOpen(true);
                      }
                    }}
                    title={t('emoji.tabsEmojis')}
                    aria-label={t('emoji.tabsEmojis')}
                  >
                    <Smile size={18} />
                  </button>

                  {/* GIF Picker Toggle */}
                  <button
                    type="button"
                    className={`composer-tool-btn ${pickerOpen && pickerTab === 'gif' ? 'active' : ''}`}
                    onClick={() => {
                      if (pickerOpen && pickerTab === 'gif') {
                        setPickerOpen(false);
                      } else {
                        setPickerTab('gif');
                        setPickerOpen(true);
                      }
                    }}
                    title={t('emoji.tabsGifs')}
                    aria-label={t('emoji.tabsGifs')}
                  >
                    <ImageIcon size={18} />
                  </button>

                  <span className="composer-char-count">{formatNumber(commentText.length, i18n.language)}/{formatNumber(500, i18n.language)}</span>
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={(!commentText.trim() && !attachedGif) || isSubmitting}
                  className="drawer-send-btn"
                  title={t('common.submit')}
                  aria-label={t('common.submit')}
                >
                  {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </div>
            </div>

            {/* Embedded Emoji & GIF Picker Container */}
            {pickerOpen && (
              <EmojiGifPicker
                isOpen={pickerOpen}
                activeTab={pickerTab}
                onClose={() => setPickerOpen(false)}
                onSelectEmoji={handleInsertEmoji}
                onSelectGif={handleSelectGif}
              />
            )}

            <div className="drawer-hint-text">
              {t('comments.hintFooter')}
            </div>
          </form>
        </div>
      </div>

      {/* Share Reflection Modal */}
      {Boolean(shareModalComment) && (
        <CommentShareModal
          isOpen={Boolean(shareModalComment)}
          comment={shareModalComment}
          echo={echo}
          onClose={() => setShareModalComment(null)}
          onToast={onToast}
        />
      )}

      {/* Report Reflection Modal */}
      {Boolean(reportModalComment) && (
        <CommentReportModal
          isOpen={Boolean(reportModalComment)}
          comment={reportModalComment}
          echo={echo}
          onClose={() => setReportModalComment(null)}
          onSubmitReport={handleReportCommentSubmit}
          onToast={onToast}
        />
      )}

      {/* Delete Reflection Confirmation Modal */}
      {Boolean(confirmDeleteComment) && (
        <div
          className="comment-delete-modal-overlay"
          onClick={() => !isDeleting && setConfirmDeleteComment(null)}
        >
          <div className="comment-delete-modal" onClick={(e) => e.stopPropagation()}>
            <div className="comment-delete-modal-icon">
              <Trash2 size={24} />
            </div>
            <h4 className="comment-delete-modal-title">{t('comments.deleteModalTitle')}</h4>
            <p className="comment-delete-modal-desc">
              {t('comments.deleteModalDesc')}
            </p>
            <div className="comment-delete-modal-actions">
              <button
                type="button"
                className="comment-delete-btn-cancel"
                onClick={() => setConfirmDeleteComment(null)}
                disabled={isDeleting}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="comment-delete-btn-confirm"
                onClick={() => executeDeleteComment(confirmDeleteComment)}
                disabled={isDeleting}
              >
                {isDeleting ? <Loader2 size={15} className="animate-spin" /> : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
