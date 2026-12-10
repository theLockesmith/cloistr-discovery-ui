#!/bin/sh
# Fail-closed /config.js: the image run with no CLOISTR_* env must serve no
# production host; run with env set, it must serve exactly those values.
#
# Usage: scripts/test-config-fail-closed.sh <image>    start containers of <image>
#        scripts/test-config-fail-closed.sh --inside   already running in the image
# CI uses --inside (job config-fail-closed): its runners have no docker to call.
set -eu
img=${1:?image, or --inside}
if [ "$img" = --inside ]; then
  port=8080
else
  engine=$(command -v docker || command -v podman)
  port=$((20000 + $$ % 20000))
fi
name=cfgtest-$$
pid=
fail=0

start() { # VAR=value...
  if [ "$img" = --inside ]; then
    # The image's own entrypoint, so its ENV and envsubst step are what is tested.
    env "$@" /docker-entrypoint.sh nginx -g 'daemon off;' >/tmp/cfgtest.log 2>&1 &
    pid=$!
  else
    for kv in "$@"; do set -- "$@" -e "$kv"; shift; done
    $engine run -d --rm --name "$name" --label cloistr.owner=cloistr-discovery \
      -p "127.0.0.1:$port:8080" "$@" "$img" >/dev/null
  fi
}
logs() { if [ "$img" = --inside ]; then cat /tmp/cfgtest.log; else $engine logs "$name"; fi; }
stop() {
  if [ "$img" = --inside ]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  else
    $engine rm -f "$name" >/dev/null
  fi
}
fetch() { # VAR=value...; leaves the response in $body
  start "$@"
  i=0
  until body=$(curl -fsS "http://127.0.0.1:$port/config.js" 2>/dev/null); do
    i=$((i+1))
    if [ $i -gt 50 ]; then echo "FAIL: no /config.js"; logs; stop; exit 2; fi
    sleep 0.2
  done
  stop
}

fetch
echo "no env:   $body"
if printf '%s' "$body" | grep -Eq 'cloistr\.xyz|"production"'; then
  echo "FAIL: unconfigured image serves a production value"; fail=1
fi
if printf '%s' "$body" | grep -q '\${'; then
  echo "FAIL: unconfigured image serves an unsubstituted variable"; fail=1
fi

fetch \
  CLOISTR_RELAY_URL=wss://relay.test.example CLOISTR_SIGNER_URL=https://signer.test.example \
  CLOISTR_BLOSSOM_URL=https://files.test.example CLOISTR_DISCOVERY_URL=https://discover.test.example \
  CLOISTR_APP_URL=https://app.test.example CLOISTR_ENVIRONMENT=staging \
  CLOISTR_BASE_DOMAIN=test.example CLOISTR_PUBLIC_RELAYS=wss://p.test.example
echo "with env: $body"
want='window.__CLOISTR_CONFIG__={"relayUrl":"wss://relay.test.example","blossomUrl":"https://files.test.example","discoveryUrl":"https://discover.test.example","signerUrl":"https://signer.test.example","appUrl":"https://app.test.example","environment":"staging","baseDomain":"test.example","publicRelays":"wss://p.test.example"};'
if [ "$body" != "$want" ]; then
  echo "FAIL: configured image does not serve the configured values"; fail=1
fi
[ $fail -eq 0 ] && echo PASS
exit $fail
