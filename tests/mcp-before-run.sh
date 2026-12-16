#!/bin/bash
cd /workspace/orkr-review/next-push-1214-plan-badge; mkdir -p work
for eng in chromium webkit; do for d in "phone dark standalone" "phone light" "desktop dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  port=$((28000 + RANDOM % 900)); x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-mcpbefore-$port.log 2>&1 & sp=$!; sleep 2
  L=/workspace/orkr-review/next-push-1214-mcp-links/tests/fp-logs/mcp-before-$eng-$(echo $d | tr ' ' '-').log
  ORKR_BASE=http://127.0.0.1:$port TAG=before timeout 400 node tests/mcp-links.mjs $eng $d > $L 2>&1
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  echo "$eng $d: $(grep -aE '^RESULT' $L | tail -1)"
done; done
echo ALLDONE
