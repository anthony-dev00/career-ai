# Prerequisites

Everything you need installed before cloning the repo.

---

## Required tools

| Tool | Min version | Purpose |
| --- | --- | --- |
| **Node.js** | 22.13.0 | Web, AI, Print apps + package builds |
| **pnpm** | 10.13.1 | Monorepo package manager |
| **Python** | 3.12.x | Service (FastAPI) backend |
| **PostgreSQL** | 15+ | Primary database |
| **Redis** | 7+ | Cache, Celery broker, Inngest state |
| **Docker** | 24+ | Inngest dev server |
| **FFmpeg** | 6+ | Audio/video processing (service) |
| **SoX** | 14+ | Audio analysis (service) |
| **Git** | 2.30+ | Version control |

---

## Install by OS

### macOS

```bash
# Homebrew (if not installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Core tools
brew install node@22 pnpm python@3.12 postgresql@15 redis ffmpeg sox git

# Docker Desktop
brew install --cask docker

# Start services (they won't auto-start)
brew services start postgresql@15
brew services start redis
```

> **Apple Silicon note:** All dependencies have native ARM builds. No Rosetta needed.

### Linux (Ubuntu / Debian)

```bash
# System packages
sudo apt update && sudo apt install -y \
  build-essential curl git ffmpeg sox \
  libsndfile1-dev libfftw3-dev libopenblas-dev \
  portaudio19-dev praat postgresql redis-server

# Node 22 via NodeSource
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# pnpm
corepack enable && corepack prepare pnpm@10.13.1 --activate

# Python 3.12 via deadsnakes PPA
sudo add-apt-repository ppa:deadsnakes/ppa -y
sudo apt install -y python3.12 python3.12-venv python3.12-dev

# Docker Engine
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# Log out and back in for group change to take effect

# Start services
sudo systemctl enable --now postgresql redis-server
```

### Linux (Fedora / RHEL)

```bash
# System packages
sudo dnf install -y gcc gcc-c++ make curl git ffmpeg sox \
  libsndfile-devel fftw-devel openblas-devel \
  portaudio-devel praat postgresql-server redis

# Node 22 via NodeSource
curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
sudo dnf install -y nodejs

# pnpm
corepack enable && corepack prepare pnpm@10.13.1 --activate

# Python 3.12
sudo dnf install -y python3.12 python3.12-devel

# Docker
sudo dnf install -y dnf-plugins-core
sudo dnf config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo
sudo dnf install -y docker-ce docker-ce-cli containerd.io
sudo systemctl enable --now docker
sudo usermod -aG docker $USER

# Init and start PostgreSQL
sudo postgresql-setup --initdb
sudo systemctl enable --now postgresql redis
```

### Windows

> **Recommended:** Use WSL2 with Ubuntu and follow the Linux instructions above. Native Windows development is possible but not officially supported.

If using native Windows:

```powershell
# Install Chocolatey (admin PowerShell)
Set-ExecutionPolicy Bypass -Scope Process -Force
[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))

# Core tools
choco install nodejs-lts python312 postgresql15 redis-64 git ffmpeg sox docker-desktop -y

# pnpm
corepack enable && corepack prepare pnpm@10.13.1 --activate
```

---

## Verify your setup

Run each command and confirm the output meets the minimum version:

```bash
node -v          # v22.13.0+
pnpm -v          # 10.13.1
python3 --version # 3.12.x
psql --version   # 15+
redis-cli --version # 7+
docker --version # 24+
ffmpeg -version  # 6+
sox --version    # 14+
git --version    # 2.30+
```

If any command fails, revisit the install step for your OS above.

---

## Dependency map

```mermaid
graph TD
    subgraph "Runtime"
        NODE["Node.js 22+"]
        PY["Python 3.12"]
        PNPM["pnpm 10.13"]
    end

    subgraph "Data stores"
        PG["PostgreSQL 15+"]
        REDIS["Redis 7+"]
    end

    subgraph "Infrastructure"
        DOCKER["Docker 24+"]
    end

    subgraph "System libraries"
        FF["FFmpeg 6+"]
        SOX["SoX 14+"]
    end

    NODE --> PNPM
    PNPM --> WEB["apps/web"]
    PNPM --> AI["apps/ai"]
    PNPM --> PRINT["apps/print"]
    PY --> SERVICE["apps/service"]
    PG --> WEB
    PG --> AI
    PG --> SERVICE
    REDIS --> WEB
    REDIS --> AI
    REDIS --> SERVICE
    DOCKER --> INNGEST["Inngest dev server"]
    FF --> SERVICE
    SOX --> SERVICE
```

---

Next: [Clone and install](./Clone%20and%20install.md)
