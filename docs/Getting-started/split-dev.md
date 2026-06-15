# Split dev: Web on Windows, Auth on VMware VM

## Architecture

| Component | Runs on | Default URL |
|-----------|---------|-------------|
| `apps/web` | Windows | `http://localhost:3000` |
| `apps/auth` | Linux VM | `http://<VM_IP>:4000` |
| PostgreSQL | Windows host | `192.168.131.109:5432` (use `ipconfig`) |
| Redis (optional) | VM | `redis://<VM_IP>:6379/0` |

## 1. Environment files

On **Windows** (`C:\dev_demo\ThorneAI`):

```powershell
copy apps\web\.env.split-dev.example apps\web\.env.local
```

Edit `apps\web\.env.local`:

- `DATABASE_URL` — Postgres on the **Windows** machine. Use `192.168.131.109` (not `.111`). If password auth still fails when web runs on the same PC as Postgres, try `127.0.0.1` instead of the LAN IP.
- `AUTH_APP_URL`, `BETTER_AUTH_URL`, `JWT_ISSUER` — VM IP from `ip -4 addr show ens33` on the guest.
- `INTERNAL_API_KEY`, `THORNEAI_SECRET` — must match `apps/auth/.env` on the VM.

On the **VM**, `apps/auth/.env` must include:

```env
AUTH_APP_URL=http://<VM_IP>:4000
BETTER_AUTH_URL=http://<VM_IP>:4000
JWT_ISSUER=http://<VM_IP>:4000
WEB_APP_URL=http://localhost:3000
DATABASE_URL=postgresql://postgres:<password>@192.168.131.109:5432/thorneai
```

Start auth:

```bash
pnpm --filter @thorneai/auth dev:e2e
```

## 2. Verify from Windows (PowerShell)

```powershell
# Postgres (on Windows)
Test-NetConnection 192.168.131.109 -Port 5432

# Auth on VM — must succeed before login works
Test-NetConnection <VM_IP> -Port 4000
curl http://<VM_IP>:4000/.well-known/jwks.json
```

If **ping works but TCP to port 4000 fails**, VMware NAT is blocking host→guest traffic. Fixes:

1. **NAT port forwarding** — Virtual Network Editor → VMnet8 → NAT Settings → forward host `4000` → guest `<VM_IP>:4000`, then use `AUTH_APP_URL=http://127.0.0.1:4000` on Windows.
2. **Host-only (VMnet1)** or **Bridged** — see VMware docs; update `AUTH_APP_URL` to the VM’s new IP.
3. **Run web on the VM** — `pnpm --filter web dev` and use the VM browser.

## 3. Restart after env changes

```powershell
# Windows
# Ctrl+C, then:
cd apps\web
npx next dev
```

```bash
# VM — restart auth after editing apps/auth/.env
pnpm --filter @thorneai/auth dev:e2e
```
