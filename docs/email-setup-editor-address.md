# Email setup: send as editor@tastytechbytes.com

Goal: send mail from `editor@tastytechbytes.com` through Gmail, using Cloudflare Email Service as the SMTP server.

Setup summary:
- DNS is on Cloudflare. Email Routing already receives mail for the domain.
- Cloudflare Email Sending (beta) sends the outgoing mail, signed with DKIM for `tastytechbytes.com`.
- Gmail's "Send mail as" uses Cloudflare's SMTP server.

Known limits:
- Email Sending is in beta.
- Sending to arbitrary recipients requires the Workers Paid plan.
- The SMTP host is `smtp.mx.cloudflare.net`, port `465`, implicit TLS. Port `587` and `route1.mx.cloudflare.net` do not work for sending.

Do not paste the API token into chat, notes, or commits. Paste it only into the Gmail password field.

---

## Step 1: Onboard the domain for sending

🖱 **Dashboard:** https://dash.cloudflare.com → your account → **Compute → Email Service → Email Sending** → **Onboard Domain** → `tastytechbytes.com` → **Done**

This adds `cf-bounce` records. It does not change the existing Email Routing records on the root domain.

## Step 2: Check the DNS records

Preflight:

```bash
dig +short NS tastytechbytes.com
```

Expect `*.ns.cloudflare.com`. If it shows anything else, stop: Email Service requires Cloudflare DNS.

Verify:

```bash
dig +short TXT cf-bounce._domainkey.tastytechbytes.com
dig +short TXT cf-bounce.tastytechbytes.com
```

Expect:
- A `v=DKIM1; ...` line from the first command.
- A `v=spf1 include:_spf.mx.cloudflare.net ~all` line from the second.

DNS can take 5–15 minutes. Re-run the commands until both lines appear.

## Step 3: Create an API token for SMTP

🖱 **Dashboard:** https://dash.cloudflare.com/profile/api-tokens → **Create Token** → **Create Custom Token** → add permission **Account · Email Sending · Edit** → **Continue to summary** → **Create Token**

Copy the token once. Keep it in your password manager. It is the SMTP password.

## Step 4: Add the SMTP server in Gmail

🖱 **Gmail:** Settings (gear) → **See all settings** → **Accounts and Import** → **Send mail as** → **Add another email address**

1. Name: `Editor`. Email address: `editor@tastytechbytes.com`. Leave "Treat as an alias" checked. Click **Next Step**.
2. Choose **Send through your SMTP server**. Enter:
   - SMTP server: `smtp.mx.cloudflare.net`
   - Port: `465`
   - Username: `api_token` (the literal text, not `editor`)
   - Password: the token from Step 3
   - Select **Secured connection using SSL**
3. Click **Add Account**. Gmail tests the connection.

If Gmail asks for a confirmation code, it was sent to `editor@tastytechbytes.com`. Cloudflare Email Routing forwards it to your Gmail inbox. Open it and enter the code.

## Step 5: Send a test message

1. In Gmail, compose a new message. In the From field, choose `editor@tastytechbytes.com`.
2. Send it to an address outside your Gmail, such as a second personal account.
3. Open the message there and choose **Show original**.

Expect these results:
- `dkim=pass` with `header.d=tastytechbytes.com`
- `spf=pass`
- `dmarc=pass`

If any of them fail, record the authentication lines from Show original. Do not paste the token.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Gmail "could not connect" | Wrong port or host | Use `smtp.mx.cloudflare.net`, port `465`, SSL |
| Gmail "authentication failed" | Username is not `api_token`, or token lacks permission | Username `api_token`. Recreate the token with **Email Sending · Edit** |
| Mail rejected with a domain error | Domain not onboarded for sending | Redo Step 1, then check Step 2 |
| DKIM fails in Show original | DNS not propagated, or signed for another domain | Re-run Step 2. Confirm the message came out through Cloudflare |
| Sending blocked for recipients | Workers Paid plan not active | Check the plan under Workers & Pages |

## Revoking the token

If the token is exposed, revoke it: https://dash.cloudflare.com/profile/api-tokens → find the token → **Roll** or **Delete**. Then update the Gmail SMTP password under the same "Send mail as" entry.
