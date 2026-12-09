import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Flame, 
  Plus, 
  CloudRain, 
  Tv, 
  Menu, 
  X,
  Smartphone,
  User
} from 'lucide-react';
import SoulAvatar from './SoulAvatar';
import { getCachedLocalProfile } from '../utils/api';
import { formatNumber } from '../utils/formatters';

function Navbar({
  onSelectCategory,
  onOpenComposer,
  onOpenAbout,
  onOpenBeer,
  beerSadState = false,
  onOpenMixer,
  onOpenZenCinema,
  onOpenRitual,
  onOpenMyEcho,
  unreadNotifs = 0,
  isAudioPlaying,
  sessionDuration,
  activeSouls = 0,
  isInstallable = true,
  onOpenInstall
}) {
  const { t, i18n } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cachedProfile, setCachedProfile] = useState(() => getCachedLocalProfile());

  useEffect(() => {
    const onUpdated = (e) => {
      if (e?.detail) setCachedProfile(e.detail);
      else setCachedProfile(getCachedLocalProfile());
    };
    window.addEventListener('echoes-profile-updated', onUpdated);
    return () => window.removeEventListener('echoes-profile-updated', onUpdated);
  }, []);

  const handleBrandClick = () => {
    onSelectCategory?.('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="minimal-navbar-wrapper">
      <div className="minimal-navbar-row">
        <div className="minimal-navbar">
          {/* Brand: "Echoes" */}
          <button 
            type="button"
            className="minimal-brand" 
            onClick={handleBrandClick}
            title={t('nav.homeTitle')}
            aria-label={t('nav.homeAria')}
          >
            <span className="brand-dot-pulse" />
            <span className="brand-text-single">{t('brand.name')}</span>
          </button>

          {/* Right: Sanctuary Actions & Interactive Portals */}
          <div className="minimal-actions">
            {/* Zen Cinema Mode */}
            <button
              type="button"
              onClick={onOpenZenCinema}
              className="minimal-icon-btn cinema-hover nav-desktop-only"
              title={t('nav.zenCinemaTitle')}
              aria-label={t('nav.zenCinema')}
            >
              <Tv size={17} />
            </button>

            {/* Sacred Hearth (Burn a Regret) */}
            <button
              type="button"
              onClick={onOpenRitual}
              className="minimal-icon-btn flame-hover nav-desktop-only"
              title={t('nav.sacredHearthTitle')}
              aria-label={t('nav.sacredHearth')}
            >
              <Flame size={17} className="text-amber-400" />
            </button>

            {/* Real Rain Soundscape Lounge */}
            <button
              type="button"
              onClick={onOpenMixer}
              className={`minimal-icon-btn audio-hover ${isAudioPlaying ? 'active-audio' : ''}`}
              title={isAudioPlaying ? t('nav.soundscapeActiveTitle', { duration: sessionDuration }) : t('nav.soundscapeTitle')}
              aria-label={t('nav.soundscapeTitle')}
            >
              <CloudRain size={17} className={isAudioPlaying ? "active-audio-icon text-sky-400" : ""} />
              {isAudioPlaying && <span className="audio-live-dot" />}
            </button>

            {/* Install PWA App (Auto-hidden when in standalone) */}
            {isInstallable && (
              <button
                type="button"
                onClick={onOpenInstall}
                className="minimal-icon-btn install-hover nav-desktop-only"
                title={t('nav.installAppTitle')}
                aria-label={t('nav.installApp')}
              >
                <Smartphone size={17} className="text-amber-400" />
              </button>
            )}

            {/* My Echo Personal Anonymous Space */}
            <button
              type="button"
              onClick={onOpenMyEcho}
              className="my-echo-nav-btn"
              title={cachedProfile ? t('nav.myEchoUserTitle', { username: cachedProfile.username }) : t('nav.myEchoTitle')}
              aria-label={t('nav.myEcho')}
            >
              {cachedProfile ? (
                <SoulAvatar
                  themeId={cachedProfile.avatarTheme}
                  patternId={cachedProfile.avatarPattern}
                  accent={cachedProfile.avatarAccent}
                  size="xs"
                />
              ) : (
                <div className="my-echo-nav-avatar">
                  <User size={15} className="my-echo-nav-user-icon" />
                </div>
              )}
              <span className="my-echo-nav-text">{t('nav.myEcho')}</span>
              {unreadNotifs > 0 && (
                <span className="my-echo-nav-badge" title={t('nav.unreadBadge', { count: unreadNotifs })}>
                  {unreadNotifs > 9 ? '9+' : formatNumber(unreadNotifs, i18n.language)}
                </span>
              )}
            </button>

            {/* New Echo Minimal CTA */}
            <button
              type="button"
              onClick={onOpenComposer}
              className="minimal-cta-btn"
              title={t('nav.echoTitle')}
              aria-label={t('nav.echoTitle')}
            >
              <Plus size={16} />
              <span>{t('nav.echo')}</span>
            </button>

            {/* Mobile Hamburger Menu Toggle */}
            <button
              className="minimal-mobile-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={t('nav.toggleMenu')}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Beer Emoji Duplicate in Header (Outside of Nav Bar) */}
        {onOpenBeer && (
          <button
            type="button"
            onClick={onOpenBeer}
            className={`header-beer-btn ${beerSadState ? 'sad-wobble' : ''}`}
            title={beerSadState ? t('nav.beerSad') : t('nav.beerTip')}
            aria-label={t('nav.beerTip')}
          >
            <span className="beer-emoji-icon">{beerSadState ? '💧' : '🍺'}</span>
          </button>
        )}
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="minimal-mobile-drawer">
          <div className="mobile-interactive-links">
            <button
              onClick={() => {
                onOpenMyEcho();
                setMobileMenuOpen(false);
              }}
              className="mobile-feature-row mobile-my-echo-row"
            >
              <User size={16} className="text-amber-400" />
              <span>{t('nav.mobileMyEcho')}</span>
              {unreadNotifs > 0 && (
                <span className="mobile-unread-pill">{t('nav.mobileNewCount', { count: unreadNotifs })}</span>
              )}
            </button>

            <button
              onClick={() => {
                onOpenZenCinema();
                setMobileMenuOpen(false);
              }}
              className="mobile-feature-row"
            >
              <Tv size={16} className="text-sky-400" />
              <span>{t('nav.mobileZen')}</span>
            </button>

            <button
              onClick={() => {
                onOpenRitual();
                setMobileMenuOpen(false);
              }}
              className="mobile-feature-row"
            >
              <Flame size={16} className="text-rose-400" />
              <span>{t('nav.mobileHearth')}</span>
            </button>

            <button
              onClick={() => {
                onOpenMixer();
                setMobileMenuOpen(false);
              }}
              className="mobile-feature-row"
            >
              <CloudRain size={16} className="text-cyan-400" />
              <span>{t('nav.mobileMixer')} {isAudioPlaying ? `(${sessionDuration})` : ''}</span>
            </button>
          </div>

          <div className="mobile-drawer-bottom">
            {isInstallable && (
              <button
                type="button"
                onClick={() => {
                  onOpenInstall();
                  setMobileMenuOpen(false);
                }}
                className="mobile-drawer-link mobile-install-link"
              >
                <Smartphone size={15} className="text-amber-400" />
                <span>{t('nav.mobileInstall')}</span>
              </button>
            )}

            {onOpenBeer && (
              <button
                type="button"
                onClick={() => {
                  onOpenBeer();
                  setMobileMenuOpen(false);
                }}
                className="mobile-drawer-link mobile-beer-link"
              >
                <span>🍺</span>
                <span>{t('nav.mobileCreator')}</span>
              </button>
            )}

            <button
              onClick={() => {
                onOpenComposer();
                setMobileMenuOpen(false);
              }}
              className="minimal-cta-btn mobile-full-cta"
            >
              <Plus size={16} />
              <span>{t('nav.mobileEchoCta')}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default React.memo(Navbar);
