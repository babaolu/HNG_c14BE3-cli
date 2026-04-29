# Insighta CLI

Globally installable CLI for the Insighta Labs+ API. Authenticates via GitHub OAuth with PKCE and stores credentials locally.

## Install

```bash
npm install -g .
# or without publishing:
npm link
```

## Usage

```bash
insighta login               # authenticate with GitHub
insighta whoami              # show current user and role
insighta logout              # revoke session and clear credentials

insighta profiles            # list profiles (paginated)
insighta profiles --gender male --country NG --page 2
insighta profiles --min-age 25 --max-age 40 --sort age --order desc

insighta profile <id>        # get a single profile

insighta search "young females from kenya"  # natural language search
insighta search "adults above 30" --limit 20

insighta create <name>       # create a profile (admin only)
insighta delete <id>         # delete a profile (admin only)
insighta export              # download all profiles as CSV (admin only)
insighta export --output my-export.csv
```

## Credentials

Stored at `~/.insighta/credentials.json` with `0600` permissions (owner read/write only).

```json
{
  "access_token": "eyJ...",
  "refresh_token": "abc123...",
  "username": "yourname",
  "role": "analyst"
}
```

The CLI auto-refreshes the access token when it detects expiry — you only need to `login` once per 7 days.

## Environment

```env
INSIGHTA_API_URL=https://your-backend.com/api/v1   # defaults to localhost:3000
CLI_CALLBACK_PORT=9876                              # local port for OAuth callback
```
