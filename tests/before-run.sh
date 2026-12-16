#!/bin/bash
# usage: before-run.sh  -> serves the sweep-fixes (live base) public files, runs mcp-links with TAG=before
M=/workspace/orkr-review/next-push-1214-mcp-links; cd $M
for eng in chromium webkit; do for d in "phone dark standalone" "phone light" "desktop dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  port=$((28000 + RANDOM % 900)); x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PUB=/workspace/orkr-review/next-push-1214-gemini-simple2/public PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-before-$port.log 2>&1 & sp=$!; sleep 2
  curl -s http://127.0.0.1:$port/ | grep -o 'simple-ui.js?v=[^"]*' | head -1
  L=tests/fp-logs/mcp-before-$eng-$(echo $d | tr ' ' '-').log
  ORKR_BASE=http://127.0.0.1:$port TAG=before timeout 400 node tests/mcp-links.mjs $eng $d > $L 2>&1
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  echo "before $eng $d: $(grep -aE '^RESULT' $L | tail -1)"
done; done
echo BEFORE_DONE
