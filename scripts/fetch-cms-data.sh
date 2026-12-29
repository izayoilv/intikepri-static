#!/bin/sh
set -eu

API_BASE=${API_BASE:-https://api.intikepri.com/api}
API_BASE=${API_BASE%/}
OUT_DIR=${OUT_DIR:-src/data}
PAGE_LIMIT=${PAGE_LIMIT:-100}
MAX_PAGES=${MAX_PAGES:-100}
FEED_ATTEMPTS=${FEED_ATTEMPTS:-3}
REQUEST_ATTEMPTS=${REQUEST_ATTEMPTS:-3}
RETRY_DELAY=${RETRY_DELAY:-2}

is_positive_int() {
  case "$1" in
    ''|*[!0-9]*) return 1 ;;
  esac
  [ "$1" -gt 0 ]
}

is_non_negative_int() {
  case "$1" in
    ''|*[!0-9]*) return 1 ;;
  esac
  return 0
}

if ! is_positive_int "$PAGE_LIMIT"; then
  echo "ERROR: PAGE_LIMIT must be a positive integer" >&2
  exit 1
fi
if ! is_positive_int "$MAX_PAGES"; then
  echo "ERROR: MAX_PAGES must be a positive integer" >&2
  exit 1
fi
if ! is_positive_int "$FEED_ATTEMPTS"; then
  echo "ERROR: FEED_ATTEMPTS must be a positive integer" >&2
  exit 1
fi
if ! is_positive_int "$REQUEST_ATTEMPTS"; then
  echo "ERROR: REQUEST_ATTEMPTS must be a positive integer" >&2
  exit 1
fi
if ! is_non_negative_int "$RETRY_DELAY"; then
  echo "ERROR: RETRY_DELAY must be a non-negative integer" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
TMP_DIR=$(mktemp -d "$OUT_DIR/.fetch.XXXXXX")
trap 'rm -rf "$TMP_DIR"' 0 1 2 15

pause() {
  if [ "$RETRY_DELAY" -gt 0 ]; then
    sleep "$RETRY_DELAY"
  fi
}

fetch_page() {
  fp_endpoint=$1
  fp_page=$2
  fp_dest=$3
  fp_attempt=1

  while [ "$fp_attempt" -le "$REQUEST_ATTEMPTS" ]; do
    if curl -fsS --connect-timeout 5 --max-time 30 \
      "$API_BASE/$fp_endpoint?limit=$PAGE_LIMIT&page=$fp_page" -o "$fp_dest"; then
      return 0
    fi

    fp_attempt=$((fp_attempt + 1))
    if [ "$fp_attempt" -le "$REQUEST_ATTEMPTS" ]; then
      echo "WARNING: $fp_endpoint page $fp_page request failed; retrying" >&2
      pause
    fi
  done

  return 1
}

fetch_feed_once() {
  ffo_endpoint=$1
  ffo_output=$2
  ffo_key=$3
  ffo_dest=$4
  ffo_page=1
  ffo_total=
  ffo_collected=0
  ffo_page_file="$TMP_DIR/$ffo_output.page.json"
  ffo_ndjson="$TMP_DIR/$ffo_output.ndjson"
  : > "$ffo_ndjson"

  while [ "$ffo_page" -le "$MAX_PAGES" ]; do
    if ! fetch_page "$ffo_endpoint" "$ffo_page" "$ffo_page_file"; then
      return 1
    fi

    if ! jq -e '.success == true
      and (.data.items | type == "array")
      and (.data.items | all(type == "object"))
      and (.data.total | type == "number")' "$ffo_page_file" >/dev/null; then
      echo "WARNING: $ffo_output page $ffo_page returned an invalid response" >&2
      return 1
    fi

    ffo_page_total=$(jq -r '.data.total' "$ffo_page_file")
    ffo_count=$(jq -r '.data.items | length' "$ffo_page_file")

    if [ -n "$ffo_total" ] && [ "$ffo_page_total" != "$ffo_total" ]; then
      echo "WARNING: $ffo_output total changed between pages" >&2
      return 1
    fi
    ffo_total=$ffo_page_total

    jq -c '.data.items[]' "$ffo_page_file" >> "$ffo_ndjson"
    ffo_collected=$((ffo_collected + ffo_count))

    if [ "$ffo_collected" -ge "$ffo_total" ]; then
      break
    fi
    if [ "$ffo_count" -eq 0 ] || [ "$ffo_count" -lt "$PAGE_LIMIT" ]; then
      break
    fi

    ffo_page=$((ffo_page + 1))
  done

  if [ -z "$ffo_total" ]; then
    echo "WARNING: $ffo_output returned no pages" >&2
    return 1
  fi
  if [ "$ffo_collected" -ne "$ffo_total" ]; then
    echo "WARNING: $ffo_output returned $ffo_collected of $ffo_total items" >&2
    return 1
  fi

  if ! jq -s '.' "$ffo_ndjson" > "$ffo_dest"; then
    return 1
  fi

  ffo_actual=$(jq 'length' "$ffo_dest")
  case "$ffo_actual" in
    ''|*[!0-9]*)
      echo "WARNING: $ffo_output snapshot has an invalid item count" >&2
      return 1
      ;;
  esac
  if [ "$ffo_actual" -ne "$ffo_total" ]; then
    echo "WARNING: $ffo_output snapshot has $ffo_actual items, expected $ffo_total" >&2
    return 1
  fi

  if ! ffo_unique=$(jq --arg key "$ffo_key" '[.[] | .[$key]] as $keys
    | if ($keys | all(. != null and . != ""))
      then ($keys | unique | length)
      else -1
      end' "$ffo_dest"); then
    echo "WARNING: $ffo_output snapshot has invalid keys" >&2
    return 1
  fi
  case "$ffo_unique" in
    ''|*[!0-9-]*)
      echo "WARNING: $ffo_output snapshot has an invalid key count" >&2
      return 1
      ;;
  esac
  if [ "$ffo_unique" -ne "$ffo_total" ]; then
    echo "WARNING: $ffo_output snapshot has duplicate or missing keys" >&2
    return 1
  fi

  if [ "$ffo_output" = "business" ]; then
    if ! jq 'map(del(.internal_contact))' "$ffo_dest" > "$ffo_dest.stripped"; then
      return 1
    fi
    mv "$ffo_dest.stripped" "$ffo_dest"
  fi

  return 0
}

