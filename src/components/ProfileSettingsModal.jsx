import React, { useState, useMemo } from 'react';
import {
  X,
  Settings,
  ShieldCheck,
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
  Loader2
} from 'lucide-react';
import {
  getAnonymousIdentity,
  generateRecoveryKey,
  recoverAnonymousIdentity,
  resetAnonymousIdentity,
  regenerateIdentitySecretInDb,
  updateMyEchoProfileInDb
} from '../utils/api';

export default function ProfileSettingsModal({
  isOpen,
  profile,
  onClose,
  onProfileSaved,
  onIdentityChanged,
  onToast
}) {
  const [section, setSection] = useState('identity'); // 'identity' | 'privacy'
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

  // Privacy quick toggles
  const [isUpdatingPrivacy, setIsUpdatingPrivacy] = useState(false);

  const recoveryKeyString = useMemo(() => {
    if (!identity?.identityId || !identity?.identitySecret) return '';
    return generateRecoveryKey(identity.identityId, identity.identitySecret);
  }, [identity]);

  if (!isOpen) return null;

  const handleCopyKey = () => {
    if (!recoveryKeyString) return;
    navigator.clipboard.writeText(recoveryKeyString);
    setCopiedKey(true);
    onToast?.('Recovery key copied. Store it in a safe, private place.');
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
    onToast?.('Recovery key exported safely.');
  };

  const handleRegenerateKey = async () => {
    setIsRegenerating(true);
    try {
      const res = await regenerateIdentitySecretInDb();
      if (res.success) {
        setIdentity(getAnonymousIdentity());
        setShowKey(true);
        setConfirmRegen(false);
        onToast?.('New recovery key generated. Your previous key is now invalidated.');
      } else {
        onToast?.(res.error || 'Could not regenerate recovery key.');
      }
    } catch (err) {
      onToast?.(err.message || 'Regeneration failed');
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
        onToast?.('Anonymous identity restored! Reloading your sanctuary...');
        onIdentityChanged?.();
        onClose();
      } else {
        setRecoveryError(res.error || 'Invalid or mismatched recovery key.');
      }
    } catch (err) {
      setRecoveryError(err.message || 'Restoration failed.');
    } finally {
      setIsRecovering(false);
    }
  };

  const handleReset = () => {
    if (window.confirm('Create a fresh anonymous identity? You will lose access to your current Echoes and profile unless you backed up your recovery key.')) {
      resetAnonymousIdentity();
      setIdentity(getAnonymousIdentity());
      onToast?.('Created a brand-new anonymous identity.');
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
      onToast?.('Privacy preference saved.');
    } else {
      onToast?.(res.error || 'Could not update setting');
    }
  };

  return (
    <div className="myecho-submodal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Profile Settings">
      <div className="myecho-submodal-panel settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submodal-header">
          <div className="submodal-title-group">
            <Settings size={18} className="text-accent" />
            <h3>Profile Settings</h3>
          </div>
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="edit-section-tabs">
          <button
            type="button"
            className={`edit-sec-tab ${section === 'identity' ? 'active' : ''}`}
            onClick={() => setSection('identity')}
          >
            Identity &amp; Recovery
          </button>
          <button
            type="button"
            className={`edit-sec-tab ${section === 'privacy' ? 'active' : ''}`}
            onClick={() => setSection('privacy')}
          >
            Sanctuary Privacy
          </button>
        </div>

        <div className="submodal-scroll-body">
          {section === 'identity' && (
            <div className="settings-stack">
              {/* Explanation Banner */}
              <div className="settings-info-box">
                <div className="settings-info-head">
                  <ShieldCheck size={18} className="text-emerald-400" />
                  <h4>Why Your Recovery Key Matters</h4>
                </div>
                <p>
                  Echoes never asks for an email address, phone number, or password. Instead, your profile,
                  published Echoes, Saved Echoes, and Reflections are bound to a private cryptographic key stored in this browser.
                </p>
                <p className="settings-warning-note">
                  <AlertTriangle size={14} />
                  <span>
                    Losing both your browser storage (clearing site data / switching devices) and this recovery key may permanently lose access to your anonymous identity.
                  </span>
                </p>
              </div>

              {/* View / Copy / Export Key */}
              <div className="settings-key-panel">
                <div className="key-panel-title-row">
                  <span className="key-panel-label">
                    <Key size={14} className="text-amber-400" />
                    Private Backup Key
                  </span>
                  <span className="key-never-share">Never share publicly</span>
                </div>

                <div className="settings-key-box">
                  <code className="settings-key-code">
                    {showKey ? recoveryKeyString : '••••••••••••••••••••••••••••••••••••••••••••••••'}
                  </code>
                  <div className="settings-key-actions">
                    <button
                      type="button"
                      className="key-icon-btn"
                      onClick={() => setShowKey(!showKey)}
                      title={showKey ? 'Hide recovery key' : 'Reveal recovery key'}
                    >
                      {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button
                      type="button"
                      className="key-icon-btn"
                      onClick={handleCopyKey}
                      title="Copy recovery key"
                    >
                      {copiedKey ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
                    </button>
                    <button
                      type="button"
                      className="key-icon-btn"
                      onClick={handleDownloadKey}
                      title="Download .txt backup"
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
                    <span>Regenerate Recovery Key</span>
                  </button>
                ) : (
                  <div className="regen-confirm-box">
                    <p>
                      Regenerating rotates your secret while keeping your profile and Echoes intact. Any older recovery key copy will stop working immediately.
                    </p>
                    <div className="regen-confirm-actions">
                      <button
                        type="button"
                        className="submodal-btn-secondary compact"
                        onClick={() => setConfirmRegen(false)}
                        disabled={isRegenerating}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="submodal-btn-primary compact"
                        onClick={handleRegenerateKey}
                        disabled={isRegenerating}
                      >
                        {isRegenerating ? <Loader2 size={13} className="animate-spin" /> : 'Confirm Rotate Key'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Restore Identity Form */}
              <div className="settings-restore-box">
                <h5>Restore Identity from Another Device</h5>
                <form onSubmit={handleRestore} className="settings-restore-form">
                  <input
                    type="text"
                    placeholder="Paste ECHO-REC-... recovery key"
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                  />
                  <button type="submit" disabled={isRecovering || !recoveryInput.trim()}>
                    {isRecovering ? 'Restoring...' : 'Restore'}
                  </button>
                </form>
                {recoveryError && <p className="settings-error-text">{recoveryError}</p>}
              </div>

              <div className="settings-footer-meta">
                <span>Member since {new Date(profile?.memberSince || identity?.createdAt || Date.now()).toLocaleDateString()}</span>
                <button type="button" className="reset-link-danger" onClick={handleReset}>
                  Start Fresh Identity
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
                    <span>{profile?.isPublic !== false ? 'Public Profile Enabled' : 'Private Profile Enabled'}</span>
                  </div>
                  <p>Control whether visitors can read your Echoes &amp; Soul Story when opening your profile link.</p>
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
                    <span>Allow Profile Sharing</span>
                  </div>
                  <p>Allow `/profile/@{profile?.username}` links to resolve publicly.</p>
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
                    <span>Public Echo Moments</span>
                  </div>
                  <p>Show active 24h public Echo Moments on your shared profile.</p>
                </div>
                <div className={`sanctuary-switch ${profile?.allowMoments !== false ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
