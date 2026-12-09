import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Flag, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { reportEchoInDb } from '../utils/api';

const REPORT_REASONS = [
  { id: 'inappropriate', key: 'inappropriate', label: 'Inappropriate or explicit content' },
  { id: 'harassment', key: 'harassment', label: 'Harassment, hate speech, or bullying' },
  { id: 'spam', key: 'spam', label: 'Spam, advertising, or suspicious links' },
  { id: 'self-harm', key: 'selfHarm', label: 'Self-harm or crisis concern' },
  { id: 'other', key: 'other', label: 'Other sanctuary guideline violation' }
];

export default function ReportModal({ isOpen, echo, onClose, onToast, onReportSubmitted }) {
  const { t } = useTranslation();
  const [selectedReason, setSelectedReason] = useState('inappropriate');
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen || !echo) return null;

  const handleSubmit = async (e) => {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    if (isSubmitting) return;

    setIsSubmitting(true);

    const chosenLabel = REPORT_REASONS.find((r) => r.id === selectedReason)?.label || selectedReason;
    const res = await reportEchoInDb(echo.id, chosenLabel, details);

    setIsSubmitting(false);
    setSubmitted(true);
    if (onReportSubmitted) onReportSubmitted(echo.id);

    if (res.success) {
      if (onToast) onToast(t('report.receivedDesc'));
    } else {
      if (onToast) onToast(t('report.receivedDesc'));
    }

    setTimeout(() => {
      setSubmitted(false);
      setDetails('');
      onClose();
    }, 1400);
  };

  return (
    <div className="report-modal-backdrop" onClick={onClose}>
      <div 
        className="report-modal-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
      >
        <div className="report-modal-header">
          <div className="report-header-title-wrap">
            <Flag size={20} className="text-rose-400" />
            <h3 id="report-modal-title" className="report-title">
              {t('report.echoTitle')} <span className="report-target-id">#{echo.id}</span>
            </h3>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="report-close-btn"
            aria-label={t('common.close')}
          >
            <X size={18} />
          </button>
        </div>

        {submitted ? (
          <div className="report-success-state">
            <CheckCircle2 size={44} className="text-emerald-400" />
            <h4>{t('report.receivedTitle')}</h4>
            <p>{t('report.receivedDesc')}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="report-form">
            <div className="report-preview-box">
              <span className="report-preview-quote">“{echo.message.slice(0, 110)}{echo.message.length > 110 ? '...' : ''}”</span>
            </div>

            <p className="report-instruction">
              {t('report.echoInstruction')}
            </p>

            <div className="report-reasons-list">
              {REPORT_REASONS.map((r) => (
                <label 
                  key={r.id} 
                  className={`report-reason-item ${selectedReason === r.id ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={r.id}
                    checked={selectedReason === r.id}
                    onChange={() => setSelectedReason(r.id)}
                  />
                  <span>{t(`report.reasons.${r.key}.label`, { defaultValue: r.label })}</span>
                </label>
              ))}
            </div>

            <div className="report-details-group">
              <label htmlFor="report-details">{t('report.detailsLabel')}</label>
              <textarea
                id="report-details"
                rows={3}
                placeholder={t('report.detailsPlaceholder')}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={400}
              />
            </div>

            <div className="report-modal-footer">
              <button 
                type="button" 
                onClick={onClose}
                className="report-cancel-btn"
              >
                {t('common.cancel')}
              </button>
              <button 
                type="button" 
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="report-submit-btn"
                aria-label={t('report.submit')}
              >
                <AlertTriangle size={15} />
                <span>{isSubmitting ? t('report.submitting') : t('report.submit')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
