import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Signature Soul Loading Sanctuary Animation
 * Features a glowing cosmic orb (#FC2904 / #FF704F), expanding light ring,
 * drifting particles, and gentle breathing cadence respecting prefers-reduced-motion.
 */
export default function CircleLoader({
  message,
  subtext,
  isFullScreen = true
}) {
  const { t } = useTranslation();
  const displayMessage = message || t('system.openingPortal');
  const displaySubtext = subtext === undefined ? t('system.openingSubtext') : subtext;
  return (
    <div
      className={`echoes-circle-loader-backdrop soul-loading-backdrop ${isFullScreen ? 'is-fullscreen' : 'is-inline'}`}
      role="status"
      aria-live="polite"
      aria-label={displayMessage}
    >
      <div className="circle-loader-ambient-glow soul-loader-aura" />

      <div className="circle-loader-card soul-loader-card">
        <div className="circle-loader-graphic-wrap soul-orb-stage">
          {/* Expanding concentric light rings */}
          <span className="soul-expanding-ring ring-a" aria-hidden="true" />
          <span className="soul-expanding-ring ring-b" aria-hidden="true" />

          {/* Subtle orbiting stardust particles */}
          <span className="soul-particle p1" aria-hidden="true" />
          <span className="soul-particle p2" aria-hidden="true" />
          <span className="soul-particle p3" aria-hidden="true" />

          <svg className="circle-loader-svg" viewBox="0 0 100 100" aria-hidden="true">
            <defs>
              <linearGradient id="soulSpinnerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FC2904" />
                <stop offset="55%" stopColor="#FF704F" />
                <stop offset="100%" stopColor="#49358D" />
              </linearGradient>
            </defs>
            <circle className="circle-track-bg" cx="50" cy="50" r="44" />
            <circle
              className="circle-track-spinner"
              cx="50"
              cy="50"
              r="44"
              style={{ stroke: 'url(#soulSpinnerGrad)' }}
            />
          </svg>

          {/* Breathing Soul Orb + Logo */}
          <div className="circle-loader-logo-inner soul-orb-core">
            <img
              src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
              alt="Echoes Logo"
              className="circle-loader-logo-img"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = `${import.meta.env.BASE_URL}brand-art.jpg`;
              }}
            />
          </div>
        </div>

        <div className="circle-loader-text-wrap">
          <h4 className="circle-loader-title">{t('brand.fullName')}</h4>
          <p className="circle-loader-message">{displayMessage}</p>
          {displaySubtext && <span className="circle-loader-subtext">{displaySubtext}</span>}
        </div>
      </div>
    </div>
  );
}
