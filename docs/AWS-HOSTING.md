# Hosting many clients on AWS (Lightsail) with a suspend switch

One small Linux server runs **every client site**. Each client gets its own process (systemd service), its own data folder and its own domain(s). Caddy sits in front, issuing free HTTPS certificates automatically. `sitectl` is the one command you use to manage it all.

```
            client1.com ─┐                     ┌─ trade-site@client1 (port 4001) ─ /srv/clients/client1
 Internet ─ client2.com ─┼─ Caddy (HTTPS) ─────┼─ trade-site@client2 (port 4002) ─ /srv/clients/client2
            client3.com ─┘   :80 / :443        └─ trade-site@client3 (port 4003) ─ /srv/clients/client3
```

**Suspending a client** (`sitectl suspend`) does not stop a server. That client's site switches to a neutral *"temporarily unavailable"* page within seconds. It returns HTTP 503, which tells Google the outage is temporary. Their content, leads and settings stay untouched, and `sitectl resume` brings the site back instantly.

---

## 1. Create the server (about 10 minutes)

1. Sign in to the AWS console and open **Lightsail** (https://lightsail.aws.amazon.com).
2. **Create instance** → Linux/Unix → **OS Only → Ubuntu 24.04 LTS**.
3. Pick a plan. Each site uses roughly 50–100 MB of memory, so as a rough guide:
   - 1 GB RAM: up to about 8 small sites (the setup script adds swap)
   - 2 GB RAM: about 20 sites
   - Upgrade later by taking a snapshot and creating a bigger instance from it.
   Check current prices on the Lightsail pricing page.
4. Name it (e.g. `sites-1`) → **Create**.
5. **Networking tab**:
   - **Create static IP** and attach it to the instance. It's free while attached; write the IP down.
   - **IPv4 Firewall**: keep SSH (22) and HTTP (80), and **add HTTPS (443)**.
6. **Snapshots tab** → enable **automatic snapshots**. These are daily whole-server backups for a small monthly charge.

## 2. Install everything (one command)

Click **Connect using SSH** in Lightsail (a browser terminal opens), then run:

```bash
curl -fsSL https://raw.githubusercontent.com/UNP-Smogdan/trade-site-system/main/ops/setup-server.sh -o setup.sh
```

```bash
sudo ACME_EMAIL=you@youragency.com bash setup.sh
```

This installs Node.js 22, Caddy, the `trade-site@` service, the `sitectl` command, a swap file, automatic security updates and a nightly backup (03:17).

> **Private repo?** If you make the GitHub repo private, the server can't download it anonymously. Add a read-only **deploy key** (GitHub → repo → Settings → Deploy keys), then run with `REPO=git@github.com:UNP-Smogdan/trade-site-system.git`.

**Optional: preview links before a client's domain is ready.** If you own an agency domain, add a DNS record `*.sites.youragency.com → A → <static IP>`, then run:

```bash
sudo sitectl init --acme-email you@youragency.com --preview-domain sites.youragency.com
```

Every client then also works at `https://<slug>.sites.youragency.com`. These preview links are always `noindex`.

## 3. Add a client

```bash
sudo sitectl add northside-plumbing --domain northsideplumbing.com --domain www.northsideplumbing.com \
  --name "Northside Plumbing" --phone "(312) 555-1234" --city Chicago --region IL --industry plumbing
```
- It prints the **agency login** once; save it in your password manager.
- The first domain is the main one; the others redirect to it.
- At the client's domain registrar, create **A records** for `@` and `www` pointing to your static IP. HTTPS starts working automatically a few minutes after DNS updates.

Create the business owner's login:

```bash
sudo sitectl user northside-plumbing add maria --role client
```

Then open `https://northsideplumbing.com/admin` (or the preview link), fill everything in and run the launch checklist:

```bash
sudo sitectl check northside-plumbing
```

## 4. Day-to-day commands

| Task | Command |
|---|---|
| See all sites and their state | `sudo sitectl list` |
| Health of one site | `sudo sitectl status <slug>` |
| **Suspend** (e.g. unpaid) | `sudo sitectl suspend <slug> --reason "Invoice 1042 unpaid"` |
| Suspend with a custom public message | `... --message "This site is being updated. Please call us."` |
| Hide the phone button on the suspended page | `... --no-phone` |
| **Restore** | `sudo sitectl resume <slug>` |
| Change domains | `sudo sitectl domains <slug> newdomain.com www.newdomain.com` |
| Add/reset a login | `sudo sitectl user <slug> add <name> --role client`, `sudo sitectl user <slug> passwd <name>` |
| View logs | `sudo sitectl logs <slug>` (add `--follow` to watch live) |
| Restart | `sudo sitectl restart <slug>` or `sudo sitectl restart all` |
| Deploy code updates to all sites | `sudo sitectl update` (pulls from GitHub, restarts all sites) |
| Backup now | `sudo sitectl backup` |
| Remove a client | `sudo sitectl remove <slug> --yes` (data kept), or add `--delete-data` (archived, then deleted) |
| Lead alert webhook for one client | add `LEAD_WEBHOOK_URL=https://...` to `/etc/trade-sites/<slug>.env`, then `sitectl restart <slug>` (or set it in the admin) |

Every add, suspend, resume, domain change and removal is recorded in `/etc/trade-sites/events.log` with a timestamp and your reason. Keep it for billing disputes.

### What a suspended client experiences
- **Public site:** every page shows their business name, your message (default: *"This website is temporarily unavailable. Please check back soon."*) and a call button. It never says why.
- **Lead form:** stops accepting new requests.
- **Admin:** the owner can still sign in, view and **export their leads**, but can't edit content. A banner tells them to contact you. Your agency login keeps full access.
- **Google:** a 503 signals a temporary outage. Short suspensions (days) normally don't hurt rankings; a site suspended for weeks may start dropping out of search results.

## 5. Billing and suspension policy (put it in writing)

Do this in your client agreement *before* you ever suspend anyone:
- **Grace period:** e.g. a reminder on the due date, a final notice at day 7, suspension at day 14 if unpaid.
- **Restoration:** service is restored within one business day of payment.
- **Ownership:** the client owns their domain, content and leads. On cancellation you provide a lead export (CSV) and their content on request.
- **Cancellation:** what notice is needed and what happens to their data afterwards (e.g. deleted 30 days after cancellation).

Have a lawyer or a reputable contract template review it. The Stripe automation (planned next) will call `sitectl suspend` and `sitectl resume` automatically based on payment status.

## 6. Backups and restore

- **Nightly:** `/var/backups/trade-sites/clients-<date>.tar.gz` (last 14 kept). Each archive holds all client data plus `/etc/trade-sites`.
- **Off-server copy (recommended):** create a private S3 bucket and an IAM user that can only write to it. Install the AWS CLI and run `aws configure` as root, then run `sudo sitectl init --acme-email ... --s3-bucket your-bucket`. Backups then also upload to S3.
- **Whole-server:** Lightsail automatic snapshots.
- **Restore one client:**

```bash
sudo tar -xzf /var/backups/trade-sites/clients-<date>.tar.gz -C /tmp
```

```bash
sudo cp -a /tmp/clients/<slug>/. /srv/clients/<slug>/ && sudo chown -R tradesite: /srv/clients/<slug> && sudo sitectl restart <slug>
```

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| Browser shows a certificate error on a new domain | DNS isn't pointing at the static IP yet, or port 443 isn't open in the Lightsail firewall. Check with `dig +short domain.com`. |
| "502 Bad Gateway" | The site's process is down: `sudo sitectl status <slug>`, `sudo sitectl logs <slug>`, `sudo sitectl restart <slug>`. |
| Caddy problems | `sudo journalctl -u caddy -n 100`; `sudo sitectl caddyfile` prints the generated config. |
| Server feels slow or memory is full | `free -m`. Move to a bigger plan via snapshot, or move some clients to a second server. |

## Costs to plan for
Lightsail instance + snapshots + (optional) S3 storage + your domain registrar. Client domains are usually paid by the client on their own account. A single server typically costs far less per month than one client pays, so margins come from your monthly fee, not hosting.
