#!/bin/bash
# Plan badge suite, LOCAL ONLY, one browser at a time, waits while free memory < 3 GB.
cd "$(dirname "$0")/.."; mkdir -p work tests/fp-logs
for eng in chromium webkit; do for d in "phone light" "phone dark" "phone light standalone" "phone dark standalone" "desktop light" "desktop dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  port=$((28000 + RANDOM % 900)); x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
  ORKR_BASE=http://127.0.0.1:$port TAG=${TAG:-after} timeout 700 node tests/plan-badge.mjs $eng $d > tests/fp-logs/pb-$eng-$(echo $d | tr ' ' '-').log 2>&1
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  echo "$eng $d: $(grep -aE '^RESULT' tests/fp-logs/pb-$eng-$(echo $d | tr ' ' '-').log | tail -1) fails=$(grep -ac '^FAIL' tests/fp-logs/pb-$eng-$(echo $d | tr ' ' '-').log)"
done; done
