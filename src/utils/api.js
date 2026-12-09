/**
 * Echoes API Client Service
 * Connects the React front-end directly to the SQLite backend API.
 * Includes graceful offline fallback to localStorage.
 */

const RENDER_BACKEND_URL = 'https://echoes-9wsj.onrender.com';
const API_BASE = (typeof window !== 'undefined' && window.location.hostname.includes('github.io'))
  ? `${RENDER_BACKEND_URL}/api`
  : '/api';

// -------------------------------------------------------------
// Anonymous Persistent Identity (My Echo)
// Zero PII, cryptographically secure UUID + 256-bit secret key
// -------------------------------------------------------------
export const STORAGE_KEY_IDENTITY = 'echoes_anonymous_identity_v1';

export function getAnonymousIdentity() {
  if (typeof window === 'undefined') {
    return { identityId: 'anon_ssr', identitySecret: 'anon_secret', createdAt: Date.now() };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_IDENTITY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.identityId && parsed?.identitySecret) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Could not read anonymous identity:', e);
  }

  // Generate new cryptographic identity
  let identityId;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    identityId = `anon_${crypto.randomUUID()}`;
  } else {
    identityId = `anon_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  }

  let identitySecret;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    identitySecret = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  } else {
    identitySecret = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }

  const identity = {
    identityId,
    identitySecret,
    createdAt: Date.now()
  };

  try {
    localStorage.setItem(STORAGE_KEY_IDENTITY, JSON.stringify(identity));
  } catch (e) {
    console.warn('Could not persist anonymous identity:', e);
  }

  return identity;
}

export function getAnonymousAuthHeaders() {
  const { identityId, identitySecret } = getAnonymousIdentity();
  return {
    'x-echo-identity-id': identityId,
    'x-echo-identity-secret': identitySecret
  };
}

export function generateRecoveryKey(identityId, identitySecret) {
  try {
    const payload = JSON.stringify({ id: identityId, secret: identitySecret });
    return `ECHO-REC-${btoa(payload)}`;
  } catch {
    return '';
  }
}

export async function fetchEchoesFromDb(params = {}) {
  try {
    const query = new URLSearchParams();
    if (params.category && params.category !== 'all') query.append('category', params.category);
    if (params.search) query.append('search', params.search);
    if (params.sortBy) query.append('sortBy', params.sortBy);

    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/echoes?${query.toString()}`, {
      headers: { ...authHeaders }
    });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const data = await res.json();
    return { data, isOnline: true };
  } catch (err) {
    console.warn('API fetch failed, falling back to local storage cache:', err.message);
    return { data: null, isOnline: false };
  }
}

export async function createEchoInDb(echoData) {
  try {
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/echoes`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify(echoData)
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Failed to save whisper');
    }
    return { data: json, success: true };
  } catch (err) {
    console.warn('Offline or API error while creating echo:', err.message);
    return { error: err.message, success: false };
  }
}

export async function toggleLikeInDb(id, currentlyLiked) {
  try {
    const method = currentlyLiked ? 'DELETE' : 'POST';
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/echoes/${id}/like`, {
      method,
      headers: { ...authHeaders }
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'Reaction failed');
    }
    return await res.json();
  } catch (err) {
    console.warn('Failed syncing reaction to database:', err.message);
    return null;
  }
}

export async function recordShareInDb(id) {
  try {
    const res = await fetch(`${API_BASE}/echoes/${id}/share`, { method: 'POST' });
    if (!res.ok) throw new Error('Share sync failed');
    return await res.json();
  } catch (err) {
    console.warn('Failed recording share in database:', err.message);
    return null;
  }
}

