#!/bin/bash
# refresh for-owner screenshots: after (this tree) then before (gemini build), webkit phone dark standalone
M=/workspace/orkr-review/next-push-1214-mcp-links; cd $M
while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
port=$((28000 + RANDOM % 900))
env PORT=$port BUILDERS_SEED=0 STRIP_SECURE=1 node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
ORKR_BASE=http://127.0.0.1:$port TAG=after timeout 400 node tests/mcp-links.mjs webkit phone dark standalone > tests/fp-logs/refresh-after.log 2>&1
kill $sp 2>/dev/null; wait $sp 2>/dev/null
echo "refresh after: $(grep -aE '^RESULT' tests/fp-logs/refresh-after.log | tail -1)"
port=$((28000 + RANDOM % 900))
env PUB=/workspace/orkr-review/next-push-1214-gemini-simple2/public PORT=$port BUILDERS_SEED=0 STRIP_SECURE=1 node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
curl -s http://127.0.0.1:$port/ | grep -o 'simple-ui.js?v=[^"]*' | head -1
ORKR_BASE=http://127.0.0.1:$port TAG=before timeout 400 node tests/mcp-links.mjs webkit phone dark standalone > tests/fp-logs/refresh-before.log 2>&1
kill $sp 2>/dev/null; wait $sp 2>/dev/null
echo "refresh before: $(grep -aE '^RESULT' tests/fp-logs/refresh-before.log | tail -1)"
echo REFRESH_DONE
