import { loadCredentials, saveCredentials, isTokenExpired } from './credentials.js';

const BASE_URL = process.env.INSIGHTA_API_URL || 'https://your-backend.com/api/v1';

export async function apiRequest(path, options = {}) {
  let creds = loadCredentials();

  if (!creds?.access_token) {
    console.error('Not logged in. Run: insighta login');
    process.exit(1);
  }

  // Auto-refresh if access token is expired
  if (isTokenExpired(creds.access_token)) {
    creds = await refreshTokens(creds);
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.access_token}`,
      ...options.headers,
    },
  });

  if (res.status === 401) {
    // Try one refresh on 401
    try {
      creds = await refreshTokens(creds);
      const retry = await fetch(`${BASE_URL}${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.access_token}`,
          ...options.headers,
        },
      });
      return retry;
    } catch {
      console.error('Session expired. Run: insighta login');
      process.exit(1);
    }
  }

  return res;
}

async function refreshTokens(creds) {
  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: creds.refresh_token }),
  });

  if (!res.ok) {
    console.error('Session expired. Run: insighta login');
    process.exit(1);
  }

  const data = await res.json();
  const updated = {
    ...creds,
    access_token:  data.access_token,
    refresh_token: data.refresh_token,
  };
  saveCredentials(updated);
  return updated;
}