fetch_feed() {
  ff_endpoint=$1
  ff_output=$2
  ff_key=$3
  ff_attempt=1

  while [ "$ff_attempt" -le "$FEED_ATTEMPTS" ]; do
    if fetch_feed_once "$ff_endpoint" "$ff_output" "$ff_key" "$TMP_DIR/$ff_output.json"; then
      return 0
    fi

    echo "WARNING: retrying $ff_output snapshot (attempt $ff_attempt/$FEED_ATTEMPTS)" >&2
    ff_attempt=$((ff_attempt + 1))
    if [ "$ff_attempt" -le "$FEED_ATTEMPTS" ]; then
      pause
    fi
  done

  echo "ERROR: could not fetch a complete $ff_output snapshot" >&2
  return 1
}

fetch_redirects_request() {
  frr_dest=$1
  frr_attempt=1

  while [ "$frr_attempt" -le "$REQUEST_ATTEMPTS" ]; do
    if curl -fsS --connect-timeout 5 --max-time 30 \
      "$API_BASE/redirects" -o "$frr_dest"; then
      return 0
    fi

    frr_attempt=$((frr_attempt + 1))
    if [ "$frr_attempt" -le "$REQUEST_ATTEMPTS" ]; then
      echo "WARNING: redirects request failed; retrying" >&2
      pause
    fi
  done

  return 1
}

fetch_redirects_once() {
  fro_dest=$1
  fro_page_file="$TMP_DIR/redirects.page.json"

  if ! fetch_redirects_request "$fro_page_file"; then
    return 1
  fi

  if ! jq -e '
    def valid_item:
      if type == "object" then
        ((.resource_type | type) == "string")
        and ((.old_slug | type) == "string")
        and ((.new_slug | type) == "string")
      else false end;
    if (.success == true) and ((.data | type) == "object") then
      if (.data.items | type) == "array" then
        .data.items | all(valid_item)
      else false end
    else false end
  ' "$fro_page_file" >/dev/null; then
    echo "WARNING: redirects returned an invalid response" >&2
    return 1
  fi

  if ! jq '.data.items' "$fro_page_file" > "$fro_dest"; then
    return 1
  fi

  return 0
}

fetch_redirects() {
  fr_attempt=1

  while [ "$fr_attempt" -le "$FEED_ATTEMPTS" ]; do
    if fetch_redirects_once "$TMP_DIR/redirects.json"; then
      return 0
    fi

    echo "WARNING: retrying redirects snapshot (attempt $fr_attempt/$FEED_ATTEMPTS)" >&2
    fr_attempt=$((fr_attempt + 1))
    if [ "$fr_attempt" -le "$FEED_ATTEMPTS" ]; then
      pause
    fi
  done

  echo "ERROR: could not fetch a redirects snapshot" >&2
  return 1
}

for feed_spec in \
  news:news:slug \
  gallery:gallery:image \
  business:business:name \
  agenda:agenda:slug \
  documents:document:file_url \
  video:video:youtube_id
do
  endpoint=${feed_spec%%:*}
  rest=${feed_spec#*:}
  output=${rest%%:*}
  key=${rest#*:}
  fetch_feed "$endpoint" "$output" "$key"
done

fetch_redirects

for output in news gallery business agenda document video redirects; do
  mv "$TMP_DIR/$output.json" "$OUT_DIR/$output.json"
done
