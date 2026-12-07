import React, { useState } from 'react';
import { X, Flag, ShieldAlert, CheckCircle2, Loader2 } from 'lucide-react';
import { reportPublicProfileInDb, reportEchoMomentInDb } from '../utils/api';

export const SAFETY_REPORT_REASONS = [
  { id: 'Harassment or Bullying', label: 'Harassment or Bullying', desc: 'Targeted hostility, cruelty, or repeated unwanted pressure' },
  { id: 'Inappropriate Content', label: 'Inappropriate Content', desc: 'Explicit, graphic, or deeply unsuitable material for this sanctuary' },
  { id: 'Spam or Advertising', label: 'Spam or Advertising', desc: 'Promotions, repetitive links, or automated solicitations' },
  { id: 'Impersonation', label: 'Impersonation', desc: 'Misleading identity or pretending to be another stranger' },
  { id: 'Threatening or Harmful Content', label: 'Threatening or Harmful Content', desc: 'Violence, threats, or encouragement of self-harm' },
  { id: 'Privacy Violation', label: 'Privacy Violation', desc: 'Doxxing, sharing private identifying information, or non-consensual details' },
  { id: 'Other', label: 'Other', desc: 'Another concern you would like a Guardian to quietly review' }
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
  const [selectedReason, setSelectedReason] = useState(SAFETY_REPORT_REASONS[0].id);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!isOpen || !targetId) return null;

  const titleText =
    targetType === 'moment'
      ? 'Report Echo Moment'
      : targetType === 'connection'
      ? 'Report Connection'
      : 'Report Public Profile';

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
        // Both 'profile' and 'connection' (partner handle) route safely to profile report review queue
        const cleanHandle = String(targetId).replace(/^@+/, '').trim();
        res = await reportPublicProfileInDb(cleanHandle, selectedReason, details.trim());
      }

      if (!res?.success) {
        setError(res?.error || 'Could not submit report right now.');
        return;
      }

      setDone(true);
      onToast?.(res.message || 'Thank you. A Guardian will gently review this report.');
      onSubmitted?.(res);
      setTimeout(() => {
        setDone(false);
        setDetails('');
        onClose();
      }, 1100);
    } catch (err) {
      setError(err.message || 'Could not submit report.');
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
          <button type="button" className="submodal-close-btn" onClick={onClose} aria-label="Close report dialog">
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="safety-report-success">
            <CheckCircle2 size={38} style={{ color: '#34d399' }} />
            <h4>Report Received Safely</h4>
            <p>Your report stays completely anonymous. Guardians review every concern thoughtfully.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="safety-report-form">
            <div className="submodal-scroll-body">
              <p className="safety-report-intro">
                Reporting {targetLabel ? <strong>{targetLabel}</strong> : `this ${targetType}`}. Guardians never receive your private identity.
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
                      <span className="safety-reason-title">{item.label}</span>
                      <span className="safety-reason-desc">{item.desc}</span>
                    </div>
                  </label>
                ))}
              </div>

              <label className="safety-details-label">
                <span>Additional context (optional)</span>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Share any context that helps a Guardian understand the concern..."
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
                Cancel
              </button>
              <button type="submit" className="myecho-btn-danger-solid" disabled={submitting}>
                {submitting ? <Loader2 size={15} className="spin" /> : <Flag size={15} />}
                <span>{submitting ? 'Sending...' : 'Submit Report'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
