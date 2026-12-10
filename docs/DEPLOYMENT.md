# Deployment

> Hosting several clients? Use **[AWS-HOSTING.md](AWS-HOSTING.md)**: one server, `sitectl`, suspend/resume. The options below are for single sites.

## Option 1: Node server (recommended; includes admin and leads)
Any host that runs Node 18.17+ with a **persistent disk** for `clients/<slug>/` works: a VPS, Render, Railway, Fly.io or DigitalOcean App Platform.

```bash
CLIENT_DIR=clients/northside-plumbing PORT=3000 TRUST_PROXY=1 \
LEAD_WEBHOOK_URL=https://hooks.zapier.com/... node server.js
```
- Put it behind HTTPS (Caddy, nginx, or the platform's TLS). Set `TRUST_PROXY=1` so secure cookies and rate limiting use the real client IP.
- Run one process per client, each with its own `CLIENT_DIR` and port. A reverse proxy maps each domain to its port.
- Use systemd or pm2 to restart the process on crash or reboot.

### Docker
```bash
docker build -t trade-site .
docker run -d -p 3000:3000 -e TRUST_PROXY=1 -v $(pwd)/clients/northside-plumbing:/data trade-site
```

### Example Caddyfile
```
northsideplumbing.com, www.northsideplumbing.com {
  reverse_proxy localhost:3001
}
```

## Option 2: Static site + hosted lead endpoint
```bash
node build.js clients/northside-plumbing --endpoint https://admin.northsideplumbing.com/api/leads
```
Upload `dist/northside-plumbing/` to Netlify, Cloudflare Pages or S3. Run the Node server elsewhere for the admin, with `ALLOWED_ORIGINS=https://www.northsideplumbing.com`. Rebuild and redeploy after content edits (for example with a deploy hook).

## Lead notifications
Set a webhook (env `LEAD_WEBHOOK_URL`, or Admin → SEO, analytics & launch → Webhook URL). Each lead is POSTed as JSON `{ text, lead, business }`. That works directly with Slack incoming webhooks, and through Zapier or Make for email, SMS or a CRM (ServiceTitan, Housecall Pro, Jobber, etc.).

## Backups
Everything for a client lives in `clients/<slug>/`: content, users (hashed passwords), leads, uploads and the last 40 content versions. Back up that folder nightly, e.g. `restic` or `rclone` to S3/B2. Leads contain personal data, so keep backups encrypted and access-limited.

## Security notes
- Passwords are hashed with scrypt. Sessions use HttpOnly SameSite=Strict cookies plus a CSRF token and an origin check. Login and lead submissions are rate-limited.
- All content is HTML-escaped on output. Uploads accept PNG, JPG or WebP only, verified by file signature.
- Strict CSP on the admin and an analytics-allowlisted CSP on the public site.
- Sessions are held in memory, so a restart signs everyone out. This is intended for single-process, one-client deployments.
