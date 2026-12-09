import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, ShieldAlert, AlertTriangle } from 'lucide-react';

const REPORT_REASONS = [
  { id: 'harassment', key: 'harassment', label: 'Harassment or hostility', desc: 'Targeting or demeaning another soul.' },
  { id: 'inappropriate', key: 'inappropriate', label: 'Inappropriate or harmful words', desc: 'Content violating the emotional safety of the sanctuary.' },
  { id: 'spam', key: 'spam', label: 'Spam or unsolicited links', desc: 'Advertising, repeated messages, or bots.' },
  { id: 'crisis', key: 'selfHarm', label: 'Immediate crisis or self-harm concern', desc: 'Needs compassionate guidance or helpline awareness.' },
  { id: 'other', key: 'other', label: 'Other sanctuary violation', desc: 'Doesn’t fit the categories above.' }
];

export default function CommentReportModal({ isOpen, onClose, comment, echo, onSubmitReport, onToast }) {
  const { t } = useTranslation();
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0].label);
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !comment) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedReason || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await onSubmitReport(comment.id, echo?.id, selectedReason, details);
      onToast?.(t('report.receivedDesc'));
      onClose();
    } catch {
      onToast?.(t('common.errorGeneric'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose} style={{ zIndex: 12000 }}>
      <div className="comment-report-modal-panel" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="comment-report-header">
          <div className="report-title-row">
            <ShieldAlert size={20} className="text-rose-400" />
            <h3 className="report-modal-title">{t('report.commentTitle')}</h3>
          </div>
          <button className="drawer-close-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        {/* Comment quote context */}
        <div className="report-comment-preview">
          <span className="report-comment-author">{t('report.strangerReflected')}</span>
          <p className="report-comment-quote">"{comment.text}"</p>
        </div>

        <form onSubmit={handleSubmit} className="report-form-body">
          <label className="report-section-label">{t('report.commentInstruction')}</label>
          <div className="report-reasons-list">
            {REPORT_REASONS.map((r) => (
              <label
                key={r.id}
                className={`report-reason-item ${selectedReason === r.label ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="report_reason"
                  value={r.label}
                  checked={selectedReason === r.label}
                  onChange={(e) => setSelectedReason(e.target.value)}
                  className="report-radio-input"
                />
                <div className="report-reason-info">
                  <span className="report-reason-name">{t(`report.reasons.${r.key}.label`, { defaultValue: r.label })}</span>
                  <span className="report-reason-desc">{t(`report.reasons.${r.key}.desc`, { defaultValue: r.desc })}</span>
                </div>
              </label>
            ))}
          </div>

          <div className="report-details-group">
            <label htmlFor="report-details-input" className="report-section-label">
              {t('report.detailsLabel')}
            </label>
            <textarea
              id="report-details-input"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t('report.detailsPlaceholder')}
              className="report-details-textarea"
              maxLength={400}
              rows={3}
            />
          </div>

          <div className="report-actions-row">
            <button type="button" className="minimal-cta-btn cancel-btn" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="minimal-cta-btn submit-report-btn"
            >
              <AlertTriangle size={15} />
              <span>{isSubmitting ? t('report.submitting') : t('report.submitGuardians')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
