import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Flag, ShieldAlert, CheckCircle2, Loader2 } from 'lucide-react';
import { reportPublicProfileInDb, reportEchoMomentInDb } from '../utils/api';

export const SAFETY_REPORT_REASONS = [
  { id: 'Harassment or Bullying', key: 'harassment', label: 'Harassment or Bullying', desc: 'Targeted hostility, cruelty, or repeated unwanted pressure' },
  { id: 'Inappropriate Content', key: 'inappropriate', label: 'Inappropriate Content', desc: 'Explicit, graphic, or deeply unsuitable material for this sanctuary' },
  { id: 'Spam or Advertising', key: 'spam', label: 'Spam or Advertising', desc: 'Promotions, repetitive links, or automated solicitations' },
  { id: 'Impersonation', key: 'impersonation', label: 'Impersonation', desc: 'Misleading identity or pretending to be another stranger' },
  { id: 'Threatening or Harmful Content', key: 'threatening', label: 'Threatening or Harmful Content', desc: 'Violence, threats, or encouragement of self-harm' },
  { id: 'Privacy Violation', key: 'privacy', label: 'Privacy Violation', desc: 'Doxxing, sharing private identifying information, or non-consensual details' },
  { id: 'Other', key: 'other', label: 'Other', desc: 'Another concern you would like a Guardian to quietly review' }
];

export default function SafetyReportModal({
  isOpen,
  targetType = 'profile', // 'profile' | 'moment' | 'connection'
  targetId,
  targetLabel = '',
  onClose,
  onSubmitted,
  onToast
}) {
  const { t } = useTranslation();
  const [selectedReason, setSelectedReason] = useState(SAFETY_REPORT_REASONS[0].id);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!isOpen || !targetId) return null;

  const titleText =
    targetType === 'moment'
      ? t('report.momentTitle')
      : targetType === 'connection'
      ? t('report.connectionTitle')
      : t('report.profileTitle');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedReason || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      let res;
      if (targetType === 'moment') {
        res = await reportEchoMomentInDb(targetId, selectedReason, details.trim());
      } else {
        const cleanHandle = String(targetId).replace(/^@+/, '').trim();
        res = await reportPublicProfileInDb(cleanHandle, selectedReason, details.trim());
      }

      if (!res?.success) {
        setError(res?.error || t('common.errorGeneric'));
        return;
      }

      setDone(true);
      onToast?.(res.message || t('report.receivedDesc'));
      onSubmitted?.(res);
      setTimeout(() => {
        setDone(false);
        setDetails('');
        onClose();
      }, 1100);
    } catch (err) {
      setError(err.message || t('common.errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="myecho-submodal-backdrop"
      style={{ zIndex: 10060 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
    >
      <div className="myecho-submodal-panel safety-report-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submodal-header">
          <div className="submodal-title-group">
            <Flag size={18} style={{ color: '#FF704F' }} />
            <h3>{titleText}</h3>
          </div>
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="safety-report-success">
            <CheckCircle2 size={38} style={{ color: '#34d399' }} />
            <h4>{t('report.receivedTitle')}</h4>
            <p>{t('report.receivedDesc')}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="safety-report-form">
            <div className="submodal-scroll-body">
              <p className="safety-report-intro">
                {titleText}{targetLabel ? <> · <strong>{targetLabel}</strong></> : ''}
              </p>

              <div className="safety-reason-list">
                {SAFETY_REPORT_REASONS.map((item) => (
                  <label
                    key={item.id}
                    className={`safety-reason-option ${selectedReason === item.id ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="safety-report-reason"
                      value={item.id}
                      checked={selectedReason === item.id}
                      onChange={() => setSelectedReason(item.id)}
                    />
                    <div>
                      <span className="safety-reason-title">{t(`report.reasons.${item.key}.label`, { defaultValue: item.label })}</span>
                      <span className="safety-reason-desc">{t(`report.reasons.${item.key}.desc`, { defaultValue: item.desc })}</span>
                    </div>
                  </label>
                ))}
              </div>

              <label className="safety-details-label">
                <span>{t('report.detailsLabel')}</span>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder={t('report.detailsPlaceholder')}
                />
              </label>

              {error && (
                <div className="safety-report-error">
                  <ShieldAlert size={14} />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="submodal-footer">
              <button type="button" className="myecho-btn-ghost" onClick={onClose}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="myecho-btn-danger-solid" disabled={submitting}>
                {submitting ? <Loader2 size={15} className="spin" /> : <Flag size={15} />}
                <span>{submitting ? t('report.submitting') : t('report.submit')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
