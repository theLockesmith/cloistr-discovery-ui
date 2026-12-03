#!/bin/sh
# /version.json: the image built with CI's build-args serves the commit it was
# built from, uncached. Usage: scripts/test-version-json.sh <image> <commit>
# Removes only the container it starts, by name (this host runs production
# Ceph in Docker: never touch containers you did not start).
set -eu
img=${1:?image}; want=${2:?commit}
name=vjtest-$$
port=$((20000 + $$ % 20000))
docker run -d --rm --label cloistr.owner=cloistr-discovery --name "$name" -p "127.0.0.1:$port:8080" "$img" >/dev/null
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
i=0; until curl -fsS -o /dev/null "http://127.0.0.1:$port/health" 2>/dev/null; do
  i=$((i+1)); [ $i -gt 50 ] && { echo "container never answered"; exit 2; }; sleep 0.2
done
hdrs=$(curl -sS -D - -o /tmp/vj-body-$$ "http://127.0.0.1:$port/version.json")
body=$(cat /tmp/vj-body-$$); rm -f /tmp/vj-body-$$
echo "$hdrs" | grep -i '^cache-control\|^content-type\|^HTTP'
echo "$body"
fail=0
got=$(printf '%s' "$body" | python3 -c 'import sys,json; print(json.load(sys.stdin)["commit"])' 2>/dev/null || echo NOT-JSON)
[ "$got" = "$want" ] || { echo "FAIL: commit $got, want $want"; fail=1; }
echo "$hdrs" | grep -iq '^cache-control:.*no-store' || { echo "FAIL: no Cache-Control no-store"; fail=1; }
[ $fail -eq 0 ] && echo PASS
exit $fail
