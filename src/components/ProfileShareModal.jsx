import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Copy,
  Check,
  Share2,
  Download,
  ExternalLink,
  Lock,
  Sparkles
} from 'lucide-react';
import SoulAvatar, { getThemeObj, getMoodMeta } from './SoulAvatar';
import { buildPublicProfileUrl } from '../utils/api';
import { formatNumber } from '../utils/formatters';

export default function ProfileShareModal({
  isOpen,
  profile,
  stats,
  onClose,
  onPreviewPublic,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  if (!isOpen || !profile) return null;

  const profileUrl = buildPublicProfileUrl(profile.username);
  const themeObj = getThemeObj(profile.avatarTheme);
  const moodMeta = getMoodMeta(profile.mood);
  const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = () => {
    if (!profileUrl) return;
    navigator.clipboard.writeText(profileUrl);
    setCopied(true);
    onToast?.(t('profileShare.toastLinkCopied'));
    setTimeout(() => setCopied(false), 2200);
  };

  const handleNativeShare = async () => {
    if (!hasNativeShare) {
      handleCopy();
      return;
    }
    try {
      await navigator.share({
        title: `${profile.displayName} (@${profile.username}) — Echoes of the Heart`,
        text: profile.bio || 'Where Unspoken Words Finally Find Peace.',
        url: profileUrl
      });
    } catch {}
  };

  const handleDownloadCard = () => {
    setIsExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');

      // Deep Midnight background
      const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
      bg.addColorStop(0, '#0E0E19');
      bg.addColorStop(0.55, '#17141C');
      bg.addColorStop(1, '#090910');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);

      // Soft Glow Orb
      const orb = ctx.createRadialGradient(540, 380, 40, 540, 380, 460);
      orb.addColorStop(0, profile.avatarAccent ? `${profile.avatarAccent}33` : 'rgba(255,112,79,0.22)');
      orb.addColorStop(1, 'rgba(14,14,25,0)');
      ctx.fillStyle = orb;
      ctx.fillRect(0, 0, 1080, 1350);

      // Outer border
      ctx.strokeStyle = 'rgba(255, 112, 79, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(56, 56, 968, 1238);

      // Brand header
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FF704F';
      ctx.font = 'bold 28px "Cinzel", Georgia, serif';
      ctx.fillText('ECHOES OF THE HEART', 540, 155);

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '20px "Poppins", sans-serif';
      ctx.fillText('ANONYMOUS SOUL SANCTUARY', 540, 195);

      // Avatar circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(540, 400, 128, 0, Math.PI * 2);
      ctx.fillStyle = '#261C47';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = profile.avatarAccent || '#FF704F';
      ctx.stroke();
      ctx.restore();

      // Inner glyph
      ctx.fillStyle = '#F8F7FA';
      ctx.font = '76px sans-serif';
      ctx.fillText(moodMeta.emoji || '🌙', 540, 426);

      // Display name & handle
      ctx.fillStyle = '#F8F7FA';
      ctx.font = 'bold 52px "Poppins", sans-serif';
      ctx.fillText(profile.displayName || 'Midnight Soul', 540, 615);

      ctx.fillStyle = profile.avatarAccent || '#FF704F';
      ctx.font = '500 30px "Poppins", sans-serif';
      ctx.fillText(`@${profile.username}`, 540, 668);

      // Bio wrapped
      ctx.fillStyle = '#CBD5E1';
      ctx.font = 'italic 30px "Playfair Display", Georgia, serif';
      const bioText = `"${profile.bio || 'Carrying quiet thoughts into the night.'}"`;
      const words = bioText.split(' ');
      let line = '';
      let y = 770;
      for (let i = 0; i < words.length; i++) {
        const test = line + words[i] + ' ';
        if (ctx.measureText(test).width > 780 && i > 0) {
          ctx.fillText(line.trim(), 540, y);
          line = words[i] + ' ';
          y += 48;
        } else {
          line = test;
        }
      }
      ctx.fillText(line.trim(), 540, y);

      // Stats pill line
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '500 24px "Poppins", sans-serif';
      const sLine = `${stats?.echoes || 0} Echoes   •   ${stats?.reflections || 0} Reflections   •   ${stats?.connections || 0} Connections`;
      ctx.fillText(sLine, 540, 995);

      // Tagline footer
      ctx.fillStyle = '#F8F7FA';
      ctx.font = 'italic 26px "Playfair Display", Georgia, serif';
      ctx.fillText('Where Unspoken Words Finally Find Peace.', 540, 1185);

      ctx.fillStyle = '#6B7280';
      ctx.font = '20px "Poppins", sans-serif';
      ctx.fillText(`/profile/@${profile.username}`, 540, 1235);

      const a = document.createElement('a');
      a.download = `echoes-profile-${profile.username}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      onToast?.(t('profileShare.toastCardDownloaded'));
    } catch (err) {
      console.error(err);
      onToast?.(t('common.errorGeneric'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="myecho-submodal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('profileShare.title')}>
      <div className="myecho-submodal-panel profile-share-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submodal-header">
          <div className="submodal-title-group">
            <Share2 size={18} className="text-accent" />
            <h3>{t('profileShare.title')}</h3>
          </div>
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="submodal-scroll-body">
          {(!profile.isPublic || !profile.allowSharing) && (
            <div className="share-privacy-banner">
              <Lock size={15} />
              <span>{t('profileShare.privacyBanner')}</span>
            </div>
          )}

          {/* Premium Branding Share Card Preview */}
          <div
            className="profile-share-card-preview"
            style={{
              '--card-accent': profile.avatarAccent || '#FF704F',
              '--card-glow': themeObj.glow
            }}
          >
            <div className="share-card-brand-top">
              <Sparkles size={13} />
              <span>{t('brand.fullName')}</span>
            </div>

            <div className="share-card-avatar-wrap">
              <SoulAvatar
                themeId={profile.avatarTheme}
                patternId={profile.avatarPattern}
                accent={profile.avatarAccent}
                size="lg"
              />
            </div>

            <h4 className="share-card-name">{profile.displayName}</h4>
            <span className="share-card-handle">@{profile.username}</span>

            {profile.bio && (
              <p className="share-card-bio">&ldquo;{profile.bio}&rdquo;</p>
            )}

            <div className="share-card-stats-line">
              <span><strong>{formatNumber(stats?.echoes || 0, i18n.language)}</strong> {t('myEcho.statEchoes')}</span>
              <span>&middot;</span>
              <span><strong>{formatNumber(stats?.reflections || 0, i18n.language)}</strong> {t('myEcho.statReflections')}</span>
              <span>&middot;</span>
              <span><strong>{formatNumber(stats?.connections || 0, i18n.language)}</strong> {t('myEcho.statConnections')}</span>
            </div>

            <div className="share-card-tagline">
              &ldquo;{t('brand.tagline')}&rdquo;
            </div>
          </div>

          {/* Copy Profile Link */}
          <div className="share-link-row">
            <input type="text" readOnly value={profileUrl} aria-label={t('profileShare.copyLink')} dir="ltr" />
            <button type="button" onClick={handleCopy} className={copied ? 'copied' : ''}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? t('common.copied') : t('profileShare.copyLink')}</span>
            </button>
          </div>

          {/* Action Grid */}
          <div className="share-profile-actions-grid">
            {hasNativeShare && (
              <button type="button" className="share-action-pill primary" onClick={handleNativeShare}>
                <Share2 size={15} />
                <span>{t('profileShare.shareVia')}</span>
              </button>
            )}
            <button type="button" className="share-action-pill" onClick={handleDownloadCard} disabled={isExporting}>
              <Download size={15} />
              <span>{isExporting ? t('profileShare.downloading') : t('profileShare.downloadCard')}</span>
            </button>
            {onPreviewPublic && (
              <button
                type="button"
                className="share-action-pill"
                onClick={() => {
                  onClose();
                  onPreviewPublic(profile.username);
                }}
              >
                <ExternalLink size={15} />
                <span>{t('profileShare.previewPublic')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
