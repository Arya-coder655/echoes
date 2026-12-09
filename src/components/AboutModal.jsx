import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, ShieldCheck, Heart, Sparkles, Feather, Users } from 'lucide-react';

export default function AboutModal({ isOpen, onClose, onOpenBeer }) {
  const { t } = useTranslation();
  if (!isOpen) return null;

  return (
    <div className="about-modal-backdrop" onClick={onClose}>
      <div className="about-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="about-modal-header">
          <div className="about-title-row">
            <div className="about-icon-circle">
              <Heart size={20} className="text-accent" />
            </div>
            <div>
              <h2 className="about-title">{t('about.title')}</h2>
              <span className="about-subtitle">{t('about.subtitle')}</span>
            </div>
          </div>
          <button className="about-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={20} />
          </button>
        </div>

        <div className="about-body-content">
          <p className="about-lead">{t('about.lead')}</p>

          <p className="about-paragraph">{t('about.paragraph')}</p>

          <div className="about-pillars-grid">
            <div className="about-pillar-card">
              <ShieldCheck size={24} className="pillar-icon text-emerald-400" />
              <h4 className="pillar-title">{t('about.pillar1Title')}</h4>
              <p className="pillar-desc">{t('about.pillar1Desc')}</p>
            </div>

            <div className="about-pillar-card">
              <Feather size={24} className="pillar-icon text-amber-400" />
              <h4 className="pillar-title">{t('about.pillar2Title')}</h4>
              <p className="pillar-desc">{t('about.pillar2Desc')}</p>
            </div>

            <div className="about-pillar-card">
              <Users size={24} className="pillar-icon text-indigo-400" />
              <h4 className="pillar-title">{t('about.pillar3Title')}</h4>
              <p className="pillar-desc">{t('about.pillar3Desc')}</p>
            </div>
          </div>

          <div className="about-guidelines-box">
            <h4 className="guidelines-title">
              <Sparkles size={16} /> {t('about.principlesTitle')}
            </h4>
            <ul className="guidelines-list">
              <li>{t('about.principle1')}</li>
              <li>{t('about.principle2')}</li>
              <li>{t('about.principle3')}</li>
            </ul>
          </div>
        </div>

        <div className="about-modal-footer">
          {onOpenBeer && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBeer();
              }}
              className="about-beer-pill-btn"
              title={t('nav.beerTip')}
            >
              <span>🍺</span>
              <span>{t('about.meetCreator')}</span>
            </button>
          )}
          <button onClick={onClose} className="about-understand-btn">
            {t('about.cta')}
          </button>
        </div>
      </div>
    </div>
  );
}
