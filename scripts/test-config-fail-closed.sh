#!/bin/sh
# Fail-closed /config.js: the image run with no CLOISTR_* env must serve no
# production host; run with env set, it must serve exactly those values.
# Usage: scripts/test-config-fail-closed.sh <image>
set -eu
img=${1:?image}
engine=$(command -v docker || command -v podman)
port=$((20000 + $$ % 20000))
fail=0
fetch() { # name, extra run args...
  name=$1; shift
  $engine run -d --rm --name "$name" -p "127.0.0.1:$port:8080" "$@" "$img" >/dev/null
  i=0; until body=$(curl -fsS "http://127.0.0.1:$port/config.js" 2>/dev/null); do
    i=$((i+1)); [ $i -gt 50 ] && { echo "no /config.js from $name"; $engine logs "$name"; $engine rm -f "$name" >/dev/null; exit 2; }
    sleep 0.2
  done
  $engine rm -f "$name" >/dev/null
  printf '%s' "$body"
}

bare=$(fetch cfgtest-bare-$$)
echo "no env:   $bare"
if printf '%s' "$bare" | grep -Eq 'cloistr\.xyz|"production"'; then
  echo "FAIL: unconfigured image serves a production value"; fail=1
fi
if printf '%s' "$bare" | grep -q '\${'; then
  echo "FAIL: unconfigured image serves an unsubstituted variable"; fail=1
fi

set_env=$(fetch cfgtest-env-$$ \
  -e CLOISTR_RELAY_URL=wss://relay.test.example -e CLOISTR_SIGNER_URL=https://signer.test.example \
  -e CLOISTR_BLOSSOM_URL=https://files.test.example -e CLOISTR_DISCOVERY_URL=https://discover.test.example \
  -e CLOISTR_APP_URL=https://app.test.example -e CLOISTR_ENVIRONMENT=staging -e CLOISTR_PUBLIC_RELAYS=wss://p.test.example)
echo "with env: $set_env"
want='window.__CLOISTR_CONFIG__={"relayUrl":"wss://relay.test.example","blossomUrl":"https://files.test.example","discoveryUrl":"https://discover.test.example","signerUrl":"https://signer.test.example","appUrl":"https://app.test.example","environment":"staging","publicRelays":"wss://p.test.example"};'
if [ "$set_env" != "$want" ]; then
  echo "FAIL: configured image does not serve the configured values"; fail=1
fi
[ $fail -eq 0 ] && echo PASS
exit $fail
