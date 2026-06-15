# Redis setup

Redis is used for caching, Celery task brokering, and Inngest state management.

---

## What Redis is used for

| Consumer | Purpose |
| --- | --- |
| **apps/web** | Response caching, session data |
| **apps/ai** | Inngest orchestration state, workflow caching |
| **apps/service** | Celery broker + result backend, voice interaction streams |

All apps default to `redis://127.0.0.1:6379/0` — a single local Redis instance is fine for development.

---

## 1. Install Redis

### macOS

```bash
brew install redis
brew services start redis
```

### Linux (Ubuntu / Debian)

```bash
sudo apt install -y redis-server
sudo systemctl enable --now redis-server
```

### Linux (Fedora / RHEL)

```bash
sudo dnf install -y redis
sudo systemctl enable --now redis
```

### Windows (WSL2)

```bash
# Inside WSL2 Ubuntu
sudo apt install -y redis-server
sudo service redis-server start
```

---

## 2. Verify it works

```bash
redis-cli ping
```

Expected output:

```
PONG
```

---

## 3. Configure your `.env` files

The default `REDIS_URL` in all `.env.example` files already points to local Redis. Just confirm these values exist:

### `apps/web/.env`

```env
REDIS_URL=redis://127.0.0.1:6379/0
```

### `apps/ai/.env`

```env
REDIS_URL=redis://127.0.0.1:6379/0
```

### `apps/service/.env`

```env
REDIS_URL=redis://localhost:6379
CELERY_BROKER_URL=${REDIS_URL}
CELERY_RESULT_BACKEND=${REDIS_URL}
```

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| `Could not connect to Redis at 127.0.0.1:6379` | Redis isn't running. Start it with `brew services start redis` (macOS) or `sudo systemctl start redis-server` (Linux) |
| `DENIED Redis is running in protected mode` | Either bind to `127.0.0.1` (default) or set a password in `redis.conf` |
| High memory usage in dev | Run `redis-cli FLUSHALL` to clear all data (safe in development) |

---

Next: [Docker services](./Docker%20services.md)
