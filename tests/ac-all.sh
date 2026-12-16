#!/bin/bash
# App Connector matrix, LOCAL ONLY, one browser at a time. COMBOS="eng dev scheme;eng dev scheme" (default: all 12). LOG name in $2 (default ac-all).
cd /workspace/orkr-review/next-push-1215-gemini-fix; L=work/${2:-ac-all}.log; : > $L
ALL="chromium 1440 light;chromium 1440 dark;chromium 1280 light;chromium 1280 dark;webkit 1440 light;webkit 1440 dark;webkit 1280 light;webkit 1280 dark;webkit phone light;webkit phone dark;chromium phone light;chromium phone dark"
IFS=';' read -ra CS <<< "${1:-$ALL}"
for c in "${CS[@]}"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  t=$(echo $c | tr ' ' '-'); ORKR_BASE=http://127.0.0.1:8991 timeout 400 node tests/app-connector.mjs $c > work/ac-$t.log 2>&1
  echo "$c rc=$? $(grep -a '^RESULT' work/ac-$t.log | tail -1) $(grep -a '^FAIL' work/ac-$t.log | head -3 | tr '\n' ' ')" >> $L
done
echo ALLDONE >> $L
