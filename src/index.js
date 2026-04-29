#!/usr/bin/env node
import { createServer }          from 'http';
import { createHash, randomBytes } from 'crypto';
import { program }               from 'commander';
import { saveCredentials, clearCredentials, loadCredentials } from './credentials.js';
import { apiRequest }            from './api.js';

const BASE_URL = process.env.INSIGHTA_API_URL || 'https://your-backend.com/api/v1';
const CLI_PORT = process.env.CLI_CALLBACK_PORT || 9876;

// ── login ─────────────────────────────────────────────────────────────────────
program
  .command('login')
  .description('Authenticate with GitHub')
  .action(async () => {
    // Generate PKCE pair
    const verifier   = randomBytes(32).toString('base64url');
    const challenge  = createHash('sha256').update(verifier).digest('base64url');

    // Start a temporary local server to receive the OAuth callback
    let resolveToken;
    const tokenPromise = new Promise(r => (resolveToken = r));

    const server = createServer((req, res) => {
      const url    = new URL(req.url, `http://localhost:${CLI_PORT}`);
      const access = url.searchParams.get('access_token');
      const refresh= url.searchParams.get('refresh_token');
      const role   = url.searchParams.get('role');
      const username = url.searchParams.get('username');

      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><h2>Login successful! You can close this tab.</h2></body></html>');
      resolveToken({ access_token: access, refresh_token: refresh, role, username });
    });

    server.listen(CLI_PORT, async () => {
      const loginUrl = `${BASE_URL}/auth/github?client=cli&code_challenge=${challenge}`;
      console.log(`\nOpening GitHub login in your browser...`);
      console.log(`If it doesn't open, visit:\n  ${loginUrl}\n`);

      // Try to open browser
      const { exec } = await import('child_process');
      const cmd = process.platform === 'darwin' ? 'open'
                : process.platform === 'win32'  ? 'start'
                : 'xdg-open';
      exec(`${cmd} "${loginUrl}"`);
    });

    const tokens = await tokenPromise;
    server.close();

    saveCredentials(tokens);
    console.log(`\nLogged in as ${tokens.username} (${tokens.role})`);
    console.log(`Credentials saved to ~/.insighta/credentials.json`);
  });

// ── logout ────────────────────────────────────────────────────────────────────
program
  .command('logout')
  .description('Log out and clear credentials')
  .action(async () => {
    const creds = loadCredentials();
    if (creds?.refresh_token) {
      await fetch(`${BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: creds.refresh_token }),
      }).catch(() => {});
    }
    clearCredentials();
    console.log('Logged out.');
  });

// ── whoami ────────────────────────────────────────────────────────────────────
program
  .command('whoami')
  .description('Show current logged-in user')
  .action(() => {
    const creds = loadCredentials();
    if (!creds?.username) return console.log('Not logged in.');
    console.log(`Username : ${creds.username}`);
    console.log(`Role     : ${creds.role}`);
  });

// ── profiles list ─────────────────────────────────────────────────────────────
program
  .command('profiles')
  .description('List profiles')
  .option('--gender <gender>')
  .option('--country <country_id>')
  .option('--age-group <age_group>')
  .option('--min-age <n>')
  .option('--max-age <n>')
  .option('--sort <field>', 'age | created_at | gender_probability', 'created_at')
  .option('--order <dir>', 'asc | desc', 'asc')
  .option('--page <n>', '1')
  .option('--limit <n>', '10')
  .action(async (opts) => {
    const params = new URLSearchParams();
    if (opts.gender)    params.set('gender',    opts.gender);
    if (opts.country)   params.set('country_id',opts.country);
    if (opts.ageGroup)  params.set('age_group', opts.ageGroup);
    if (opts.minAge)    params.set('min_age',   opts.minAge);
    if (opts.maxAge)    params.set('max_age',   opts.maxAge);
    params.set('sort_by', opts.sort);
    params.set('order',   opts.order);
    params.set('page',    opts.page || '1');
    params.set('limit',   opts.limit || '10');

    const res  = await apiRequest(`/profiles?${params}`);
    const data = await res.json();
    if (data.status !== 'success') return console.error(data.message);

    console.log(`Page ${data.page} | Showing ${data.data.length} of ${data.total}\n`);
    data.data.forEach(p => {
      console.log(`${p.id}  ${p.name.padEnd(20)} ${p.gender.padEnd(8)} ${p.age_group.padEnd(10)} ${p.country_id}`);
    });
  });

// ── profiles get ──────────────────────────────────────────────────────────────
program
  .command('profile <id>')
  .description('Get a single profile by ID')
  .action(async (id) => {
    const res  = await apiRequest(`/profiles/${id}`);
    const data = await res.json();
    if (data.status !== 'success') return console.error(data.message);
    console.log(JSON.stringify(data.data, null, 2));
  });

// ── profiles create ───────────────────────────────────────────────────────────
program
  .command('create <name>')
  .description('Create a profile (admin only)')
  .action(async (name) => {
    const res  = await apiRequest('/profiles', {
      method: 'POST',
      body:   JSON.stringify({ name }),
    });
    const data = await res.json();
    if (data.status !== 'success') return console.error(data.message);
    console.log('Created:', JSON.stringify(data.data, null, 2));
  });

// ── profiles delete ───────────────────────────────────────────────────────────
program
  .command('delete <id>')
  .description('Delete a profile (admin only)')
  .action(async (id) => {
    const res = await apiRequest(`/profiles/${id}`, { method: 'DELETE' });
    if (res.status === 204) return console.log('Deleted.');
    const data = await res.json();
    console.error(data.message);
  });

// ── search ────────────────────────────────────────────────────────────────────
program
  .command('search <query>')
  .description('Natural language search')
  .option('--page <n>', '1')
  .option('--limit <n>', '10')
  .action(async (query, opts) => {
    const params = new URLSearchParams({ q: query, page: opts.page || '1', limit: opts.limit || '10' });
    const res    = await apiRequest(`/profiles/search?${params}`);
    const data   = await res.json();
    if (data.status !== 'success') return console.error(data.message);

    console.log(`Page ${data.page} | Showing ${data.data.length} of ${data.total}\n`);
    data.data.forEach(p => {
      console.log(`${p.id}  ${p.name.padEnd(20)} ${p.gender.padEnd(8)} ${p.age_group.padEnd(10)} ${p.country_id}`);
    });
  });

// ── export ────────────────────────────────────────────────────────────────────
program
  .command('export')
  .description('Export all profiles to CSV (admin only)')
  .option('--output <file>', 'Output filename', 'profiles.csv')
  .action(async (opts) => {
    const { writeFileSync } = await import('fs');
    const res = await apiRequest('/profiles/export');
    if (!res.ok) {
      const data = await res.json();
      return console.error(data.message);
    }
    const csv = await res.text();
    writeFileSync(opts.output, csv);
    console.log(`Exported to ${opts.output}`);
  });

program.parse();
