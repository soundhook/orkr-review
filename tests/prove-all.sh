#!/bin/bash
# ac-prove matrix, LOCAL ONLY, one browser at a time.
cd /workspace/orkr-review/next-push-1215-gemini-fix; L=work/${2:-prove-all}.log; : > $L
ALL="webkit phone light;webkit phone dark;chromium phone light;chromium phone dark;chromium 1280 light;chromium 1280 dark;chromium 1440 light;chromium 1440 dark;webkit 1280 light;webkit 1280 dark;webkit 1440 light;webkit 1440 dark"
IFS=';' read -ra CS <<< "${1:-$ALL}"
for c in "${CS[@]}"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  t=$(echo $c | tr ' ' '-'); ORKR_BASE=http://127.0.0.1:8991 timeout 300 node tests/ac-prove.mjs $c > work/prove-$t.log 2>&1
  echo "$c rc=$? $(grep -a '^RESULT' work/prove-$t.log | tail -1) $(grep -a '^FAIL' work/prove-$t.log | head -3 | tr '
' ' ')" >> $L
done
echo ALLDONE >> $L
