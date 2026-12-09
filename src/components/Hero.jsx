import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Feather, 
  Heart, 
  Share2, 
  Sparkles, 
  MessageCircle, 
  RefreshCw 
} from 'lucide-react';
import { formatNumber } from '../utils/formatters';

function Hero({ 
  echoes, 
  onOpenComposer, 
  onOpenMixer, 
  onOpenZenCinema, 
  onOpenRitual, 
  activeSouls = null,
  presenceStatus = 'live'
}) {
  const { t, i18n } = useTranslation();
  const [quoteIndex, setQuoteIndex] = useState(0);

  const quotesList = useMemo(() => {
    const raw = t('hero.quotes', { returnObjects: true });
    return Array.isArray(raw) && raw.length > 0 ? raw : [
      '“Some words are too heavy for tongues to speak, yet too loud for hearts to hold in silence.”'
    ];
  }, [t]);

  useEffect(() => {
    const timer = setInterval(() => {
      setQuoteIndex((prev) => (prev + 1) % quotesList.length);
    }, 12000);
    return () => clearInterval(timer);
  }, [quotesList.length]);

  const totalEchoes = echoes.length;
  const totalHearts = useMemo(
    () => echoes.reduce((acc, curr) => acc + (curr.likes || 0), 0),
    [echoes]
  );
  const totalShares = useMemo(
    () => echoes.reduce((acc, curr) => acc + (curr.shares || 0), 0),
    [echoes]
  );

  return (
    <section className="hero-section">
      <div className="hero-glow-blob" />
      <div className="hero-content">
        <div className="hero-badge">
          <Sparkles size={14} className="text-accent" />
          <span>{t('hero.badge')}</span>
          <span className="hero-badge-separator">•</span>
          <span className="hero-badge-souls">
            <span className="candle-flicker">🕯️</span>
            <span>
              {typeof activeSouls === 'number'
                ? t('hero.activeSouls', {
                    count: activeSouls,
                    formattedCount: formatNumber(activeSouls, i18n.language)
                  })
                : (presenceStatus === 'offline' ? t('hero.sanctuaryQuiet') : t('hero.connecting'))}
            </span>
          </span>
        </div>

        <h1 className="hero-title">
          {t('hero.titleLine1')} <br />
          <span className="hero-title-gradient">{t('hero.titleLine2')}</span>
        </h1>

        <p className="hero-description">
          {t('hero.subtitle')}
        </p>

        {/* Rotating Emotional Whisper Quote */}
        <div className="hero-quote-card">
          <div className="quote-icon">
            <Feather size={20} />
          </div>
          <p className="quote-text">{quotesList[quoteIndex % quotesList.length]}</p>
          <button 
            className="quote-refresh-btn"
            onClick={() => setQuoteIndex((prev) => (prev + 1) % quotesList.length)}
            title={t('hero.nextQuote')}
          >
            <RefreshCw size={14} />
          </button>
        </div>

        {/* Stats Strip */}
        <div className="hero-stats-grid">
          <div className="stat-card">
            <div className="stat-icon-wrap stat-echo">
              <MessageCircle size={20} />
            </div>
            <div className="stat-info">
              <span className="stat-number">{formatNumber(totalEchoes, i18n.language)}</span>
              <span className="stat-label">{t('hero.statEchoes')}</span>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon-wrap stat-hearts">
              <Heart size={20} />
            </div>
            <div className="stat-info">
              <span className="stat-number">{formatNumber(totalHearts, i18n.language)}</span>
              <span className="stat-label">{t('hero.statHearts')}</span>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon-wrap stat-shares">
              <Share2 size={20} />
            </div>
            <div className="stat-info">
              <span className="stat-number">{formatNumber(totalShares, i18n.language)}</span>
              <span className="stat-label">{t('hero.statShares')}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default React.memo(Hero);
