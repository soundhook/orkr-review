#!/bin/bash
# gg-forms matrix, LOCAL ONLY, one browser at a time. Runs after prove-all finishes.
cd /workspace/orkr-review/next-push-1215-gemini-fix; while pgrep -f 'tests/prove-all.sh' >/dev/null || pgrep -f 'tests/ac-prove.mjs' >/dev/null; do sleep 5; done
L=work/g-gg.log; : > $L
for c in "chromium 1280 light" "chromium 1280 dark" "chromium 1440 light" "chromium 1440 dark" "webkit 1280 light" "webkit 1280 dark" "webkit 1440 light" "webkit 1440 dark" "webkit phone light" "webkit phone dark" "chromium phone light" "chromium phone dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  t=$(echo $c | tr ' ' '-'); ORKR_BASE=http://127.0.0.1:8991 timeout 120 node tests/gg-forms.mjs $c > work/gg-$t.log 2>&1
  echo "$c rc=$? $(grep -a '^RESULT' work/gg-$t.log | tail -1) $(grep -a 'plan shape' work/gg-$t.log) $(grep -a '^FAIL' work/gg-$t.log | head -3 | tr '
' ' ')" >> $L
done
echo ALLDONE >> $L
