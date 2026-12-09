import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  X, 
  Send, 
  Image as ImageIcon, 
  Sparkles, 
  Eye, 
  User, 
  AlertCircle,
  Flame,
  RefreshCw,
  Mail,
  Moon,
  HeartPulse,
  Zap,
  Hourglass,
  Heart
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { THEME_PALETTES, CATEGORIES } from '../data/initialEchoes';
import ThanosAshBurn from './ThanosAshBurn';
import { formatNumber } from '../utils/formatters';

const renderCatIcon = (iconName) => {
  switch (iconName) {
    case 'Flame': return <Flame size={13} />;
    case 'Mail': return <Mail size={13} />;
    case 'Moon': return <Moon size={13} />;
    case 'HeartPulse': return <HeartPulse size={13} />;
    case 'Zap': return <Zap size={13} />;
    case 'Hourglass': return <Hourglass size={13} />;
    case 'Heart': return <Heart size={13} />;
    default: return <Sparkles size={13} />;
  }
};

export default function EchoComposer({ isOpen, onClose, onPublish, onToast }) {
  const { t, i18n } = useTranslation();
  const [category, setCategory] = useState('regret');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [selectedThemeId, setSelectedThemeId] = useState('crimson-regret');
  const [imagePreview, setImagePreview] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBurningAsh, setIsBurningAsh] = useState(false);
  const [isBurnSuccess, setIsBurnSuccess] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 768 : true));

  const formRef = useRef(null);
  const textareaRef = useRef(null);

  // Prevent background page scrolling & lock scroll position while composer is open
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!isBurningAsh) {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isBurningAsh, onClose]);

  const handleAshBurnComplete = useCallback(() => {
    setIsBurningAsh(false);
    setIsBurnSuccess(true);
    setMessage('');
    setName('');
    setImagePreview('');
    if (typeof onToast === 'function') {
      onToast(t('composer.toastBurned'));
    }
  }, [onToast, t]);

  if (!isOpen) return null;

  const currentTheme = THEME_PALETTES.find((t) => t.id === selectedThemeId) || THEME_PALETTES[0];

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setError(t('composer.errImageSize'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setImagePreview(uploadEvent.target.result);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setImagePreview('');
  };

  // Sacred Hearth Feature: Burn message to ash & dust instead of posting
  const handleBurnToAsh = (e) => {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }

    if (isSubmitting || isBurningAsh) return;

    if (!message || !message.trim()) {
      const err = t('composer.errBurnEmpty');
      setError(err);
      if (typeof onToast === 'function') onToast(err);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      textareaRef.current?.focus();
      return;
    }

    setError('');
    setIsBurningAsh(true);

    // Initial embers burst
    setTimeout(() => {
      try {
        confetti({
          particleCount: 50,
          spread: 70,
          origin: { y: 0.65 },
          colors: ['#fc2904', '#ff7a59', '#fbbf24', '#ffffff']
        });
      } catch (err) {}
    }, 300);
  };

  const handleSubmit = async (e) => {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }

    if (isSubmitting || isBurningAsh) return;

    if (!message || !message.trim()) {
      const err = t('composer.errEmpty');
      setError(err);
      if (typeof onToast === 'function') onToast(err);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      textareaRef.current?.focus();
      return;
    }

    if (message.trim().length < 5) {
      const err = t('composer.errMinLen');
      setError(err);
      if (typeof onToast === 'function') onToast(err);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      textareaRef.current?.focus();
      return;
    }

    if (message.trim().length > 2000) {
      const err = t('composer.errMaxLen');
      setError(err);
      if (typeof onToast === 'function') onToast(err);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const linkMatches = message.match(/(http:\/\/|https:\/\/|www\.)\S+/gi);
    if (linkMatches && linkMatches.length > 2) {
      const err = t('composer.errSpamLinks');
      setError(err);
      if (typeof onToast === 'function') onToast(err);
      formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setError('');
    setIsSubmitting(true);

    const newPost = {
      id: `ECHO-${Math.floor(10000 + Math.random() * 90000)}`,
      name: name.trim() ? (name.trim().startsWith('To:') ? name.trim() : `To: ${name.trim()}`) : 'To: The Universe (Anonymous)',
      category,
      message: message.trim(),
      image: imagePreview,
      likes: 1, // Author's silent flame
      liked: true,
      shares: 0,
      themeId: selectedThemeId,
      timestamp: Date.now(),
      comments: []
    };

    try {
      if (typeof onPublish === 'function') {
        await Promise.resolve(onPublish(newPost));
      }

      // Fire subtle celebratory particle effect
      try {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.7 },
          colors: [currentTheme.color, '#ffffff', currentTheme.secondary]
        });
      } catch (err) {
        // safe fallback if confetti fails
      }

      if (typeof onToast === 'function') {
        onToast(t('composer.toastReleased'));
      }
      if (typeof onClose === 'function') {
        onClose();
      }
    } catch (err) {
      console.error('Error publishing echo:', err);
      const errMsg = t('composer.errFailed');
      setError(errMsg);
      if (typeof onToast === 'function') {
        onToast(errMsg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="composer-modal-backdrop" onClick={onClose}>
      <div 
        className="composer-modal-window" 
        onClick={(e) => e.stopPropagation()}
        style={{
          '--theme-color': currentTheme.color,
          '--theme-secondary': currentTheme.secondary,
          '--theme-bg': currentTheme.bg,
          '--theme-border': currentTheme.border,
          '--theme-glow': currentTheme.glow
        }}
      >
        {/* 1. FIXED HEADER */}
        <div className="composer-header">
          <div className="composer-title-wrap">
            <Sparkles size={20} className="text-accent" />
            <div>
              <h3 className="composer-title">{t('composer.title')}</h3>
              <span className="composer-subtitle">{t('composer.subtitle')}</span>
            </div>
          </div>
          <button className="composer-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={20} />
          </button>
        </div>

        {/* 2. FORM WRAPPER (wraps scrollable body & fixed footer) */}
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="composer-modal-form">
          <div className="composer-modal-body">
            {isBurnSuccess ? (
              <div className="composer-burned-success-card">
                <div className="ashes-icon-wrap">
                  <Sparkles size={36} className="text-amber-400" />
                </div>
                <h3 className="ashes-title">{t('composer.ashesTitle')}</h3>
                <p className="ashes-description">
                  {t('composer.ashesDesc')}
                </p>
                <div className="ashes-actions">
                  <button 
                    type="button" 
                    onClick={() => setIsBurnSuccess(false)} 
                    className="burn-another-btn"
                  >
                    <RefreshCw size={15} />
                    <span>{t('composer.writeAnother')}</span>
                  </button>
                  <button 
                    type="button" 
                    onClick={onClose} 
                    className="peace-btn"
                  >
                    {t('composer.walkInPeace')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="composer-layout">
                {/* Main Form Fields Column */}
                <div className="composer-form-content">
                  {error && (
                    <div className="composer-error-banner">
                      <AlertCircle size={16} />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Category Selector */}
                  <div className="form-group">
                    <label className="form-label">{t('composer.chooseWall')}</label>
                    <div className="category-select-buttons">
                      {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.id)}
                          className={`cat-btn ${category === cat.id ? 'active' : ''}`}
                        >
                          <span className="cat-btn-icon">{renderCatIcon(cat.icon)}</span>
                          <span>{t(`categories.${cat.id}`, { defaultValue: cat.label })}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Recipient Name (Optional) */}
                  <div className="form-group">
                    <label className="form-label">
                      {t('composer.toWhom')} <span className="label-hint">{t('composer.toWhomHint')}</span>
                    </label>
                    <div className="input-with-icon">
                      <User size={16} className="input-icon" />
                      <input
                        type="text"
                        placeholder={t('composer.namePlaceholder')}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={60}
                        className="composer-text-input"
                        disabled={isBurningAsh}
                      />
                    </div>
                  </div>

                  {/* Unspoken Message Textarea with Thanos Ash Burn Overlay */}
                  <div className="form-group">
                    <div className="label-with-count">
                      <label className="form-label">{t('composer.yourWords')}</label>
                      <span className="char-count">{formatNumber(message.length, i18n.language)}/{formatNumber(600, i18n.language)}</span>
                    </div>
                    
                    <div className="composer-textarea-container">
                      <textarea
                        ref={textareaRef}
                        placeholder={t('composer.wordsPlaceholder')}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          if (error) setError('');
                        }}
                        maxLength={600}
                        className="composer-textarea"
                        disabled={isSubmitting || isBurningAsh}
                      />

                      {/* Particle & Ash Physics Engine Overlay */}
                      <ThanosAshBurn 
                        isBurning={isBurningAsh} 
                        onComplete={handleAshBurnComplete} 
                        duration={2400} 
                      />
                    </div>

                    <div className="composer-ritual-hint">
                      <Flame size={13} className="text-amber-500" />
                      <span>{t('composer.ritualHint')}</span>
                    </div>
                  </div>

                  {/* Emotion Theme Palette Swatches */}
                  <div className="form-group">
                    <label className="form-label">{t('composer.paletteLabel')}</label>
                    <div className="theme-swatch-list">
                      {THEME_PALETTES.map((palette) => (
                        <button
                          key={palette.id}
                          type="button"
                          onClick={() => setSelectedThemeId(palette.id)}
                          className={`theme-swatch ${selectedThemeId === palette.id ? 'selected' : ''}`}
                          style={{
                            backgroundColor: palette.color,
                            boxShadow: selectedThemeId === palette.id ? `0 0 12px ${palette.color}` : 'none'
                          }}
                          title={t(`themes.${palette.id}`, { defaultValue: palette.name })}
                          disabled={isBurningAsh}
                        >
                          {selectedThemeId === palette.id && <span className="swatch-check">✓</span>}
                        </button>
                      ))}
                    </div>
                    <div className="active-theme-name">
                      {t('composer.selectedMood')} <strong>{t(`themes.${currentTheme.id}`, { defaultValue: currentTheme.name })}</strong>
                    </div>
                  </div>

                  {/* Optional Image Upload */}
                  <div className="form-group">
                    <label className="form-label">
                      {t('composer.attachImage')} <span className="label-hint">({t('common.optional')})</span>
                    </label>
                    {!imagePreview ? (
                      <label className="image-upload-dropzone">
                        <ImageIcon size={22} />
                        <span>{t('composer.chooseImage')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageChange}
                          className="hidden-file-input"
                          disabled={isBurningAsh}
                        />
                      </label>
                    ) : (
                      <div className="image-preview-wrapper">
                        <img src={imagePreview} alt={t('composer.attachImage')} className="preview-thumb" />
                        <button type="button" onClick={removeImage} className="remove-image-btn" disabled={isBurningAsh}>
                          <X size={14} /> {t('composer.removeImage')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Preview Column */}
                {showLivePreview && (
                  <div className="composer-preview-column">
                    <div className="preview-column-header">
                      <Eye size={16} className="text-accent" />
                      <span>{t('composer.livePreview')}</span>
                    </div>
                    <div 
                      className="preview-card-wrap"
                      style={{
                        '--theme-color': currentTheme.color,
                        '--theme-secondary': currentTheme.secondary,
                        '--theme-bg': currentTheme.bg,
                        '--theme-border': currentTheme.border,
                        '--theme-glow': currentTheme.glow
                      }}
                    >
                      <div className="echo-card preview-card">
                        <div className="echo-card-top-glow" />
                        <div className="echo-card-header">
                          <div className="header-left">
                            <span className="echo-category-badge">
                              {t(`categories.${category}`, { defaultValue: t('categories.defaultEcho') })}
                            </span>
                            <span className="echo-id-pill">#ECHO-PREVIEW</span>
                          </div>
                          <span className="echo-timestamp">{t('time.justNow')}</span>
                        </div>

                        <div className="echo-recipient-row">
                          <User size={13} className="recipient-icon" />
                          <span className="echo-recipient-text">
                            {name.trim() ? (name.trim().startsWith('To:') ? name.trim() : t('composer.toPrefix', { name: name.trim() })) : t('composer.defaultRecipient')}
                          </span>
                        </div>

                        <div className="echo-card-body">
                          <p className="echo-message-text preview-text">
                            {message || t('composer.previewPlaceholder')}
                          </p>
                        </div>

                        {imagePreview && (
                          <div className="echo-image-container">
                            <img src={imagePreview} alt={t('composer.livePreview')} className="echo-attached-img" />
                          </div>
                        )}

                        <div className="echo-card-footer">
                          <span className="text-xs text-muted">{t('composer.protectedAnonymity')}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. FIXED / ALWAYS ACCESSIBLE FOOTER ACTIONS BAR */}
          {!isBurnSuccess && (
            <div className="composer-footer-bar">
              <button
                type="button"
                className="mobile-preview-toggle-btn"
                onClick={() => setShowLivePreview(!showLivePreview)}
                disabled={isBurningAsh}
              >
                <Eye size={16} />
                <span>{showLivePreview ? t('composer.hidePreview') : t('composer.showPreview')}</span>
              </button>

              <div className="actions-right">
                <button type="button" onClick={onClose} className="cancel-btn" disabled={isBurningAsh}>
                  {t('composer.discard')}
                </button>

                {/* Sacred Hearth Feature: Burn to Ash Instead of Posting */}
                <button
                  type="button"
                  onClick={handleBurnToAsh}
                  disabled={isSubmitting || isBurningAsh || !message.trim()}
                  className={`composer-burn-btn ${isBurningAsh ? 'is-burning' : ''}`}
                  title={t('composer.ritualHint')}
                  aria-label={t('composer.burnBtn')}
                >
                  <Flame size={16} />
                  <span>{isBurningAsh ? t('composer.burning') : t('composer.burnBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting || isBurningAsh}
                  className="publish-btn"
                  aria-label={t('composer.releaseBtn')}
                >
                  <Send size={16} />
                  <span>{isSubmitting ? t('composer.releasing') : t('composer.releaseBtn')}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
