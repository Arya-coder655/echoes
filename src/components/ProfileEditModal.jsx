import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Check,
  AlertCircle,
  Loader2,
  Sparkles,
  Lock,
  Globe,
  Share2,
  Eye
} from 'lucide-react';
import SoulAvatar, {
  AVATAR_THEMES,
  AVATAR_PATTERNS,
  AVATAR_ACCENTS,
  PROFILE_MOODS
} from './SoulAvatar';
import { formatNumber } from '../utils/formatters';
import {
  updateMyEchoProfileInDb,
  checkUsernameAvailabilityInDb
} from '../utils/api';

export default function ProfileEditModal({
  isOpen,
  profile,
  onClose,
  onProfileSaved,
  onToast
}) {
  const { t, i18n } = useTranslation();
  const [displayName, setDisplayName] = useState(profile?.displayName || 'Midnight Soul');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [quote, setQuote] = useState(profile?.quote || '');
  const [mood, setMood] = useState(profile?.mood || 'Reflective');
  const [avatarTheme, setAvatarTheme] = useState(profile?.avatarTheme || 'midnight');
  const [avatarPattern, setAvatarPattern] = useState(profile?.avatarPattern || 'orb');
  const [avatarAccent, setAvatarAccent] = useState(profile?.avatarAccent || '#FF704F');
  const [isPublic, setIsPublic] = useState(profile?.isPublic !== false);
  const [allowSharing, setAllowSharing] = useState(profile?.allowSharing !== false);
  const [allowMoments, setAllowMoments] = useState(profile?.allowMoments !== false);

  const [usernameStatus, setUsernameStatus] = useState({ state: 'idle', msg: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [activeSection, setActiveSection] = useState('identity'); // 'identity' | 'avatar' | 'privacy'

  useEffect(() => {
    if (isOpen && profile) {
      setDisplayName(profile.displayName || 'Midnight Soul');
      setUsername(profile.username || '');
      setBio(profile.bio || '');
      setQuote(profile.quote || '');
      setMood(profile.mood || 'Reflective');
      setAvatarTheme(profile.avatarTheme || 'midnight');
      setAvatarPattern(profile.avatarPattern || 'orb');
      setAvatarAccent(profile.avatarAccent || '#FF704F');
      setIsPublic(profile.isPublic !== false);
      setAllowSharing(profile.allowSharing !== false);
      setAllowMoments(profile.allowMoments !== false);
      setUsernameStatus({ state: 'idle', msg: '' });
      setSaveError('');
    }
  }, [isOpen, profile]);

  // Debounced username availability check
  useEffect(() => {
    if (!isOpen) return;
    const clean = username.trim().replace(/^@+/, '').toLowerCase();
    if (!clean || clean === (profile?.username || '').toLowerCase()) {
      setUsernameStatus({ state: 'idle', msg: '' });
      return;
    }

    setUsernameStatus({ state: 'checking', msg: t('profileEdit.checking') });
    const timer = setTimeout(async () => {
      const res = await checkUsernameAvailabilityInDb(clean);
      if (res.valid && res.available) {
        setUsernameStatus({ state: 'available', msg: t('profileEdit.available', { handle: clean }) });
      } else {
        setUsernameStatus({ state: 'unavailable', msg: res.error || t('common.unavailable') });
      }
    }, 380);

    return () => clearTimeout(timer);
  }, [username, isOpen, profile?.username, t]);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    if (usernameStatus.state === 'unavailable') {
      setSaveError(usernameStatus.msg);
      setActiveSection('identity');
      return;
    }

    setIsSaving(true);
    try {
      const res = await updateMyEchoProfileInDb({
        displayName: displayName.trim(),
        username: username.trim().replace(/^@+/, '').toLowerCase(),
        bio: bio.trim(),
        quote: quote.trim(),
        mood,
        avatarTheme,
        avatarPattern,
        avatarAccent,
        isPublic,
        allowSharing,
        allowMoments
      });

      if (!res.success) {
        setSaveError(res.error || 'Could not save profile changes');
        return;
      }

      onProfileSaved?.(res.profile);
      onToast?.(t('profileEdit.toastUpdated'));
      onClose();
    } catch (err) {
      setSaveError(err.message || t('common.errorGeneric'));
    } finally {
      setIsSaving(false);
    }
  };

  const selectedMoodObj = PROFILE_MOODS.find(m => m.id === mood) || PROFILE_MOODS[0];

  return (
    <div className="myecho-submodal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('profileEdit.title')}>
      <div className="myecho-submodal-panel edit-profile-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submodal-header">
          <div className="submodal-title-group">
            <Sparkles size={18} className="text-accent" />
            <h3>{t('profileEdit.title')}</h3>
          </div>
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        {/* Live Profile Preview Strip */}
        <div className="edit-preview-banner">
          <SoulAvatar
            themeId={avatarTheme}
            patternId={avatarPattern}
            accent={avatarAccent}
            size="lg"
          />
          <div className="edit-preview-info">
            <div className="edit-preview-name-row">
              <span className="edit-preview-name">{displayName.trim() || 'Midnight Soul'}</span>
              <span className="edit-preview-mood">{selectedMoodObj.emoji} {t(`moods.${selectedMoodObj.id}.name`, { defaultValue: selectedMoodObj.id })}</span>
            </div>
            <span className="edit-preview-handle">@{username.trim().replace(/^@+/, '').toLowerCase() || 'soul'}</span>
            {bio.trim() && <p className="edit-preview-bio">{bio.trim()}</p>}
          </div>
        </div>

        {/* Section Switcher */}
        <div className="edit-section-tabs">
          <button
            type="button"
            className={`edit-sec-tab ${activeSection === 'identity' ? 'active' : ''}`}
            onClick={() => setActiveSection('identity')}
          >
            {t('profileEdit.tabIdentity')}
          </button>
          <button
            type="button"
            className={`edit-sec-tab ${activeSection === 'avatar' ? 'active' : ''}`}
            onClick={() => setActiveSection('avatar')}
          >
            {t('profileEdit.tabAvatar')}
          </button>
          <button
            type="button"
            className={`edit-sec-tab ${activeSection === 'privacy' ? 'active' : ''}`}
            onClick={() => setActiveSection('privacy')}
          >
            {t('profileEdit.tabPrivacy')}
          </button>
        </div>

        <form onSubmit={handleSave} className="edit-profile-form">
          <div className="submodal-scroll-body">
            {saveError && (
              <div className="profile-form-error">
                <AlertCircle size={15} />
                <span>{saveError}</span>
              </div>
            )}

            {activeSection === 'identity' && (
              <div className="edit-fields-stack">
                <div className="edit-field-group">
                  <label htmlFor="edit-display-name">{t('profileEdit.displayName')}</label>
                  <input
                    id="edit-display-name"
                    type="text"
                    maxLength={40}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Midnight Soul"
                    required
                  />
                </div>

                <div className="edit-field-group">
                  <label htmlFor="edit-username">{t('profileEdit.username')}</label>
                  <div className="handle-input-wrap">
                    <span className="handle-prefix">@</span>
                    <input
                      id="edit-username"
                      type="text"
                      maxLength={24}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
                      placeholder="silentwanderer"
                      required
                    />
                  </div>
                  {usernameStatus.state !== 'idle' && (
                    <span className={`username-status-msg ${usernameStatus.state}`}>
                      {usernameStatus.state === 'checking' && <Loader2 size={12} className="animate-spin" />}
                      {usernameStatus.state === 'available' && <Check size={12} />}
                      {usernameStatus.state === 'unavailable' && <AlertCircle size={12} />}
                      <span>{usernameStatus.msg}</span>
                    </span>
                  )}
                </div>

                <div className="edit-field-group">
                  <label htmlFor="edit-bio">{t('profileEdit.bio')} <span className="char-counter">{formatNumber(bio.length, i18n.language)}/{formatNumber(180, i18n.language)}</span></label>
                  <textarea
                    id="edit-bio"
                    rows={2}
                    maxLength={180}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder={t('myEcho.bioPlaceholder')}
                  />
                </div>

                <div className="edit-field-group">
                  <label htmlFor="edit-quote">{t('profileEdit.quote')} <span className="char-counter">{formatNumber(quote.length, i18n.language)}/{formatNumber(160, i18n.language)}</span></label>
                  <input
                    id="edit-quote"
                    type="text"
                    maxLength={160}
                    value={quote}
                    onChange={(e) => setQuote(e.target.value)}
                    placeholder={t('brand.tagline')}
                  />
                </div>

                <div className="edit-field-group">
                  <label>{t('profileEdit.mood')}</label>
                  <div className="mood-chips-grid">
                    {PROFILE_MOODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`mood-chip-btn ${mood === m.id ? 'selected' : ''}`}
                        onClick={() => setMood(m.id)}
                        title={t(`moods.${m.id}.desc`, { defaultValue: m.desc })}
                      >
                        <span>{m.emoji}</span>
                        <span>{t(`moods.${m.id}.name`, { defaultValue: m.id })}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'avatar' && (
              <div className="edit-fields-stack">
                <div className="edit-field-group">
                  <label>{t('profileEdit.avatarTheme')}</label>
                  <div className="avatar-themes-grid">
                    {AVATAR_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        className={`avatar-theme-card ${avatarTheme === th.id ? 'selected' : ''}`}
                        onClick={() => setAvatarTheme(th.id)}
                      >
                        <span className="theme-swatch" style={{ background: th.gradient }} />
                        <span className="theme-name">{t(`profileEdit.themes.${th.id}`, { defaultValue: th.name })}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="edit-field-group">
                  <label>{t('profileEdit.avatarPattern')}</label>
                  <div className="avatar-patterns-grid">
                    {AVATAR_PATTERNS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`avatar-pattern-card ${avatarPattern === p.id ? 'selected' : ''}`}
                        onClick={() => setAvatarPattern(p.id)}
                      >
                        <SoulAvatar themeId={avatarTheme} patternId={p.id} accent={avatarAccent} size="sm" />
                        <span>{t(`profileEdit.patterns.${p.id}`, { defaultValue: p.name })}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="edit-field-group">
                  <label>{t('profileEdit.avatarAccent')}</label>
                  <div className="avatar-accents-row">
                    {AVATAR_ACCENTS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className={`accent-dot-btn ${avatarAccent === a.color ? 'selected' : ''}`}
                        style={{ backgroundColor: a.color }}
                        onClick={() => setAvatarAccent(a.color)}
                        title={a.name}
                        aria-label={a.name}
                      >
                        {avatarAccent === a.color && <Check size={12} color="#0E0E19" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'privacy' && (
              <div className="edit-fields-stack">
                <div className="privacy-toggle-card" onClick={() => setIsPublic(!isPublic)}>
                  <div className="privacy-toggle-info">
                    <div className="privacy-toggle-title">
                      {isPublic ? <Globe size={16} className="text-emerald-400" /> : <Lock size={16} className="text-amber-400" />}
                      <span>{isPublic ? t('settings.publicProfileOn') : t('settings.privateProfileOn')}</span>
                    </div>
                    <p>{t('settings.publicProfileDesc')}</p>
                  </div>
                  <div className={`sanctuary-switch ${isPublic ? 'on' : ''}`}>
                    <div className="switch-thumb" />
                  </div>
                </div>

                <div className="privacy-toggle-card" onClick={() => setAllowSharing(!allowSharing)}>
                  <div className="privacy-toggle-info">
                    <div className="privacy-toggle-title">
                      <Share2 size={16} className="text-sky-400" />
                      <span>{t('settings.allowSharing')}</span>
                    </div>
                    <p>{t('settings.allowSharingDesc', { username: username || 'soul' })}</p>
                  </div>
                  <div className={`sanctuary-switch ${allowSharing ? 'on' : ''}`}>
                    <div className="switch-thumb" />
                  </div>
                </div>

                <div className="privacy-toggle-card" onClick={() => setAllowMoments(!allowMoments)}>
                  <div className="privacy-toggle-info">
                    <div className="privacy-toggle-title">
                      <Eye size={16} className="text-rose-400" />
                      <span>{t('settings.publicMoments')}</span>
                    </div>
                    <p>{t('settings.publicMomentsDesc')}</p>
                  </div>
                  <div className={`sanctuary-switch ${allowMoments ? 'on' : ''}`}>
                    <div className="switch-thumb" />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="submodal-footer">
            <button type="button" className="submodal-btn-secondary" onClick={onClose} disabled={isSaving}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="submodal-btn-primary" disabled={isSaving || usernameStatus.state === 'checking'}>
              {isSaving ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>{t('common.saving')}</span>
                </>
              ) : (
                <span>{t('profileEdit.saveChanges')}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
