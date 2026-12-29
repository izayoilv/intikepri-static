#!/bin/sh
set -eu

BASE_URL=${BASE_URL:-https://intikepri-static-staging.izayoilv.workers.dev}
BASE_URL=${BASE_URL%/}
BASE_HOST=${BASE_URL#*://}
BASE_HOST=${BASE_HOST%%/*}

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

header_value() {
  hv_headers=$1
  hv_name=$2
  printf '%s\n' "$hv_headers" | awk -v name="$(printf '%s' "$hv_name" | tr '[:upper:]' '[:lower:]')" '
    BEGIN { IGNORECASE = 1 }
    {
      line = $0
      sub(/\r$/, "", line)
      pos = index(line, ":")
      if (pos > 0) {
        key = tolower(substr(line, 1, pos - 1))
        if (key == name) {
          value = substr(line, pos + 1)
          sub(/^[ \t]+/, "", value)
          print value
          exit
        }
      }
    }
  '
}

fetch() {
  fetch_path=$1
  fetch_body=$2
  fetch_headers=$3
  fetch_expected=$4
  fetch_status=$(curl -sS --connect-timeout 10 --max-time 30 \
    -D "$fetch_headers" -o "$fetch_body" -w '%{http_code}' "$BASE_URL$fetch_path")
  if [ "$fetch_status" != "$fetch_expected" ]; then
    fail "$fetch_path returned $fetch_status (expected $fetch_expected)"
  fi
}

assert_header() {
  ah_headers=$1
  ah_name=$2
  ah_expected=$3
  ah_actual=$(header_value "$(cat "$ah_headers")" "$ah_name")
  case "$ah_actual" in
    *"$ah_expected"*) ;;
    *) fail "$ah_name was '$ah_actual' (expected to contain '$ah_expected')" ;;
  esac
}

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' 0 1 2 15

for route in / /tentang-kami/ /berita/ /agenda/ /galeri/ /direktori/ /pustaka/ /bergabung/; do
  slug=$(printf '%s' "$route" | tr -cd 'a-zA-Z0-9' || true)
  [ -n "$slug" ] || slug=home
  fetch "$route" "$TMP_DIR/$slug.body" "$TMP_DIR/$slug.headers" 200
  assert_header "$TMP_DIR/$slug.headers" "X-Content-Type-Options" "nosniff"
  assert_header "$TMP_DIR/$slug.headers" "X-Frame-Options" "SAMEORIGIN"
  assert_header "$TMP_DIR/$slug.headers" "Content-Security-Policy" "object-src 'none'"
  assert_header "$TMP_DIR/$slug.headers" "Cache-Control" "no-cache"
  case "$BASE_HOST" in
    *.workers.dev)
      assert_header "$TMP_DIR/$slug.headers" "X-Robots-Tag" "noindex"
      ;;
  esac
  if ! grep -qi '<html' "$TMP_DIR/$slug.body"; then
    fail "$route did not return HTML"
  fi
  if grep -q '/_next/' "$TMP_DIR/$slug.body"; then
    fail "$route still references /_next/ assets"
  fi
done

asset=$(grep -oE '/_astro/[^" ]+\.(js|css)' "$TMP_DIR/home.body" | head -1 || true)
if [ -n "$asset" ]; then
  fetch "$asset" "$TMP_DIR/asset.body" "$TMP_DIR/asset.headers" 200
  assert_header "$TMP_DIR/asset.headers" "Cache-Control" "max-age=31536000"
  assert_header "$TMP_DIR/asset.headers" "Cache-Control" "immutable"
else
  fail "no /_astro/*.js or *.css asset referenced from home"
fi

fetch /images/og-image.jpg "$TMP_DIR/image.body" "$TMP_DIR/image.headers" 200
assert_header "$TMP_DIR/image.headers" "Cache-Control" "max-age=2592000"
assert_header "$TMP_DIR/image.headers" "Cache-Control" "immutable"

fetch /favicon.ico "$TMP_DIR/favicon.body" "$TMP_DIR/favicon.headers" 200
assert_header "$TMP_DIR/favicon.headers" "Cache-Control" "max-age=604800"

fetch /robots.txt "$TMP_DIR/robots.body" "$TMP_DIR/robots.headers" 200
grep -q 'Sitemap:' "$TMP_DIR/robots.body" || fail "robots.txt missing Sitemap"
assert_header "$TMP_DIR/robots.headers" "Cache-Control" "no-cache"

fetch /sitemap.xml "$TMP_DIR/sitemap.body" "$TMP_DIR/sitemap.headers" 200
grep -q '<urlset' "$TMP_DIR/sitemap.body" || fail "sitemap.xml missing urlset"
assert_header "$TMP_DIR/sitemap.headers" "Content-Type" "xml"
assert_header "$TMP_DIR/sitemap.headers" "Cache-Control" "no-cache"

fetch /halaman-yang-tidak-ada/ "$TMP_DIR/notfound.body" "$TMP_DIR/notfound.headers" 404
grep -q 'Halaman tidak ditemukan' "$TMP_DIR/notfound.body" || fail "custom 404 content missing"

redirect_headers="$TMP_DIR/redirect.headers"
redirect_status=$(curl -sS --connect-timeout 10 --max-time 30 \
  -D "$redirect_headers" -o /dev/null -w '%{http_code}' "$BASE_URL/tentang-kami")
case "$redirect_status" in
  301|302|307|308) ;;
  *) fail "/tentang-kami expected redirect, got $redirect_status" ;;
esac
location=$(header_value "$(cat "$redirect_headers")" "Location")
case "$location" in
  */tentang-kami/) ;;
  *) fail "/tentang-kami redirect Location was '$location'" ;;
esac

if [ -n "${WWW_URL:-}" ]; then
  www_url=${WWW_URL%/}
  www_headers="$TMP_DIR/www.headers"
  www_path="/tentang-kami/?utm_source=smoke"
  www_status=$(curl -sS --connect-timeout 10 --max-time 30 \
    -D "$www_headers" -o /dev/null -w '%{http_code}' "$www_url$www_path")
  if [ "$www_status" != "301" ]; then
    fail "$www_url$www_path returned $www_status (expected 301)"
  fi
  www_location=$(header_value "$(cat "$www_headers")" "Location")
  case "$www_location" in
    "$BASE_URL$www_path") ;;
    *) fail "$www_url redirect Location was '$www_location' (expected $BASE_URL$www_path)" ;;
  esac
