# Runbook — OAuth Provider 5xx

**Severity:** Sev-2 (Sev-1 if all OAuth methods affected and no email/password fallback).
**Last reviewed:** 2026-05-26.

OAuth provider (Google, Microsoft, Apple) is returning sustained 5xx, slow
responses, or token-exchange failures during sign-in. New sign-ins via that
provider fail.

---

## 1. Symptoms

- Better Stack monitor on `https://auth.mythorneai.com/health` may stay green
  (we don't depend on provider for `/health`).
- `apps/auth` OTel errors with `googleapis.com` / `login.microsoftonline.com`
  / `appleid.apple.com` and `5xx` or `timeout`.
- User reports: "Sign in with Google is stuck" / "Got an error after clicking
  the Google button."
- Provider status page shows incident.

---

## 2. Blast radius

**Broken:**
- New sign-ins via the affected provider.
- Re-auth flows that prompt for fresh consent.
- Account-linking flows.

**Still working:**
- Existing sessions (we use long-lived session cookies; no provider re-check
  per request).
- Other OAuth providers.
- Email/password sign-in (if enabled — confirm per `apps/auth` config).
- All authenticated functionality once already signed in.

---

## 3. Immediate mitigations (first 10 minutes)

1. **Identify affected provider(s).** Check OTel by upstream host.

2. **Status page.** `Core Services` → `Performance Issues`. Banner:
   `Sign-in with {Provider} is currently unavailable due to a provider
   issue. Other sign-in methods work normally.`

3. **Notify** `#oncall` + `#engineering`. Include affected provider list and
   whether email/password is available as fallback.

4. **Hide the broken provider button in the sign-in UI** if outage > 15 min.
   Better than letting users repeatedly hit a failing flow:
   ```sh
   # Feature flag toggle
   infisical secrets set AUTH_PROVIDER_GOOGLE_ENABLED=false --env=production
   # apps/auth and apps/web redeploy (env-only, ~30s)
   ```
   The buttons are server-rendered from this flag list. Re-enable on recovery.

5. **Do not** rotate OAuth client credentials. 5xx ≠ credential failure.

---

## 4. Diagnosis

### 4.1 Provider vs us

```sh
# From any host:
curl -I https://accounts.google.com/.well-known/openid-configuration
curl -I https://login.microsoftonline.com/common/.well-known/openid-configuration
curl -I https://appleid.apple.com/.well-known/openid-configuration
```

Non-200 on the discovery doc = provider issue. Check their status page for
confirmation.

### 4.2 Token exchange specifically

If discovery is fine but `/token` exchange fails, that's a focused issue —
often a brief provider blip. Wait 5 min, retest. If persistent, status-page it.

### 4.3 Our OAuth client config

```sh
# Verify client ID + secret present and unrotated
infisical secrets get GOOGLE_CLIENT_ID --env=production --plain | tail -c 8
infisical secrets get GOOGLE_CLIENT_SECRET --env=production --plain | wc -c
```

If `400 invalid_client`, secrets are wrong. Check provider console for the
correct client ID + secret and update via Infisical.

### 4.4 Redirect URI mismatch

`400 redirect_uri_mismatch` means our configured redirect URI doesn't match
the provider's allow-list. Usually triggered by a domain change (e.g.
`auth.mythorneai.com` → `auth.thornelearning.com`).

Fix in provider console; not all providers propagate the change instantly
(Google ~1 min, Microsoft ~5 min, Apple up to 1 h).

---

## 5. Fix paths

### 5.1 Provider-side incident

Watch their status page. We can't fix it. Communicate, hide the button, and
wait. On recovery, un-hide and confirm via incognito test sign-in.

### 5.2 Our client config wrong

Update in Infisical → `apps/auth` and `apps/web` redeploy. Test incognito
sign-in before reopening to users.

### 5.3 All OAuth providers down

Rare — usually means our outbound networking is broken, not all providers
simultaneously.
1. Check egress from `apps/auth` host: `curl -v https://accounts.google.com/`.
2. If egress is broken, this is a Sev-1 networking incident not an OAuth
   incident. Escalate to whoever owns hosting (Dokploy / Hetzner).
3. While networking is broken, only email/password sign-in works. If we
   don't have email/password enabled, **sign-in is fully broken** — Sev-1
   announce.

---

## 6. Recovery validation

- Discovery doc returns 200 for affected provider.
- Test sign-in completes end-to-end with a real test account (incognito,
  fresh OAuth consent).
- OTel `apps/auth` 5xx rate from `googleapis.com` / equivalent back to
  baseline.
- Re-enable the provider button(s) you hid.
- Status page incident closed.

---

## 7. Post-incident

- Postmortem if any provider was hidden from the UI for > 30 min OR if all
  OAuth was broken.
- Always file:
  - Add a synthetic check that performs an actual OAuth round-trip (not just
    discovery doc) on a test account, per provider, every 5 min.
  - Verify the "hide the button" feature flag was respected by all sign-in
    surfaces (mobile too, if mobile exists).
  - If a redirect-URI change caused it: update [deploy-safety.md](../deploy-safety.md)
    domain-change checklist.
