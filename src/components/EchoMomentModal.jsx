import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Trash2,
  Flag,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Lock,
  Sparkles,
  Loader2
} from 'lucide-react';
import SoulAvatar, {
  AVATAR_THEMES,
  MOMENT_TYPES,
  MOMENT_ANIMATIONS,
  getThemeObj
} from './SoulAvatar';
import SafetyReportModal from './SafetyReportModal';
import { formatRelativeTime, formatTimeRemaining, formatNumber } from '../utils/formatters';
import {
  createEchoMomentInDb,
  deleteEchoMomentInDb,
  toggleEchoMomentReactionInDb
} from '../utils/api';

const MOMENT_REACTIONS = [
  { id: 'heart', emoji: '❤️', label: 'Heart' },
  { id: 'hug', emoji: '🫂', label: 'Hug' },
  { id: 'moved', emoji: '🥺', label: 'Moved' },
  { id: 'hope', emoji: '✨', label: 'Hope' },
  { id: 'peace', emoji: '🤍', label: 'Peace' },
  { id: 'powerful', emoji: '🔥', label: 'Powerful' },
  { id: 'gratitude', emoji: '🙏', label: 'Gratitude' }
];

const MOMENT_EMOJIS = ['🌙', '✨', '🌧️', '🕯️', '🫧', '🌊', '🤍', '🌌', '🌿', '🔥', '🥀', '🦋'];

