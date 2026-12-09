import i18n from '../i18n';
import { getLanguageMeta } from '../i18n/languages';

function activeDateLocale(langCode) {
  return getLanguageMeta(langCode || i18n.language || 'en').dateLocale || 'en-US';
}

export function formatNumber(value, langCode) {
  const num = Number(value || 0);
  try {
    return new Intl.NumberFormat(activeDateLocale(langCode)).format(num);
  } catch {
    return String(num);
  }
}

export function formatCurrency(amount, currency = 'INR', langCode) {
  const num = Number(amount || 0);
  try {
    return new Intl.NumberFormat(activeDateLocale(langCode), {
      style: 'currency',
      currency,
      maximumFractionDigits: 0
    }).format(num);
  } catch {
    return `₹${num}`;
  }
}

export function formatDateShort(timestamp, langCode) {
  if (!timestamp) return '';
  try {
    return new Intl.DateTimeFormat(activeDateLocale(langCode), {
      month: 'short',
      day: 'numeric'
    }).format(new Date(Number(timestamp)));
  } catch {
    return '';
  }
}

export function formatDateLong(timestamp, langCode) {
  if (!timestamp) return '';
  try {
    return new Intl.DateTimeFormat(activeDateLocale(langCode), {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(new Date(Number(timestamp)));
  } catch {
    return '';
  }
}

export function formatDateTime(timestamp, langCode) {
  if (!timestamp) return '';
  try {
    return new Intl.DateTimeFormat(activeDateLocale(langCode), {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date(Number(timestamp)));
  } catch {
    return '';
  }
}

export function formatRelativeTime(timestamp, langCode) {
  if (!timestamp) return i18n.t('time.justNow');
  const locale = activeDateLocale(langCode);
  const diffSec = Math.floor((Date.now() - Number(timestamp)) / 1000);
  if (diffSec < 60) return i18n.t('time.justNow');

  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return rtf.format(-diffMin, 'minute');
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return rtf.format(-diffHours, 'hour');
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return rtf.format(-diffDays, 'day');
    return formatDateShort(timestamp, langCode);
  } catch {
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return i18n.t('time.minutesAgo', { count: diffMin });
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return i18n.t('time.hoursAgo', { count: diffHours });
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return i18n.t('time.daysAgo', { count: diffDays });
    return formatDateShort(timestamp, langCode);
  }
}

export function formatTimeRemaining(expiresAt, langCode) {
  const ms = Math.max(0, Number(expiresAt) - Date.now());
  const hours = Math.floor(ms / (1000 * 60 * 60));
  const mins = Math.max(1, Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60)));
  if (hours >= 1) {
    return i18n.t('time.hoursLeft', { count: hours, formattedCount: formatNumber(hours, langCode) });
  }
  return i18n.t('time.minutesLeft', { count: mins, formattedCount: formatNumber(mins, langCode) });
}
