import React, { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Flame, Sparkles, RefreshCw, Feather } from 'lucide-react';
import ThanosAshBurn from './ThanosAshBurn';

export default function CatharsisRitualModal({ isOpen, onClose, onToast }) {
  const { t } = useTranslation();
  const [secretText, setSecretText] = useState('');
  const [isBurning, setIsBurning] = useState(false);
  const [hasBurned, setHasBurned] = useState(false);

  const handleAshComplete = useCallback(() => {
    setIsBurning(false);
    setHasBurned(true);
    setSecretText('');
    if (typeof onToast === 'function') {
      onToast(t('composer.toastBurned'));
    }
  }, [onToast, t]);

  if (!isOpen) return null;

  const handleBurn = (e) => {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    if (isBurning || !secretText.trim()) return;

    // Trigger whole-card Thanos Snap disintegration
    setIsBurning(true);
  };


  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleBurn();
    }
  };

  const handleReset = () => {
    setHasBurned(false);
    setSecretText('');
  };

  return (
    <div className="ritual-modal-backdrop" onClick={isBurning ? undefined : onClose}>
      <div 
        className="ritual-modal-panel" 
        onClick={(e) => e.stopPropagation()}
      >
        {/* Particle & Ash Physics Engine Overlay */}
        <ThanosAshBurn 
          isBurning={isBurning} 
          onComplete={handleAshComplete} 
          duration={2800} 
          isFullCard={true}
        />

        {!hasBurned ? (
          <div className="ritual-card-inner">
            {/* Header */}
            <div className="ritual-header">
              <div className="ritual-title-wrap">
                <div className="ritual-flame-icon">
                  <Flame size={20} className="text-accent" />
                </div>
                <div>
                  <h3 className="ritual-title">{t('ritual.title')}</h3>
                  <span className="ritual-subtitle">{t('ritual.subtitle')}</span>
                </div>
              </div>
              <button 
                className="ritual-close-btn" 
                onClick={onClose} 
                aria-label={t('common.close')}
                disabled={isBurning}
              >
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="ritual-body">
              <form onSubmit={handleBurn} noValidate className="ritual-form">
                <p className="ritual-prompt">
                  {t('ritual.prompt')}
                </p>

                <div className="parchment-container">
                  <textarea
                    value={secretText}
                    onChange={(e) => setSecretText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={t('ritual.placeholder')}
                    className="parchment-textarea"
                    maxLength={500}
                    disabled={isBurning}
                  />
                </div>

                <div className="ritual-footer-bar">
                  <span className="ritual-hint">
                    <Feather size={14} /> {t('ritual.ephemeralHint')}
                  </span>
                  <button
                    type="button"
                    onClick={handleBurn}
                    disabled={isBurning || !secretText.trim()}
                    className={`burn-ignite-btn ${isBurning ? 'is-burning' : ''}`}
                    aria-label={t('ritual.burnBtn')}
                    title={t('ritual.burnBtn')}
                  >
                    <Flame size={16} />
                    <span>{isBurning ? t('ritual.burning') : t('ritual.burnBtn')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          <div className="ritual-ashes-state">
            <div className="ashes-icon-wrap">
              <Sparkles size={36} className="text-amber-400" />
            </div>
            <h3 className="ashes-title">{t('ritual.ashesTitle')}</h3>
            <p className="ashes-description">
              {t('ritual.ashesDesc')}
            </p>
            <div className="ashes-actions">
              <button onClick={handleReset} className="burn-another-btn">
                <RefreshCw size={15} />
                <span>{t('ritual.anotherBtn')}</span>
              </button>
              <button onClick={onClose} className="peace-btn">
                {t('ritual.walkPeace')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
