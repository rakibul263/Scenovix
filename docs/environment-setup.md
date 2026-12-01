# macOS Environment Setup Guide

This guide documents the exact steps to install and run Scenovix on macOS.

## 1. Install Homebrew (if not installed)

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

## 2. Install Git & Node.js LTS

Install Git (via Xcode Command Line Tools or Homebrew) and manage Node.js LTS (`>= 22.0.0`) with `nvm`:

```bash
brew install git nvm
```

Install and select Node.js LTS:

```bash
nvm install --lts
nvm use --lts
node -v
```

## 3. Enable or Install pnpm

Enable `pnpm` via Corepack (bundled with Node.js) or install the standalone pnpm binary:

```bash
corepack enable
corepack prepare pnpm@latest --activate
pnpm -v
```

Verify versions:

```bash
node -v
pnpm -v
git --version
```

## 4. (Optional) Install Docker Desktop

Docker is **not** required to run the Phase 1 Next.js and NestJS applications. Install Docker Desktop only when optional backing services (such as Redis in `docker-compose.yml`) are needed:

```bash
brew install --cask docker
docker --version
```

## 5. Clone & Configure Scenovix

```bash
git clone <repository-url>
cd Scenovix
cp .env.example .env
pnpm install
```

## 6. Verify & Start Development Servers

Run validation checks:

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test
```

Start both applications:

```bash
pnpm dev
```

Access:

- **Frontend**: `http://localhost:3000`
- **Backend Health Check**: `http://localhost:4000/api/v1/health`
