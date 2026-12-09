import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Settings,
  ShieldCheck,
  ShieldBan,
  VolumeX,
  Key,
  Eye,
  EyeOff,
  Copy,
  Check,
  Download,
  RefreshCw,
  AlertTriangle,
  Globe,
  Lock,
  Share2,
  Loader2,
  Languages
} from 'lucide-react';
import LanguageSettingsSection from './LanguageSettingsSection';
import { formatDateShort } from '../utils/formatters';
import {
  getAnonymousIdentity,
  generateRecoveryKey,
  recoverAnonymousIdentity,
  resetAnonymousIdentity,
  regenerateIdentitySecretInDb,
  updateMyEchoProfileInDb,
  fetchSafetyLists,
  unblockUserInDb,
  unmuteUserInDb
} from '../utils/api';

export default function ProfileSettingsModal({
  isOpen,
  profile,
  onClose,
  onProfileSaved,
  onIdentityChanged,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [section, setSection] = useState('identity'); // 'identity' | 'privacy' | 'language'
  const [identity, setIdentity] = useState(() => getAnonymousIdentity());
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Restore state
  const [recoveryInput, setRecoveryInput] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');

  // Regenerate confirmation state
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Privacy & Safety quick toggles + block/mute management
  const [isUpdatingPrivacy, setIsUpdatingPrivacy] = useState(false);
  const [safetyLists, setSafetyLists] = useState({ blocked: [], muted: [] });
  const [loadingSafety, setLoadingSafety] = useState(false);

  const loadSafetyLists = useCallback(async () => {
    setLoadingSafety(true);
    try {
      const res = await fetchSafetyLists();
      if (res.success) {
        setSafetyLists({
          blocked: res.blocked || [],
          muted: res.muted || []
        });
      }
    } finally {
      setLoadingSafety(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && section === 'privacy') {
      loadSafetyLists();
    }
  }, [isOpen, section, loadSafetyLists]);

  const recoveryKeyString = useMemo(() => {
    if (!identity?.identityId || !identity?.identitySecret) return '';
    return generateRecoveryKey(identity.identityId, identity.identitySecret);
  }, [identity]);

  if (!isOpen) return null;

  const handleCopyKey = () => {
    if (!recoveryKeyString) return;
    navigator.clipboard.writeText(recoveryKeyString);
    setCopiedKey(true);
    onToast?.(t('settings.toastKeyCopied'));
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const handleDownloadKey = () => {
    if (!recoveryKeyString) return;
    const blob = new Blob([
      `ECHOES OF THE HEART — PRIVATE IDENTITY RECOVERY KEY\n` +
      `====================================================\n` +
      `Profile: @${profile?.username || 'anonymous'}\n` +
      `Recovery Key: ${recoveryKeyString}\n` +
      `Exported: ${new Date().toISOString()}\n\n` +
      `KEEP THIS FILE COMPLETELY PRIVATE.\n` +
      `Anyone with this key can restore your anonymous Echoes, Moments, Saved items,\n` +
      `and Reflections. Echoes cannot recover your account if both browser storage\n` +
      `and this recovery key are lost.`
    ], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `echoes-recovery-${profile?.username || 'soul'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.(t('settings.toastKeyExported'));
  };

  const handleRegenerateKey = async () => {
    setIsRegenerating(true);
    try {
      const res = await regenerateIdentitySecretInDb();
      if (res.success) {
        setIdentity(getAnonymousIdentity());
        setShowKey(true);
        setConfirmRegen(false);
        onToast?.(t('settings.toastKeyRotated'));
      } else {
        onToast?.(res.error || t('common.errorGeneric'));
      }
    } catch (err) {
      onToast?.(err.message || t('common.errorGeneric'));
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRestore = async (e) => {
    e.preventDefault();
    if (!recoveryInput.trim()) return;
    setIsRecovering(true);
    setRecoveryError('');
    try {
      const res = await recoverAnonymousIdentity(recoveryInput.trim());
      if (res.success) {
        setIdentity(getAnonymousIdentity());
        setRecoveryInput('');
        onToast?.(t('settings.toastRestored'));
        onIdentityChanged?.();
        onClose();
      } else {
        setRecoveryError(res.error || t('common.errorGeneric'));
      }
    } catch (err) {
      setRecoveryError(err.message || t('common.errorGeneric'));
    } finally {
      setIsRecovering(false);
    }
  };

  const handleReset = () => {
    if (window.confirm(t('settings.confirmReset'))) {
      resetAnonymousIdentity();
      setIdentity(getAnonymousIdentity());
      onToast?.(t('settings.toastFreshIdentity'));
      onIdentityChanged?.();
      onClose();
    }
  };

  const togglePrivacyField = async (field, value) => {
    setIsUpdatingPrivacy(true);
    const res = await updateMyEchoProfileInDb({ [field]: value });
    setIsUpdatingPrivacy(false);
    if (res.success && res.profile) {
      onProfileSaved?.(res.profile);
      onToast?.(t('settings.toastPrivacySaved'));
    } else {
      onToast?.(res.error || t('common.errorGeneric'));
    }
  };

  return (
    <div className="myecho-submodal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('settings.title')}>
      <div className="myecho-submodal-panel settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submodal-header">
          <div className="submodal-title-group">
            <Settings size={18} className="text-accent" />
            <h3>{t('settings.title')}</h3>
          </div>
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="edit-section-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={section === 'identity'}
            className={`edit-sec-tab ${section === 'identity' ? 'active' : ''}`}
            onClick={() => setSection('identity')}
          >
            {t('settings.tabIdentity')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'privacy'}
            className={`edit-sec-tab ${section === 'privacy' ? 'active' : ''}`}
            onClick={() => setSection('privacy')}
          >
            {t('settings.tabPrivacy')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'language'}
            data-settings-tab="language"
            className={`edit-sec-tab ${section === 'language' ? 'active' : ''}`}
            onClick={() => setSection('language')}
          >
            <Languages size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} />
            {t('settings.tabLanguage')}
          </button>
        </div>

        <div className="submodal-scroll-body">
          {section === 'identity' && (
            <div className="settings-stack">
              {/* Explanation Banner */}
              <div className="settings-info-box">
                <div className="settings-info-head">
                  <ShieldCheck size={18} className="text-emerald-400" />
                  <h4>{t('settings.whyKeyTitle')}</h4>
                </div>
                <p>{t('settings.whyKeyDesc')}</p>
                <p className="settings-warning-note">
                  <AlertTriangle size={14} />
                  <span>{t('settings.whyKeyWarn')}</span>
                </p>
              </div>

              {/* View / Copy / Export Key */}
              <div className="settings-key-panel">
                <div className="key-panel-title-row">
                  <span className="key-panel-label">
                    <Key size={14} className="text-amber-400" />
                    {t('settings.backupKeyLabel')}
                  </span>
                  <span className="key-never-share">{t('settings.neverShare')}</span>
                </div>

                <div className="settings-key-box">
                  <code className="settings-key-code" dir="ltr">
                    {showKey ? recoveryKeyString : '••••••••••••••••••••••••••••••••••••••••••••••••'}
                  </code>
                  <div className="settings-key-actions">
                    <button
                      type="button"
                      className="key-icon-btn"
                      onClick={() => setShowKey(!showKey)}
                      title={showKey ? t('common.close') : t('common.loading')}
                    >
                      {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button
                      type="button"
                      className="key-icon-btn"
                      onClick={handleCopyKey}
                      title={t('common.copy')}
                    >
                      {copiedKey ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
                    </button>
                    <button
                      type="button"
                      className="key-icon-btn"
                      onClick={handleDownloadKey}
                      title={t('share.downloadCard')}
                    >
                      <Download size={15} />
                    </button>
                  </div>
                </div>

                {/* Secure Key Regeneration */}
                {!confirmRegen ? (
                  <button
                    type="button"
                    className="regen-trigger-btn"
                    onClick={() => setConfirmRegen(true)}
                  >
                    <RefreshCw size={13} />
                    <span>{t('settings.regenBtn')}</span>
                  </button>
                ) : (
                  <div className="regen-confirm-box">
                    <p>{t('settings.regenWarn')}</p>
                    <div className="regen-confirm-actions">
                      <button
                        type="button"
                        className="submodal-btn-secondary compact"
                        onClick={() => setConfirmRegen(false)}
                        disabled={isRegenerating}
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        className="submodal-btn-primary compact"
                        onClick={handleRegenerateKey}
                        disabled={isRegenerating}
                      >
                        {isRegenerating ? <Loader2 size={13} className="animate-spin" /> : t('settings.confirmRotate')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Restore Identity Form */}
              <div className="settings-restore-box">
                <h5>{t('settings.restoreHeading')}</h5>
                <form onSubmit={handleRestore} className="settings-restore-form">
                  <input
                    type="text"
                    placeholder={t('settings.restorePlaceholder')}
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                  />
                  <button type="submit" disabled={isRecovering || !recoveryInput.trim()}>
                    {isRecovering ? t('settings.restoring') : t('settings.restoreBtn')}
                  </button>
                </form>
                {recoveryError && <p className="settings-error-text">{recoveryError}</p>}
              </div>

              <div className="settings-footer-meta">
                <span>
                  {t('settings.memberSince', {
                    date: formatDateShort(profile?.memberSince || identity?.createdAt || Date.now(), i18n.language)
                  })}
                </span>
                <button type="button" className="reset-link-danger" onClick={handleReset}>
                  {t('settings.startFresh')}
                </button>
              </div>
            </div>
          )}

          {section === 'privacy' && (
            <div className="settings-stack">
              <div
                className="privacy-toggle-card"
                onClick={() => !isUpdatingPrivacy && togglePrivacyField('isPublic', !profile?.isPublic)}
              >
                <div className="privacy-toggle-info">
                  <div className="privacy-toggle-title">
                    {profile?.isPublic !== false ? <Globe size={16} className="text-emerald-400" /> : <Lock size={16} className="text-amber-400" />}
                    <span>{profile?.isPublic !== false ? t('settings.publicProfileOn') : t('settings.privateProfileOn')}</span>
                  </div>
                  <p>{t('settings.publicProfileDesc')}</p>
                </div>
                <div className={`sanctuary-switch ${profile?.isPublic !== false ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
              </div>

              <div
                className="privacy-toggle-card"
                onClick={() => !isUpdatingPrivacy && togglePrivacyField('allowSharing', !profile?.allowSharing)}
              >
                <div className="privacy-toggle-info">
                  <div className="privacy-toggle-title">
                    <Share2 size={16} className="text-sky-400" />
                    <span>{t('settings.allowSharing')}</span>
                  </div>
                  <p>{t('settings.allowSharingDesc', { username: profile?.username || 'soul' })}</p>
                </div>
                <div className={`sanctuary-switch ${profile?.allowSharing !== false ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
              </div>

              <div
                className="privacy-toggle-card"
                onClick={() => !isUpdatingPrivacy && togglePrivacyField('allowMoments', !profile?.allowMoments)}
              >
                <div className="privacy-toggle-info">
                  <div className="privacy-toggle-title">
                    <Eye size={16} className="text-rose-400" />
                    <span>{t('settings.publicMoments')}</span>
                  </div>
                  <p>{t('settings.publicMomentsDesc')}</p>
                </div>
                <div className={`sanctuary-switch ${profile?.allowMoments !== false ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
              </div>

              {/* Priority 1: Blocked & Muted Souls Management */}
              <div className="safety-management-box">
                <div className="safety-mgmt-head">
                  <ShieldBan size={15} style={{ color: '#FF704F' }} />
                  <h5>{t('settings.blockedHeading', { count: safetyLists.blocked.length })}</h5>
                </div>
                {loadingSafety ? (
                  <p className="safety-mgmt-empty">{t('settings.loadingSafety')}</p>
                ) : safetyLists.blocked.length === 0 ? (
                  <p className="safety-mgmt-empty">{t('settings.emptyBlocked')}</p>
                ) : (
                  <div className="safety-mgmt-list">
                    {safetyLists.blocked.map((item) => (
                      <div key={item.token} className="safety-mgmt-row">
                        <div>
                          <strong>{item.displayName || t('common.stranger')}</strong>
                          <span>{item.username ? `@${item.username}` : t('myEcho.anonymousSoul')}</span>
                        </div>
                        <button
                          type="button"
                          className="myecho-btn-ghost compact"
                          onClick={async () => {
                            const res = await unblockUserInDb(item.token);
                            if (res.success) {
                              setSafetyLists((prev) => ({
                                ...prev,
                                blocked: prev.blocked.filter((b) => b.token !== item.token)
                              }));
                              onToast?.(t('settings.toastUnblocked'));
                              window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                            }
                          }}
                        >
                          {t('settings.unblock')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="safety-management-box">
                <div className="safety-mgmt-head">
                  <VolumeX size={15} style={{ color: '#9CA3AF' }} />
                  <h5>{t('settings.mutedHeading', { count: safetyLists.muted.length })}</h5>
                </div>
                {loadingSafety ? (
                  <p className="safety-mgmt-empty">{t('settings.loadingMuted')}</p>
                ) : safetyLists.muted.length === 0 ? (
                  <p className="safety-mgmt-empty">{t('settings.emptyMuted')}</p>
                ) : (
                  <div className="safety-mgmt-list">
                    {safetyLists.muted.map((item) => (
                      <div key={item.token} className="safety-mgmt-row">
                        <div>
                          <strong>{item.displayName || t('common.stranger')}</strong>
                          <span>{item.username ? `@${item.username}` : t('myEcho.anonymousSoul')}</span>
                        </div>
                        <button
                          type="button"
                          className="myecho-btn-ghost compact"
                          onClick={async () => {
                            const res = await unmuteUserInDb(item.token);
                            if (res.success) {
                              setSafetyLists((prev) => ({
                                ...prev,
                                muted: prev.muted.filter((m) => m.token !== item.token)
                              }));
                              onToast?.(t('settings.toastUnmuted'));
                              window.dispatchEvent(new CustomEvent('echoes:safety-updated'));
                            }
                          }}
                        >
                          {t('settings.unmute')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'language' && (
            <LanguageSettingsSection onToast={onToast} />
          )}
        </div>
      </div>
    </div>
  );
}
