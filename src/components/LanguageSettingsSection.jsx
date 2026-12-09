import { useMemo, useState } from 'react';
import { Check, Globe, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, getLanguageMeta } from '../i18n/languages';
import { setAppLanguage } from '../i18n';

export default function LanguageSettingsSection({ onToast }) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [hoveredCode, setHoveredCode] = useState(null);
  const [switchingCode, setSwitchingCode] = useState(null);

  const currentCode = i18n.language || 'en';
  const activeMeta = useMemo(() => getLanguageMeta(currentCode), [currentCode]);
  const previewMeta = useMemo(
    () => (hoveredCode ? getLanguageMeta(hoveredCode) : activeMeta),
    [hoveredCode, activeMeta]
  );

  const filteredLanguages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter((lang) =>
      lang.nativeName.toLowerCase().includes(q) ||
      lang.englishName.toLowerCase().includes(q) ||
      lang.code.toLowerCase().includes(q)
    );
  }, [search]);

  const handleSelectLanguage = async (lang) => {
    if (switchingCode) return;
    setSwitchingCode(lang.code);
    try {
      await setAppLanguage(lang.code, { syncToServer: true });
      if (onToast) {
        // Defer toast until new bundle has updated i18n.t
        const nextMsg = i18n.t('language.changedToast', { name: lang.nativeName });
        onToast(nextMsg);
      }
    } finally {
      setSwitchingCode(null);
    }
  };

  return (
    <div className="lang-settings-stack">
      <div>
        <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', color: '#F8F7FA', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Globe size={16} color="#FF704F" />
          <span>{t('language.heading')}</span>
        </h3>
        <p style={{ margin: 0, fontSize: '0.82rem', color: '#9CA3AF', lineHeight: 1.55 }}>
          {t('language.savedNote')}
        </p>
      </div>

      {/* Live Preview Banner */}
      <div className="lang-preview-banner" dir={previewMeta.dir}>
        <div className="lang-preview-top">
          <span className="lang-preview-badge">
            {t('language.previewLabel')} · {previewMeta.flag} {previewMeta.nativeName}
          </span>
          {previewMeta.dir === 'rtl' && (
            <span className="lang-rtl-chip">{t('language.rtlBadge')}</span>
          )}
        </div>
        <p className="lang-preview-quote">&ldquo;{previewMeta.previewPhrase}&rdquo;</p>
      </div>

      {/* Search Bar */}
      <div className="lang-search-wrap">
        <Search size={15} className="lang-search-icon" />
        <input
          type="text"
          className="lang-search-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('language.searchPlaceholder')}
          aria-label={t('language.searchPlaceholder')}
        />
      </div>

      {/* Language Grid */}
      {filteredLanguages.length === 0 ? (
        <div className="lang-empty-note">
          <p style={{ margin: 0 }}>{t('language.noMatch')}</p>
        </div>
      ) : (
        <div className="lang-grid-list" role="radiogroup" aria-label={t('language.heading')}>
          {filteredLanguages.map((lang) => {
            const isSelected = lang.code === currentCode || (lang.code === 'en' && !SUPPORTED_LANGUAGES.some((l) => l.code === currentCode));
            const isBusy = switchingCode === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-lang-code={lang.code}
                className={`lang-option-card ${isSelected ? 'selected' : ''}`}
                onClick={() => handleSelectLanguage(lang)}
                onMouseEnter={() => setHoveredCode(lang.code)}
                onMouseLeave={() => setHoveredCode(null)}
                onFocus={() => setHoveredCode(lang.code)}
                disabled={isBusy}
              >
                <span className="lang-option-left">
                  <span className="lang-flag-emoji" aria-hidden="true">{lang.flag}</span>
                  <span className="lang-name-col">
                    <span className="lang-native-name" dir={lang.dir}>{lang.nativeName}</span>
                    <span className="lang-english-sub">
                      {lang.englishName}
                      {lang.dir === 'rtl' ? ' · RTL' : ''}
                    </span>
                  </span>
                </span>
                {isSelected && (
                  <span className="lang-check-pill" aria-hidden="true">
                    <Check size={14} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
