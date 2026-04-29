import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join }    from 'path';

const CREDS_DIR  = join(homedir(), '.insighta');
const CREDS_FILE = join(CREDS_DIR, 'credentials.json');

export function saveCredentials(creds) {
  if (!existsSync(CREDS_DIR)) mkdirSync(CREDS_DIR, { recursive: true });
  writeFileSync(CREDS_FILE, JSON.stringify(creds, null, 2), { mode: 0o600 }); // owner read/write only
}

export function loadCredentials() {
  if (!existsSync(CREDS_FILE)) return null;
  try {
    return JSON.parse(readFileSync(CREDS_FILE, 'utf8'));
  } catch {
    return null;
  }
}

export function clearCredentials() {
  if (existsSync(CREDS_FILE)) writeFileSync(CREDS_FILE, '{}');
}

export function isTokenExpired(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return Date.now() >= payload.exp * 1000;
  } catch {
    return true;
  }
}
