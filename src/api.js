const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '');

export function getApiBaseUrl() { return API_URL; }
export function getToken() { return localStorage.getItem('linguafy_token'); }
export function getStoredUser() { try { return JSON.parse(localStorage.getItem('linguafy_user') || 'null'); } catch { return null; } }
export function setSession({ token, user }) { localStorage.setItem('linguafy_token', token); localStorage.setItem('linguafy_user', JSON.stringify(user)); }
export function clearSession() { localStorage.removeItem('linguafy_token'); localStorage.removeItem('linguafy_user'); }

function normalizeApiError(status, message) {
  const raw = typeof message === 'string' ? message : '';
  if (/server is missing:\s*groqapikey/i.test(raw) || (status === 503 && /groq/i.test(raw))) {
    return 'AI feedback is not configured on this local server yet. Add GROQ_API_KEY in backend/.env and restart the API.';
  }
  return raw || 'The request could not be completed.';
}

export async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    throw new Error(normalizeApiError(response.status, data.error));
  }
  return data;
}
