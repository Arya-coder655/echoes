import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Smartphone } from 'lucide-react';
import confetti from 'canvas-confetti';
import { formatCurrency } from '../utils/formatters';

const UPI_ID = '9322794668-3@ybl';
const PAYEE_NAME = 'Arya More';

export default function BeerEasterEggModal({ isOpen, onClose }) {
  const { t, i18n } = useTranslation();
  const [selectedAmount, setSelectedAmount] = useState(150);
  const [hasPaid, setHasPaid] = useState(false);
  const [isSadDismissing, setIsSadDismissing] = useState(false);

  if (!isOpen) return null;

  const upiLink = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(PAYEE_NAME)}&cu=INR&am=${selectedAmount}&tn=${encodeURIComponent('Buy a beer for Arya More')}`;
  // High-contrast, clean black-on-white QR code that 100% of Indian UPI apps scan instantly
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(upiLink)}`;

  const handlePayViaApp = () => {
    setHasPaid(true);
    try {
      confetti({
        particleCount: 75,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#ffd166', '#f4a261', '#e76f51', '#2a9d8f', '#ffffff']
      });
    } catch {
      // safe fallback
    }

    // On mobile devices, this opens the UPI chooser (GPay / PhonePe / Paytm / BHIM)
    window.location.href = upiLink;
  };

  const handleDirectClose = () => {
    if (onClose) {
      onClose(hasPaid);
    }
  };

  const handleMaybeNextTime = () => {
    if (hasPaid) {
      handleDirectClose();
      return;
    }
    // Minimal sad micro-animation on the card before closing
    setIsSadDismissing(true);
    setTimeout(() => {
      setIsSadDismissing(false);
      if (onClose) {
        onClose(false);
      }
    }, 450);
  };

  return (
    <div className="beer-modal-backdrop" onClick={handleDirectClose}>
      <div 
        className={`beer-modal-card ${isSadDismissing ? 'beer-card-sad-exit' : ''}`} 
        onClick={(e) => e.stopPropagation()}
      >
        <button 
          className="beer-modal-close-btn" 
          onClick={handleDirectClose} 
          aria-label={t('common.close')}
          title={t('common.close')}
        >
          <X size={18} />
        </button>

        <div className="beer-card-badge">
          {isSadDismissing ? t('beer.sadBadge') : t('beer.foundBadge')}
        </div>

        <h2 className="beer-card-heading">
          {isSadDismissing ? t('beer.sadGreeting') : t('beer.greeting')}
        </h2>
        <p className="beer-card-roles">
          {isSadDismissing ? t('beer.sadRoles') : t('beer.roles')}
        </p>

        <div className="beer-card-divider" />

        <div className="beer-card-section">
          <h3 className="beer-section-title">
            <span className="beer-section-emoji">{isSadDismissing ? '🥺💧' : '🍻'}</span> 
            <span>{isSadDismissing ? t('beer.sadTitle') : t('beer.askTitle')}</span>
          </h3>
          <p className="beer-section-desc">
            {isSadDismissing 
              ? t('beer.sadDesc') 
              : t('beer.askDesc')}
          </p>

          {/* Amount Selection */}
          <div className="beer-amount-selector">
            <button
              type="button"
              onClick={() => setSelectedAmount(90)}
              className={`beer-amount-pill ${selectedAmount === 90 ? 'active' : ''}`}
            >
              🍺 {formatCurrency(90, 'INR', i18n.language)}
            </button>
            <button
              type="button"
              onClick={() => setSelectedAmount(150)}
              className={`beer-amount-pill ${selectedAmount === 150 ? 'active' : ''}`}
            >
              🍻 {formatCurrency(150, 'INR', i18n.language)}
            </button>
            <button
              type="button"
              onClick={() => setSelectedAmount(250)}
              className={`beer-amount-pill ${selectedAmount === 250 ? 'active' : ''}`}
            >
              🌟 {formatCurrency(250, 'INR', i18n.language)}
            </button>
          </div>

          {/* ALWAYS-VISIBLE UPI QR CODE (Phone number hidden from text) */}
          <div className="beer-qr-card">
            <div className="beer-qr-img-wrapper">
              <img 
                src={qrCodeUrl} 
                alt={`UPI QR Code (${formatCurrency(selectedAmount, 'INR', i18n.language)})`} 
                className="beer-qr-image"
                loading="eager"
              />
            </div>
            <p className="beer-qr-caption">
              GPay, PhonePe, Paytm · <strong>{formatCurrency(selectedAmount, 'INR', i18n.language)}</strong>
            </p>
          </div>

          {/* Mobile 1-Tap App Payment Button */}
          <button 
            type="button" 
            onClick={handlePayViaApp} 
            className="beer-cta-button"
          >
            <Smartphone size={17} />
            <span>{t('beer.openUpi')}</span>
          </button>

          {/* Minimal "Maybe next time" button */}
          <button 
            type="button" 
            onClick={handleMaybeNextTime}
            className="beer-maybe-later-btn"
          >
            <span>{t('beer.maybeLater')}</span>
          </button>
        </div>

        <p className="beer-card-footer-note">
          {t('beer.footerNote')}
        </p>
      </div>
    </div>
  );
}