export async function addCommentInDb(id, text, parentId = null, gifUrl = null, isWarmth = false, clientRequestId = null) {
  try {
    const authHeaders = getAnonymousAuthHeaders();
    const payload = { text, parentId, gifUrl, isWarmth };
    if (clientRequestId) payload.clientRequestId = clientRequestId;
    const res = await fetch(`${API_BASE}/echoes/${id}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to add comment');
    return { data: json, success: true };
  } catch (err) {
    console.warn('Failed adding comment to database:', err.message);
    return { error: err.message, success: false };
  }
}

export async function fetchCommentsForEcho(id, sortBy = 'relevance') {
  try {
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/echoes/${id}/comments?sort=${encodeURIComponent(sortBy)}`, {
      headers: { ...authHeaders }
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to fetch comments');
    return { data: json.data || [], success: true };
  } catch (err) {
    console.warn('Failed fetching comments:', err.message);
    return { error: err.message, success: false, data: [] };
  }
}

export async function toggleCommentReactionInDb(commentId, reactionType = 'heart') {
  try {
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/comments/${commentId}/reactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ reactionType })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to toggle reaction');
    return { data: json, success: true };
  } catch (err) {
    console.warn('Failed toggling reaction:', err.message);
    return { error: err.message, success: false };
  }
}

/**
 * Delete own reflection / reply from an echo with strict identity authorization
 */
export async function deleteCommentInDb(commentId) {
  try {
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/comments/${commentId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      }
    });
    const json = await res.json();
    if (!res.ok) {
      return { success: false, status: res.status, error: json.error || 'Failed to delete reflection' };
    }
    return { success: true, ...json };
  } catch (err) {
    console.warn('Failed deleting comment:', err.message);
    return { error: err.message, success: false };
  }
}

export async function reportCommentInDb(commentId, echoId, reason, details = '') {
  try {
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/comments/${commentId}/report`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ echoId, reason, details })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to submit report');
    return { success: true, message: json.message };
  } catch (err) {
    console.warn('Failed reporting comment:', err.message);
    return { success: false, error: err.message };
  }
}

const gifClientCache = new Map();
const gifInFlight = new Map();
const GIF_CLIENT_CACHE_TTL_MS = 3 * 60 * 1000;

export async function searchGifs(query = '', options = {}) {
  const cleanQuery = (query || '').toString().trim();
  const mode = options.mode || (cleanQuery ? 'search' : 'trending');
  const cursor = options.cursor ? String(options.cursor) : '';
  const limit = options.limit || 24;
  const cacheKey = `${mode}:${cleanQuery.toLowerCase()}:${cursor}:${limit}`;

  const cached = gifClientCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { ...cached.data, cached: true };
  }

  if (!options.signal && gifInFlight.has(cacheKey)) {
    return gifInFlight.get(cacheKey);
  }

  const runRequest = async () => {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), options.timeoutMs || 9000);
    const onExternalAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const params = new URLSearchParams();
      if (cleanQuery && mode !== 'trending') params.set('q', cleanQuery);
      params.set('mode', mode);
      params.set('limit', String(limit));
      if (cursor) params.set('cursor', cursor);

      const endpoint = mode === 'trending' && !cleanQuery
        ? `${API_BASE}/gifs/trending?${params.toString()}`
        : `${API_BASE}/gifs/search?${params.toString()}`;

      const res = await fetch(endpoint, { signal: controller.signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load GIFs');

      const payload = {
        success: true,
        results: Array.isArray(json.results) ? json.results : [],
        source: json.source || 'curated',
        hasMore: Boolean(json.hasMore),
        nextCursor: json.nextCursor || null,
        totalCount: Number(json.totalCount || 0)
      };

      if (gifClientCache.size >= 60) {
        const oldest = gifClientCache.keys().next().value;
        if (oldest) gifClientCache.delete(oldest);
      }
      gifClientCache.set(cacheKey, { data: payload, expiresAt: Date.now() + GIF_CLIENT_CACHE_TTL_MS });
      return payload;
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { success: false, results: [], aborted: true, error: 'Request cancelled.' };
      }
      console.warn('Failed searching GIFs:', err.message);
      return { success: false, results: [], error: err.message };
    } finally {
      clearTimeout(timerId);
      if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
      gifInFlight.delete(cacheKey);
    }
  };

  const promise = runRequest();
  if (!options.signal) gifInFlight.set(cacheKey, promise);
  return promise;
}

export function fetchTrendingGifs(options = {}) {
  return searchGifs('', { ...options, mode: 'trending' });
}

export async function reportEchoInDb(id, reason, details = '') {
  try {
    const res = await fetch(`${API_BASE}/echoes/${id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, details })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Failed to submit report');
    return { success: true, message: json.message };
  } catch (err) {
    console.warn('Failed reporting echo to database:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Admin: Verify Guardian PIN
 */
export async function verifyAdminPin(pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    if (res.status === 404) {
      return { ok: false, is404: true, status: 404, error: 'Render backend is updating. Deploying endpoints...' };
    }
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, isNetworkError: true, error: err.message };
  }
}

