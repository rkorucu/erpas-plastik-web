#!/usr/bin/env bash
# Tüm testler. Gerekenler (repo dışında): mkdir -p /tmp/pwdeps && cd /tmp/pwdeps && npm i playwright js-yaml
#   (google-chrome yoksa: npx playwright install chromium). NODE_PATH ile başka yer gösterilebilir.
# Kullanım: bash test/calistir.sh [ekran_görüntüsü_dizini]
set -u
cd "$(dirname "$0")/.."
SONUC=${SONUC_DIZIN:-/tmp/erpas-test-sonuc}; mkdir -p "$SONUC"
kod=0
echo "=== 1) BASE_PATH=/erpas-plastik-web (GitHub Pages) ==="
BASE_PATH=/erpas-plastik-web node build.js || exit 1
BASE_PATH=/erpas-plastik-web PORT=8091 EKRAN_DIZIN="${1:-}" SONUC_JSON="$SONUC/base.json" node test/site.test.js > "$SONUC/base.log" 2>&1 || kod=1
tail -1 "$SONUC/base.log"
echo "=== 2) Kök (BASE_PATH yok) ==="
node build.js || exit 1
PORT=8093 SONUC_JSON="$SONUC/kok.json" node test/site.test.js > "$SONUC/kok.log" 2>&1 || kod=1
tail -1 "$SONUC/kok.log"
echo "=== 3) Tek sayfa önizleme ==="
node tek-sayfa.js >/dev/null && SONUC_JSON="$SONUC/tek.json" node test/tek.test.js > "$SONUC/tek.log" 2>&1 || kod=1
tail -1 "$SONUC/tek.log"
echo "=== 4) Yönetim paneli ==="
SONUC_JSON="$SONUC/cms.json" node test/cms.test.js > "$SONUC/cms.log" 2>&1 || kod=1
tail -1 "$SONUC/cms.log"
echo "=== 5) Form uç noktası (Cloudflare Worker -> Notion) ==="
node test/worker.test.mjs > "$SONUC/worker.log" 2>&1 || kod=1
tail -1 "$SONUC/worker.log"
echo; grep -h "^KALDI" "$SONUC"/*.log || echo "Tüm kontroller geçti."
exit $kod
