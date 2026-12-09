import React from 'react';
import { useTranslation } from 'react-i18next';
import { 
  X, 
  Download, 
  Smartphone, 
  Share, 
  PlusSquare, 
  Sparkles, 
  CloudRain, 
  ShieldCheck, 
  ArrowRight,
  CheckCircle2
} from 'lucide-react';

export default function InstallAppModal({
  isOpen,
  onClose,
  hasNativePrompt,
  isIOS,
  isInstalled,
  onTriggerInstall,
  onToast
}) {
  const { t } = useTranslation();
  if (!isOpen) return null;

  const handleNativeInstall = async () => {
    await onTriggerInstall((msg) => {
      onToast?.(msg);
      onClose();
    });
  };

  return (
    <div className="install-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="install-modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="install-modal-close" onClick={onClose} aria-label={t('common.close')}>
          <X size={18} />
        </button>

        {/* Brand Icon & Ambient Glow */}
        <div className="install-app-icon-wrap">
          <div className="install-app-icon-glow" />
          <img 
            src={`${import.meta.env.BASE_URL}pwa-192x192.png`} 
            alt={t('brand.name')} 
            className="install-app-icon-img"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = `${import.meta.env.BASE_URL}brand-art.jpg`;
            }}
          />
        </div>

        <h3 className="install-modal-title">{t('install.title')}</h3>
        <p className="install-modal-desc">
          {t('install.desc')}
        </p>

        {/* Feature Pills */}
        <div className="install-features-row">
          <div className="install-feature-pill">
            <Sparkles size={13} className="text-amber-400" />
            <span>{t('install.pillWindow')}</span>
          </div>
          <div className="install-feature-pill">
            <CloudRain size={13} className="text-sky-400" />
            <span>{t('install.pillOffline')}</span>
          </div>
          <div className="install-feature-pill">
            <ShieldCheck size={13} className="text-emerald-400" />
            <span>{t('install.pillAnon')}</span>
          </div>
        </div>

        {/* State 1: Already Installed */}
        {isInstalled ? (
          <div className="install-already-installed">
            <CheckCircle2 size={24} className="text-emerald-400" />
            <div>
              <h4 className="install-installed-heading">{t('install.installedTitle')}</h4>
              <p className="install-installed-sub">{t('install.installedSub')}</p>
            </div>
          </div>
        ) : hasNativePrompt ? (
          /* State 2: 1-Click Native Install (Android / Desktop Chrome / Edge) */
          <div className="install-native-action-wrap">
            <button 
              type="button" 
              className="install-cta-btn"
              onClick={handleNativeInstall}
            >
              <Download size={18} />
              <span>{t('install.installBtn')}</span>
              <ArrowRight size={16} />
            </button>
            <span className="install-native-hint">
              {t('install.installHint')}
            </span>
          </div>
        ) : isIOS ? (
          /* State 3: iOS Safari Instructions (iPhone / iPad) */
          <div className="install-ios-instructions">
            <div className="install-ios-header">
              <Smartphone size={16} className="text-amber-400" />
              <span>{t('install.iosTitle')}</span>
            </div>

            <ol className="install-ios-steps">
              <li className="install-ios-step">
                <span className="step-num">1</span>
                <span className="step-text">
                  <strong>Share</strong> <Share size={15} className="inline-icon text-sky-400" />
                </span>
              </li>
              <li className="install-ios-step">
                <span className="step-num">2</span>
                <span className="step-text">
                  <strong>{t('install.installBtn')}</strong> <PlusSquare size={15} className="inline-icon text-amber-400" />
                </span>
              </li>
              <li className="install-ios-step">
                <span className="step-num">3</span>
                <span className="step-text">
                  <strong>{t('common.confirm')}</strong>
                </span>
              </li>
            </ol>
          </div>
        ) : (
          /* State 4: Desktop Browser Instructions */
          <div className="install-desktop-instructions">
            <div className="install-desktop-header">
              <Download size={16} className="text-amber-400" />
              <span>{t('install.desktopTitle')}</span>
            </div>
            <p className="install-desktop-text">
              {t('install.installHint')} <span className="inline-code">⊕</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