/**
 * Admin: Fetch moderation overview & stats
 */
export async function fetchAdminOverview(pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/overview`, {
      headers: {
        'x-admin-key': pin
      }
    });
    if (res.status === 404) {
      return { ok: false, is404: true, status: 404, error: 'Render backend update pending deployment.' };
    }
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `HTTP ${res.status}`);
    }
    const data = await res.json().catch(() => null);
    if (!data) throw new Error('Invalid JSON response');
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Admin: Restore reported echo
 */
export async function restoreEchoAsAdmin(id, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/echoes/${id}/restore`, {
      method: 'POST',
      headers: {
        'x-admin-key': pin
      }
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Admin: Dismiss reports on an echo
 */
export async function dismissReportAsAdmin(id, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/echoes/${id}/dismiss`, {
      method: 'POST',
      headers: {
        'x-admin-key': pin
      }
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Admin: Fetch activity audit logs
 */
export async function fetchAdminLogs(pin, limit = 50) {
  try {
    const res = await fetch(`${API_BASE}/admin/logs?limit=${limit}`, {
      headers: {
        'x-admin-key': pin
      }
    });
    const json = await res.json().catch(() => []);
    return { ok: res.ok, data: json };
  } catch (err) {
    return { ok: false, error: err.message, data: [] };
  }
}

/**
 * System Health check
 */
export async function fetchHealthStatus() {
  try {
    const start = performance.now();
    const res = await fetch(`${API_BASE}/health`);
    const latency = Math.round(performance.now() - start);
    const data = await res.json().catch(() => null);
    return { ok: res.ok, latency, data };
  } catch (err) {
    return { ok: false, latency: null, error: err.message };
  }
}

/**
 * Admin: Permanently delete echo
 */
export async function deleteEchoAsAdmin(id, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/echoes/${id}`, {
      method: 'DELETE',
      headers: {
        'x-admin-key': pin
      }
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Admin: Permanently delete comment
 */
export async function deleteCommentAsAdmin(id, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/comments/${id}`, {
      method: 'DELETE',
      headers: {
        'x-admin-key': pin
      }
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Admin: Fetch comments with report status
 */
export async function fetchAdminComments(pin, filter = 'all') {
  try {
    const res = await fetch(`${API_BASE}/admin/comments?filter=${encodeURIComponent(filter)}`, {
      headers: { 'x-admin-key': pin }
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, comments: json.comments || [], error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message, comments: [] };
  }
}

/**
 * Admin: Dismiss reports on a comment
 */
export async function dismissCommentReportsInDb(id, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/comments/${id}/dismiss-reports`, {
      method: 'POST',
      headers: { 'x-admin-key': pin }
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Admin: Toggle comment visibility (hide/unhide)
 */
export async function toggleCommentVisibilityInDb(id, isHidden, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/comments/${id}/visibility`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-key': pin
      },
      body: JSON.stringify({ isHidden })
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json, error: json?.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Real-Time Active Souls (Accurate Presence Tracking)
 * Generates an anonymous, cryptographically secure random session UUID.
 * Stored in localStorage so multiple tabs & windows in the same browser
 * share the identical identifier (1 browser = 1 Active Soul, zero count inflation).
 * Page refresh reuses the session ID.
 * Zero PII, zero cookies, zero IP addresses recorded.
 */
export function getSoulSessionId() {
  if (typeof window === 'undefined') return 'soul_ssr_session';
  const STORAGE_KEY = 'echoes_soul_session_v3';
  try {
    let id = localStorage.getItem(STORAGE_KEY);
    // Validate UUID format
    if (!id || typeof id !== 'string' || id.length < 10 || id.length > 64) {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        id = crypto.randomUUID();
      } else {
        // Fallback for environments lacking crypto.randomUUID
        const s4 = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).substring(1);
        id = `${s4()}${s4()}-${s4()}-4${s4().substr(0, 3)}-${s4()}-${s4()}${s4()}${s4()}`;
      }
      localStorage.setItem(STORAGE_KEY, id);
    }
    return id;
  } catch {
    // In strict private mode when localStorage is denied
    return 'soul_guest_' + Math.random().toString(36).slice(2, 12);
  }
}

/**
 * Send heartbeat to refresh presence in TiDB Cloud
 * Returns accurate global count of active souls.
 */
export async function sendSoulHeartbeat() {
  const sessionId = getSoulSessionId();
  try {
    const res = await fetch(`${API_BASE}/presence/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      activeSouls: typeof data.activeSouls === 'number' ? data.activeSouls : null,
      updatedAt: data.updatedAt || null,
      status: data.status || 'live',
      isOnline: true
    };
  } catch (err) {
    return { activeSouls: null, status: 'offline', isOnline: false };
  }
}

/**
 * Fetch current real-time active souls count
 */
export async function fetchActiveSouls() {
  try {
    const res = await fetch(`${API_BASE}/presence`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      activeSouls: typeof data.activeSouls === 'number' ? data.activeSouls : null,
      updatedAt: data.updatedAt || null,
      status: data.status || 'live',
      isOnline: true
    };
  } catch (err) {
    return { activeSouls: null, status: 'offline', isOnline: false };
  }
}

/**
 * Gracefully notify backend when visitor departs (beacon on pagehide)
 */
export function sendSoulLeave() {
  if (typeof window === 'undefined') return;
  try {
    const sessionId = getSoulSessionId();
    const url = `${API_BASE}/presence/leave`;
    const payload = JSON.stringify({ sessionId });

    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(url, blob);
    } else {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    }
  } catch {}
}

// -------------------------------------------------------------
// MY ECHO: Client Dashboard Service Methods
// Authenticated with anonymous headers, graceful offline fallback
// -------------------------------------------------------------

let syncPromiseInFlight = null;
let syncedIdentityKey = null;

export async function syncAnonymousIdentityWithServer() {
  const { identityId, identitySecret } = getAnonymousIdentity();
  const cacheKey = `${identityId}:${identitySecret.slice(0, 8)}`;
  if (syncedIdentityKey === cacheKey) {
    return { success: true, identityId, cached: true };
  }
  if (syncPromiseInFlight) {
    return syncPromiseInFlight;
  }

  syncPromiseInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/my-echo/identity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identityId, identitySecret })
      });
      if (!res.ok) return { success: false };
      const data = await res.json();
      if (data.success) syncedIdentityKey = cacheKey;
      return data;
    } catch (err) {
      return { success: false, error: err.message };
    } finally {
      syncPromiseInFlight = null;
    }
  })();

  return syncPromiseInFlight;
}

