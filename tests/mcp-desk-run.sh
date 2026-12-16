#!/bin/bash
cd "$(dirname "$0")/.."; TREE_RUN=${TREE_RUN:-$PWD}; cd $TREE_RUN
for eng in chromium webkit; do for d in "desktop light" "desktop dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  port=$((28000 + RANDOM % 900)); x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-mcpdesk-$port.log 2>&1 & sp=$!; sleep 2
  L=/workspace/orkr-review/next-push-1214-mcp-links/tests/fp-logs/mcp-${TAG:-after}-$eng-$(echo $d | tr ' ' '-').log
  ORKR_BASE=http://127.0.0.1:$port TAG=${TAG:-after} timeout 400 node tests/mcp-links.mjs $eng $d > $L 2>&1
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  echo "$eng $d: $(grep -aE '^RESULT' $L | tail -1) fails=$(grep -ac '^FAIL' $L)"
done; done
echo ALLDONE