export function EchoMomentCreatorModal({ isOpen, onClose, onCreated, onToast }) {
  const { t, i18n } = useTranslation();
  const [momentType, setMomentType] = useState(MOMENT_TYPES[0].id);
  const [text, setText] = useState('');
  const [gradientId, setGradientId] = useState('midnight');
  const [moodIcon, setMoodIcon] = useState('🌙');
  const [animationStyle, setAnimationStyle] = useState('float');
  const [isPublic, setIsPublic] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const currentTheme = getThemeObj(gradientId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await createEchoMomentInDb({
        momentType,
        text: text.trim(),
        gradientId,
        moodIcon,
        animationStyle,
        isPublic
      });
      if (!res.success) {
        onToast?.(res.error || t('common.errorGeneric'));
        return;
      }
      onCreated?.(res.moment);
      onToast?.(t('moments.toastShared'));
      setText('');
      onClose();
    } catch (err) {
      onToast?.(err.message || t('common.errorGeneric'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="myecho-submodal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('moments.createTitle')}>
      <div className="myecho-submodal-panel moment-creator-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submodal-header">
          <div className="submodal-title-group">
            <Sparkles size={18} className="text-accent" />
            <h3>{t('moments.createTitle')}</h3>
          </div>
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="moment-creator-form">
          <div className="submodal-scroll-body">
            {/* Live Preview Card */}
            <div
              className={`moment-live-preview moment-anim-${animationStyle}`}
              style={{ background: currentTheme.gradient }}
            >
              <div className="moment-decor-layer" aria-hidden="true" />
              <div className="moment-preview-top">
                <span className="moment-type-badge">
                  <span>{moodIcon}</span>
                  <span>{t(`moments.types.${momentType}`, { defaultValue: momentType })}</span>
                </span>
                <span className="moment-expiry-pill">24h</span>
              </div>
              <p className="moment-preview-text">
                {text.trim() || t('moments.previewPlaceholder')}
              </p>
            </div>

            <div className="edit-fields-stack">
              <div className="edit-field-group">
                <label>{t('moments.chapterLabel')}</label>
                <div className="moment-types-grid">
                  {MOMENT_TYPES.map((mt) => (
                    <button
                      key={mt.id}
                      type="button"
                      className={`moment-type-chip ${momentType === mt.id ? 'selected' : ''}`}
                      onClick={() => {
                        setMomentType(mt.id);
                        setMoodIcon(mt.emoji);
                      }}
                    >
                      <span>{mt.emoji}</span>
                      <span>{t(`moments.types.${mt.id}`, { defaultValue: mt.id })}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="edit-field-group">
                <label htmlFor="moment-text-input">
                  {t('moments.textLabel')} <span className="char-counter">{formatNumber(text.length, i18n.language)}/{formatNumber(280, i18n.language)}</span>
                </label>
                <textarea
                  id="moment-text-input"
                  rows={3}
                  maxLength={280}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t('moments.textPlaceholder')}
                  required
                />
              </div>

              <div className="edit-field-group">
                <label>{t('moments.gradientLabel')}</label>
                <div className="moment-gradients-row">
                  {AVATAR_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      className={`moment-grad-dot ${gradientId === th.id ? 'selected' : ''}`}
                      style={{ background: th.gradient }}
                      onClick={() => setGradientId(th.id)}
                      title={t(`profileEdit.themes.${th.id}`, { defaultValue: th.name })}
                      aria-label={t(`profileEdit.themes.${th.id}`, { defaultValue: th.name })}
                    />
                  ))}
                </div>
              </div>

              <div className="edit-field-group">
                <label>{t('moments.symbolLabel')}</label>
                <div className="moment-emojis-row">
                  {MOMENT_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className={`moment-emoji-btn ${moodIcon === em ? 'selected' : ''}`}
                      onClick={() => setMoodIcon(em)}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="edit-field-group">
                <label>{t('moments.motionLabel')}</label>
                <div className="moment-anim-row">
                  {MOMENT_ANIMATIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`moment-anim-pill ${animationStyle === a.id ? 'selected' : ''}`}
                      onClick={() => setAnimationStyle(a.id)}
                    >
                      {t(`moments.animations.${a.id}`, { defaultValue: a.label })}
                    </button>
                  ))}
                </div>
              </div>

              <div className="privacy-toggle-card" onClick={() => setIsPublic(!isPublic)}>
                <div className="privacy-toggle-info">
                  <div className="privacy-toggle-title">
                    {isPublic ? <Globe size={15} className="text-emerald-400" /> : <Lock size={15} className="text-amber-400" />}
                    <span>{isPublic ? t('moments.publicTitle') : t('moments.privateTitle')}</span>
                  </div>
                  <p>{t('moments.expiryHint')}</p>
                </div>
                <div className={`sanctuary-switch ${isPublic ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
              </div>
            </div>
          </div>

          <div className="submodal-footer">
            <button type="button" className="submodal-btn-secondary" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="submodal-btn-primary" disabled={!text.trim() || isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>{t('moments.releasing')}</span>
                </>
              ) : (
                <span>{t('moments.shareBtn')}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EchoMomentViewerModal({
  isOpen,
  moments = [],
  initialIndex = 0,
  profile,
  isOwner = false,
  onClose,
  onDeleted,
  onMomentUpdated,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reactionOverrides, setReactionOverrides] = useState({});
  const [reactingId, setReactingId] = useState(null);
  const [reportMomentId, setReportMomentId] = useState(null);

  useEffect(() => {
    setCurrentIndex(Math.min(initialIndex, Math.max(0, moments.length - 1)));
    setConfirmDelete(false);
  }, [initialIndex, isOpen, moments.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !reportMomentId) onClose();
      if (e.key === 'ArrowRight' && currentIndex < moments.length - 1) setCurrentIndex(i => i + 1);
      if (e.key === 'ArrowLeft' && currentIndex > 0) setCurrentIndex(i => i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, currentIndex, moments.length, onClose, reportMomentId]);

  if (!isOpen || !moments.length) return null;

  const baseMoment = moments[currentIndex] || moments[0];
  const rxState = reactionOverrides[baseMoment.id];
  const activeMoment = rxState ? { ...baseMoment, ...rxState } : baseMoment;
  const theme = getThemeObj(activeMoment.gradientId);
  const isExpired = Number(activeMoment.expiresAt || 0) <= Date.now();

  const handleToggleMomentReaction = async (reactionType) => {
    if (isOwner || isExpired || reactingId) return;
    setReactingId(reactionType);
    try {
      const res = await toggleEchoMomentReactionInDb(activeMoment.id, reactionType);
      if (!res.success) {
        onToast?.(res.error || 'Could not update reaction.');
        return;
      }
      const nextPatch = {
        userReaction: res.userReaction || null,
        reactionsCount: Number(res.reactionsCount || 0),
        breakdown: res.breakdown || {}
      };
      setReactionOverrides((prev) => ({
        ...prev,
        [activeMoment.id]: nextPatch
      }));
      onMomentUpdated?.(activeMoment.id, nextPatch);
    } finally {
      setReactingId(null);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await deleteEchoMomentInDb(activeMoment.id);
      if (res.success) {
        onToast?.(t('moments.toastRemoved'));
        onDeleted?.(activeMoment.id);
        setConfirmDelete(false);
        if (moments.length <= 1) {
          onClose();
        } else if (currentIndex >= moments.length - 1) {
          setCurrentIndex(Math.max(0, currentIndex - 1));
        }
      } else {
        onToast?.(res.error || t('common.errorGeneric'));
      }
    } catch (err) {
      onToast?.(err.message || t('common.errorGeneric'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="moment-viewer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('moments.createTitle')}>
      <div
        className={`moment-viewer-stage moment-anim-${activeMoment.animationStyle || 'float'}`}
        style={{ background: theme.gradient }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="moment-decor-layer" aria-hidden="true" />

        {/* Story Progress Segments */}
        <div className="moment-progress-bars">
          {moments.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              className={`moment-progress-seg ${idx < currentIndex ? 'seen' : idx === currentIndex ? 'active' : ''}`}
              onClick={() => setCurrentIndex(idx)}
              aria-label={`${idx + 1}`}
            />
          ))}
        </div>

        {/* Viewer Top Header */}
        <div className="moment-viewer-header">
          <div className="moment-viewer-author">
            <SoulAvatar
              themeId={profile?.avatarTheme}
              patternId={profile?.avatarPattern}
              accent={profile?.avatarAccent}
              size="sm"
            />
            <div>
              <div className="moment-viewer-name-row">
                <span className="moment-viewer-name">{profile?.displayName || t('common.stranger')}</span>
                <span className="moment-viewer-time">{formatRelativeTime(activeMoment.createdAt, i18n.language)}</span>
              </div>
              <div className="moment-viewer-meta">
                <span>{activeMoment.moodIcon} {t(`moments.types.${activeMoment.momentType}`, { defaultValue: activeMoment.momentType })}</span>
                <span>&middot;</span>
                <span className="moment-ttl"><Clock size={10} /> {formatTimeRemaining(activeMoment.expiresAt, i18n.language)}</span>
              </div>
            </div>
          </div>

          <div className="moment-viewer-actions">
            {isOwner && (
              <span className="moment-privacy-chip" title={activeMoment.isPublic ? t('moments.publicTitle') : t('moments.privateTitle')}>
                {activeMoment.isPublic ? <Globe size={12} /> : <Lock size={12} />}
              </span>
            )}
            {!isOwner && (
              <button
                type="button"
                className="moment-viewer-icon-btn"
                onClick={() => setReportMomentId(activeMoment.id)}
                title={t('report.momentTitle')}
                aria-label={t('report.momentTitle')}
              >
                <Flag size={15} />
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                className="moment-viewer-icon-btn danger"
                onClick={() => setConfirmDelete(true)}
                title={t('moments.deleteBtn')}
                aria-label={t('moments.deleteBtn')}
              >
                <Trash2 size={16} />
              </button>
            )}
            <button type="button" className="moment-viewer-icon-btn" onClick={onClose} aria-label={t('common.close')}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Center Content (UGC preserved verbatim!) */}
        <div className="moment-viewer-body">
          <div className="moment-viewer-emoji-hero">{activeMoment.moodIcon}</div>
          <span className="moment-viewer-chapter-label">{t(`moments.types.${activeMoment.momentType}`, { defaultValue: activeMoment.momentType })}</span>
          <p className="moment-viewer-text">&ldquo;{activeMoment.text}&rdquo;</p>
        </div>

        {/* Navigation Arrows */}
        {currentIndex > 0 && (
          <button
            type="button"
            className="moment-nav-arrow prev"
            onClick={() => setCurrentIndex(i => i - 1)}
            aria-label={t('common.back')}
          >
            <ChevronLeft size={22} />
          </button>
        )}
        {currentIndex < moments.length - 1 && (
          <button
            type="button"
            className="moment-nav-arrow next"
            onClick={() => setCurrentIndex(i => i + 1)}
            aria-label={t('hero.nextQuote')}
          >
            <ChevronRight size={22} />
          </button>
        )}

        {/* Priority 5: Moment Emotional Reactions & Owner Breakdown */}
        <div className="moment-reactions-tray">
          {!isOwner && !isExpired ? (
            <div className="moment-reaction-pills" role="group" aria-label={t('comments.title')}>
              {MOMENT_REACTIONS.map((rx) => {
                const count = Number(activeMoment.breakdown?.[rx.id] || 0);
                const selected = activeMoment.userReaction === rx.id;
                const rxLabel = t(`comments.reactions.${rx.id}.label`, { defaultValue: rx.label });
                return (
                  <button
                    key={rx.id}
                    type="button"
                    className={`moment-rx-pill ${selected ? 'selected' : ''}`}
                    onClick={() => handleToggleMomentReaction(rx.id)}
                    disabled={Boolean(reactingId)}
                    title={rxLabel}
                  >
                    <span>{rx.emoji}</span>
                    {count > 0 && <span className="moment-rx-count">{formatNumber(count, i18n.language)}</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="moment-owner-rx-summary">
              {Number(activeMoment.reactionsCount || 0) === 0 ? (
                <span>{isExpired ? t('moments.expired24h') : t('moments.awaitingReactions')}</span>
              ) : (
                <div className="moment-owner-breakdown">
                  {MOMENT_REACTIONS.filter((rx) => Number(activeMoment.breakdown?.[rx.id] || 0) > 0).map((rx) => (
                    <span key={rx.id} className="moment-rx-chip">
                      {rx.emoji} {formatNumber(activeMoment.breakdown[rx.id], i18n.language)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Handle */}
        <div className="moment-viewer-footer">
          <span>@{profile?.username || 'soul'} &middot; {t('brand.fullName')}</span>
        </div>

        {/* Report Moment Submodal */}
        <SafetyReportModal
          isOpen={Boolean(reportMomentId)}
          targetType="moment"
          targetId={reportMomentId}
          targetLabel={profile?.displayName ? `${profile.displayName}` : t('report.momentTitle')}
          onClose={() => setReportMomentId(null)}
          onToast={onToast}
        />

        {/* Delete Confirmation Overlay */}
        {confirmDelete && (
          <div className="moment-delete-overlay" onClick={() => !isDeleting && setConfirmDelete(false)}>
            <div className="moment-delete-card" onClick={(e) => e.stopPropagation()}>
              <h4>{t('moments.deleteTitle')}</h4>
              <p>{t('moments.deleteDesc')}</p>
              <div className="moment-delete-actions">
                <button type="button" className="submodal-btn-secondary compact" onClick={() => setConfirmDelete(false)} disabled={isDeleting}>
                  {t('common.keep')}
                </button>
                <button type="button" className="submodal-btn-danger compact" onClick={handleDelete} disabled={isDeleting}>
                  {isDeleting ? t('common.deleting') : t('moments.deleteBtn')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