fi

if [ -f dist/_redirects ]; then
  redirect_pair=$(awk 'NF >= 3 && $1 ~ /^\// && $2 ~ /^\// && $3 == 301 { print $1 " " $2; exit }' dist/_redirects 2>/dev/null || true)
  if [ -n "$redirect_pair" ]; then
    redirect_source=$(printf '%s\n' "$redirect_pair" | cut -d' ' -f1)
    redirect_target=$(printf '%s\n' "$redirect_pair" | cut -d' ' -f2)
    rule_headers="$TMP_DIR/rule-redirect.headers"
    rule_status=$(curl -sS --connect-timeout 10 --max-time 30 \
      -D "$rule_headers" -o /dev/null -w '%{http_code}' "$BASE_URL$redirect_source")
    if [ "$rule_status" != "301" ]; then
      fail "$redirect_source returned $rule_status (expected 301)"
    fi
    rule_location=$(header_value "$(cat "$rule_headers")" "Location")
    case "$rule_location" in
      *"$redirect_target") ;;
      *) fail "$redirect_source redirect Location was '$rule_location' (expected $redirect_target)" ;;
    esac
  fi
fi

if [ -f src/data/news.json ]; then
  news_slug=$(jq -r '.[0].slug // empty' src/data/news.json 2>/dev/null || true)
  if [ -n "$news_slug" ]; then
    fetch "/berita/$news_slug/" "$TMP_DIR/article.body" "$TMP_DIR/article.headers" 200
    grep -q 'application/ld+json' "$TMP_DIR/article.body" || fail "article missing JSON-LD"
    grep -q 'rel="canonical"' "$TMP_DIR/article.body" || fail "article missing canonical"
  fi
fi

echo "Static Worker smoke checks passed for $BASE_URL"
