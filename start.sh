#!/usr/bin/env bash
set -euo pipefail

if [[ ! -f .env ]]; then
  touch .env
fi

set_env_default() {
  local name="$1"
  local value="$2"
  if ! grep -qE "^\${name}=" .env; then
    printf '%s=%s\n' "$name" "$value" >> .env
  fi
}

set_env_default PORT 3002
set_env_default AI_BASE_URL https://bansos.gratis/v1
set_env_default AI_MODEL claude-opus-5.5
set_env_default ALLOWED_ORIGIN '*'

if ! grep -q '^AI_API_KEY=.' .env; then
  printf 'Masukkan API key BANSOS.GRATIS (input disembunyikan): '
  read -r -s AI_KEY
  printf '\n'
  if [[ -z "$AI_KEY" ]]; then
    echo 'API key kosong. Startup dibatalkan.'
    exit 1
  fi
  sed -i '/^AI_API_KEY=/d' .env
  printf 'AI_API_KEY=%s\n' "$AI_KEY" >> .env
  unset AI_KEY
fi

echo 'Menjalankan backend ZousiX di port 3002...'
node server/index.js &
BACKEND_PID=$!
trap 'kill "$BACKEND_PID" 2>/dev/null || true' EXIT INT TERM

for attempt in {1..15}; do
  if curl -fsS http://127.0.0.1:3002/health >/dev/null 2>&1; then
    break
  fi
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo 'Backend gagal dijalankan. Periksa pesan error di atas.'
    exit 1
  fi
  sleep 1
done

if ! curl -fsS http://127.0.0.1:3002/health >/dev/null 2>&1; then
  echo 'Backend tidak merespons di port 3002.'
  exit 1
fi

echo 'Backend aktif. Menjalankan frontend Vite...'
npm run dev -- --host 0.0.0.0
