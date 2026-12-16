#!/bin/bash
# LOCAL ONLY, one browser at a time, waits while free memory < 3 GB. Usage: TAG=after bash tests/mcp-links-run.sh
cd "$(dirname "$0")/.."; mkdir -p work tests/fp-logs
for eng in chromium webkit; do for d in "phone light" "phone dark" "phone light standalone" "phone dark standalone" "desktop light" "desktop dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  port=$((28000 + RANDOM % 900)); x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
  L=tests/fp-logs/mcp-${TAG:-after}-$eng-$(echo $d | tr ' ' '-').log
  ORKR_BASE=http://127.0.0.1:$port TAG=${TAG:-after} timeout 400 node tests/mcp-links.mjs $eng $d > $L 2>&1
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  echo "$eng $d: $(grep -aE '^RESULT' $L | tail -1) fails=$(grep -ac '^FAIL' $L)"
done; done
echo ALLDONE