export async function recoverAnonymousIdentity(recoveryKey) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/identity/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryKey })
    });
    const data = await res.json();
    if (res.ok && data.success && data.identityId && data.identitySecret) {
      localStorage.setItem(STORAGE_KEY_IDENTITY, JSON.stringify({
        identityId: data.identityId,
        identitySecret: data.identitySecret,
        createdAt: Date.now()
      }));
      localStorage.removeItem(STORAGE_KEY_PROFILE_CACHE);
      syncedIdentityKey = null;
      if (data.preferredLanguage && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('echoes:restore-language', { detail: data.preferredLanguage }));
      }
      return {
        success: true,
        identityId: data.identityId,
        preferredLanguage: data.preferredLanguage || null
      };
    }
    return { success: false, error: data.error || 'Failed to restore identity' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function resetAnonymousIdentity() {
  try {
    localStorage.removeItem(STORAGE_KEY_IDENTITY);
    localStorage.removeItem(STORAGE_KEY_PROFILE_CACHE);
  } catch {}
  syncedIdentityKey = null;
  return getAnonymousIdentity();
}

export async function fetchMyEchoOverview() {
  try {
    const res = await fetch(`${API_BASE}/my-echo/overview`, {
      headers: getAnonymousAuthHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchMyEchoPosts(page = 1, limit = 20) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/posts?page=${page}&limit=${limit}`, {
      headers: getAnonymousAuthHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

export async function deleteMyEchoPost(id) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/posts/${id}`, {
      method: 'DELETE',
      headers: getAnonymousAuthHeaders()
    });
    const data = await res.json();
    return { success: res.ok, ...data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchMyEchoBookmarks() {
  try {
    const res = await fetch(`${API_BASE}/my-echo/bookmarks`, {
      headers: getAnonymousAuthHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

export async function addMyEchoBookmark(echoId) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/bookmarks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAnonymousAuthHeaders()
      },
      body: JSON.stringify({ echoId })
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function removeMyEchoBookmark(echoId) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/bookmarks/${echoId}`, {
      method: 'DELETE',
      headers: getAnonymousAuthHeaders()
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchMyEchoComments(page = 1, limit = 50) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/comments?page=${page}&limit=${limit}`, {
      headers: getAnonymousAuthHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

export async function deleteMyEchoComment(id) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/comments/${id}`, {
      method: 'DELETE',
      headers: getAnonymousAuthHeaders()
    });
    const data = await res.json();
    return { success: res.ok, ...data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchMyEchoReplies() {
  try {
    const res = await fetch(`${API_BASE}/my-echo/replies`, {
      headers: getAnonymousAuthHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

export async function fetchMyEchoNotifications() {
  try {
    const res = await fetch(`${API_BASE}/my-echo/notifications`, {
      headers: getAnonymousAuthHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message, unreadCount: 0, items: [] };
  }
}

export async function markMyEchoNotificationsRead(notificationIds = null) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/notifications/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAnonymousAuthHeaders()
      },
      body: JSON.stringify({ notificationIds })
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// -------------------------------------------------------------
// MY ECHO: Social Profile, Emotional Journey & Echo Moments
// -------------------------------------------------------------

export const STORAGE_KEY_PROFILE_CACHE = 'echoes_my_profile_cache_v1';

export function getCachedLocalProfile() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROFILE_CACHE);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedLocalProfile(profile) {
  if (typeof window === 'undefined' || !profile) return;
  try {
    localStorage.setItem(STORAGE_KEY_PROFILE_CACHE, JSON.stringify(profile));
    window.dispatchEvent(new CustomEvent('echoes-profile-updated', { detail: profile }));
  } catch {}
}

export async function fetchMyEchoProfile() {
  try {
    await syncAnonymousIdentityWithServer();
    const res = await fetch(`${API_BASE}/my-echo/profile`, {
      headers: getAnonymousAuthHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (data.profile) setCachedLocalProfile(data.profile);
    return data;
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function updateMyEchoProfileInDb(updates) {
  try {
    await syncAnonymousIdentityWithServer();
    const res = await fetch(`${API_BASE}/my-echo/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAnonymousAuthHeaders()
      },
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, status: res.status, error: data.error || 'Failed to update profile' };
    }
    if (data.profile) setCachedLocalProfile(data.profile);
    return data;
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function checkUsernameAvailabilityInDb(username) {
  try {
    const res = await fetch(
      `${API_BASE}/my-echo/username-check?username=${encodeURIComponent(username)}`,
      { headers: getAnonymousAuthHeaders() }
    );
    return await res.json();
  } catch (err) {
    return { success: false, available: false, error: err.message };
  }
}

export async function fetchPublicProfile(username) {
  try {
    const clean = String(username || '').replace(/^@+/, '').trim();
    const authHeaders = getAnonymousAuthHeaders();
    const res = await fetch(`${API_BASE}/profiles/${encodeURIComponent(clean)}`, {
      headers: { ...authHeaders },
      cache: 'no-store'
    });
    const data = await res.json();
    if (!res.ok) {
      return { success: false, notFound: res.status === 404, error: data.error || 'Profile not found' };
    }
    return data;
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchMyEchoMoments() {
  try {
    const res = await fetch(`${API_BASE}/my-echo/moments`, {
      headers: getAnonymousAuthHeaders()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

export async function createEchoMomentInDb(momentPayload) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/moments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAnonymousAuthHeaders()
      },
      body: JSON.stringify(momentPayload)
    });
    const data = await res.json();
    if (!res.ok) return { success: false, error: data.error || 'Failed to create Echo Moment' };
    return data;
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteEchoMomentInDb(momentId) {
  try {
    const res = await fetch(`${API_BASE}/my-echo/moments/${encodeURIComponent(momentId)}`, {
      method: 'DELETE',
      headers: getAnonymousAuthHeaders()
    });
    const data = await res.json();
    if (!res.ok) return { success: false, status: res.status, error: data.error || 'Failed to delete moment' };
    return data;
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function regenerateIdentitySecretInDb() {
  try {
    const res = await fetch(`${API_BASE}/my-echo/identity/regenerate`, {
      method: 'POST',
      headers: getAnonymousAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.success && data.identityId && data.identitySecret) {
      const existing = getAnonymousIdentity();
      localStorage.setItem(STORAGE_KEY_IDENTITY, JSON.stringify({
        identityId: data.identityId,
        identitySecret: data.identitySecret,
        createdAt: existing?.createdAt || Date.now()
      }));
      return { success: true, identityId: data.identityId, identitySecret: data.identitySecret };
    }
    return { success: false, error: data.error || 'Could not regenerate recovery key' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function buildPublicProfileUrl(username) {
  if (typeof window === 'undefined' || !username) return '';
  const clean = String(username).replace(/^@+/, '').trim();
  const basePath = window.location.pathname.startsWith('/echoes') ? '/echoes/' : '/';
  return `${window.location.origin}${basePath}profile/@${clean}`;
}


async function requestWithAnonymousAuth(path, { method = 'GET', body, signal, timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      return { success: false, aborted: true, error: 'Request cancelled.' };
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const performFetch = async () => {
    const headers = {
      ...getAnonymousAuthHeaders()
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      cache: 'no-store',
      signal: controller.signal,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    let json = null;
    try {
      json = await res.json();
    } catch {
      return { success: false, status: res.status, malformed: true, error: 'Received an unexpected response from the server.' };
    }
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return { success: false, status: res.status, malformed: true, error: 'Received malformed response data.' };
    }
    if (!res.ok) {
      return { success: false, status: res.status, error: json.error || `Request failed (${res.status})`, ...json };
    }
    return { ...json, success: json.success !== false };
  };

  try {
    // Ensure anonymous identity credentials are registered with server before private API calls
    const syncRes = await syncAnonymousIdentityWithServer();
    if (!syncRes?.success && !syncedIdentityKey) {
      // Proceed to attempt request anyway in case offline/recover mode; server returns clean 401 if unverified
    }

    let result = await performFetch();

    // If credentials existed locally before DB registration completed, sync once and retry cleanly
    if (result.status === 401 && !controller.signal.aborted) {
      syncedIdentityKey = null;
      const resync = await syncAnonymousIdentityWithServer();
      if (resync?.success) {
        result = await performFetch();
      }
    }

    return result;
  } catch (err) {
    if (err?.name === 'AbortError') {
      if (timedOut) {
        return { success: false, status: 408, timedOut: true, error: 'Request timed out. Please try again.' };
      }
      return { success: false, aborted: true, error: 'Request cancelled.' };
    }
    return { success: false, error: err?.message || 'Network connection error.' };
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const fetchSafetyLists = () => requestWithAnonymousAuth('/my-echo/safety-lists');
export const blockUserInDb = (targetType, targetId) =>
  requestWithAnonymousAuth('/my-echo/block', { method: 'POST', body: { targetType, targetId } });
export const unblockUserInDb = (token) =>
  requestWithAnonymousAuth(`/my-echo/block/${encodeURIComponent(token)}`, { method: 'DELETE' });
export const muteUserInDb = (targetType, targetId) =>
  requestWithAnonymousAuth('/my-echo/mute', { method: 'POST', body: { targetType, targetId } });
export const unmuteUserInDb = (token) =>
  requestWithAnonymousAuth(`/my-echo/mute/${encodeURIComponent(token)}`, { method: 'DELETE' });

export const reportPublicProfileInDb = (username, reason, details = '') => {
  const clean = String(username || '').replace(/^@+/, '').trim();
  return requestWithAnonymousAuth(`/profiles/${encodeURIComponent(clean)}/report`, {
    method: 'POST',
    body: { reason, details }
  });
};

export const reportEchoMomentInDb = (momentId, reason, details = '') =>
  requestWithAnonymousAuth(`/moments/${encodeURIComponent(momentId)}/report`, {
    method: 'POST',
    body: { reason, details }
  });

export const toggleEchoMomentReactionInDb = (momentId, reactionType = 'heart') =>
  requestWithAnonymousAuth(`/moments/${encodeURIComponent(momentId)}/reactions`, {
    method: 'POST',
    body: { reactionType }
  });

export const fetchSoulConnectionsInDb = (options = {}) =>
  requestWithAnonymousAuth('/soul-connections', options);
export const sendSoulConnectionRequestInDb = (echoId, introMessage = '') =>
  requestWithAnonymousAuth('/soul-connections/request', {
    method: 'POST',
    body: { echoId, introMessage }
  });
export const respondToConnectionRequestInDb = (requestId, decision) =>
  requestWithAnonymousAuth(`/soul-connections/requests/${encodeURIComponent(requestId)}/respond`, {
    method: 'POST',
    body: { decision }
  });
export const fetchSoulConnectionMessagesInDb = (token, options = {}) =>
  requestWithAnonymousAuth(`/soul-connections/${encodeURIComponent(token)}/messages`, options);
export const sendSoulMessageInDb = (token, text) =>
  requestWithAnonymousAuth(`/soul-connections/${encodeURIComponent(token)}/messages`, {
    method: 'POST',
    body: { text }
  });
export const deleteSoulMessageInDb = (token, messageId) =>
  requestWithAnonymousAuth(
    `/soul-connections/${encodeURIComponent(token)}/messages/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' }
  );
export const disconnectSoulConnectionInDb = (token) =>
  requestWithAnonymousAuth(`/soul-connections/${encodeURIComponent(token)}`, { method: 'DELETE' });

export const fetchMyEchoAchievements = () => requestWithAnonymousAuth('/my-echo/achievements');
export const updateAchievementVisibilityInDb = (payload) =>
  requestWithAnonymousAuth('/my-echo/achievements/visibility', { method: 'PATCH', body: payload });

export async function fetchAdminProfileReports(pin, status = 'all') {
  try {
    const res = await fetch(`${API_BASE}/admin/profile-reports?status=${encodeURIComponent(status)}`, {
      headers: { 'x-admin-key': pin }
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error || `HTTP ${res.status}`, reports: [] };
    return { ok: true, reports: json.reports || [] };
  } catch (err) {
    return { ok: false, error: err.message, reports: [] };
  }
}

export async function performAdminProfileAction(username, action, pin) {
  try {
    const clean = String(username || '').replace(/^@+/, '').trim();
    const res = await fetch(`${API_BASE}/admin/profiles/${encodeURIComponent(clean)}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': pin },
      body: JSON.stringify({ action })
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok && json.success !== false, data: json, error: json.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function fetchAdminMomentReports(pin, status = 'all') {
  try {
    const res = await fetch(`${API_BASE}/admin/moment-reports?status=${encodeURIComponent(status)}`, {
      headers: { 'x-admin-key': pin }
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error || `HTTP ${res.status}`, reports: [] };
    return { ok: true, reports: json.reports || [] };
  } catch (err) {
    return { ok: false, error: err.message, reports: [] };
  }
}

export async function performAdminMomentAction(momentId, action, pin) {
  try {
    const res = await fetch(`${API_BASE}/admin/moments/${encodeURIComponent(momentId)}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': pin },
      body: JSON.stringify({ action })
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok && json.success !== false, data: json, error: json.error };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
