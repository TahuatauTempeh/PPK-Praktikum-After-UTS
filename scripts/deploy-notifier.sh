#!/usr/bin/env bash
# Deploy folder functions/ ke Heroku tanpa membutuhkan git-subtree.
#
# Pemakaian (kolaborator, service account sudah ada di config var):
#   HEROKU_APP=ppk-notifier ./scripts/deploy-notifier.sh
#
# Pemakaian (pemilik, sekaligus mengganti service account):
#   FIREBASE_SERVICE_ACCOUNT_FILE=/path/service-account.json \
#   HEROKU_APP=ppk-notifier \
#   ./scripts/deploy-notifier.sh
#
# Jika Procfile berisi proses `web`, script menjalankan satu web dyno yang juga
# menjadi listener notifikasi (ENABLE_NOTIFICATION_WORKER=true) dan mematikan
# worker. Jika tidak, script menjalankan satu worker dyno.
#
# Script ini tidak membuat app Heroku. Buat app dan buildpack lebih dulu:
#   heroku create ppk-notifier --region us
#   heroku buildpacks:set heroku/nodejs -a ppk-notifier

set -euo pipefail

APP="${HEROKU_APP:-ppk-notifier}"
SERVICE_ACCOUNT_FILE="${FIREBASE_SERVICE_ACCOUNT_FILE:-}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

if [[ -n "$SERVICE_ACCOUNT_FILE" && ! -f "$SERVICE_ACCOUNT_FILE" ]]; then
  echo "Service account tidak ditemukan: $SERVICE_ACCOUNT_FILE" >&2
  exit 1
fi

if ! command -v heroku >/dev/null 2>&1; then
  echo "Heroku CLI tidak ditemukan." >&2
  exit 1
fi

if ! heroku auth:whoami >/dev/null 2>&1; then
  echo "Heroku CLI belum login. Jalankan: heroku login" >&2
  exit 1
fi

echo "Menyiapkan paket deploy dari commit $(git -C "$ROOT" rev-parse --short HEAD)..."
git -C "$ROOT" archive HEAD:functions | tar -x -C "$TMP_DIR"

git -C "$TMP_DIR" init -b main >/dev/null
git -C "$TMP_DIR" add -A
git -C "$TMP_DIR" -c user.name='Notifier Deploy' \
  -c user.email='deploy@local' \
  commit -m "deploy: ${APP}" >/dev/null
git -C "$TMP_DIR" remote add heroku "https://git.heroku.com/${APP}.git"

if [[ -n "$SERVICE_ACCOUNT_FILE" ]]; then
  echo "Menyimpan service account ke config var Heroku..."
  SECRET_B64="$(base64 < "$SERVICE_ACCOUNT_FILE" | tr -d '\n')"
  if ! heroku config:set "FIREBASE_SERVICE_ACCOUNT_JSON=${SECRET_B64}" -a "$APP" >/dev/null 2>&1; then
    echo "Gagal menyimpan FIREBASE_SERVICE_ACCOUNT_JSON. Periksa akses app Heroku." >&2
    exit 1
  fi
  unset SECRET_B64
elif [[ -z "$(heroku config:get FIREBASE_SERVICE_ACCOUNT_JSON -a "$APP" 2>/dev/null)" ]]; then
  echo "FIREBASE_SERVICE_ACCOUNT_JSON belum ada di app ${APP}." >&2
  echo "Minta pemilik app mengisinya, atau isi FIREBASE_SERVICE_ACCOUNT_FILE." >&2
  exit 1
fi

if grep -q '^web:' "$TMP_DIR/Procfile"; then
  PROCESS=web
  echo "Mengaktifkan listener notifikasi di web dyno..."
  heroku config:set ENABLE_NOTIFICATION_WORKER=true -a "$APP" >/dev/null
else
  PROCESS=worker
fi

echo "Push ke Heroku..."
# Repo deploy dibangun ulang dari commit lokal, jadi histori Heroku selalu
# diganti. Ini normal untuk artefak deploy, bukan repo sumber.
git -C "$TMP_DIR" push --force heroku main

echo "Mengatur satu ${PROCESS} Basic..."
if [[ "$PROCESS" == web ]]; then
  # Satu listener saja; worker terpisah akan menggandakan beban.
  heroku ps:scale web=1 worker=0 -a "$APP"
else
  heroku ps:scale worker=1 web=0 -a "$APP"
fi
heroku ps:type "${PROCESS}=basic" -a "$APP"

echo "Selesai. Lihat log dengan: heroku logs --tail -a $APP"
