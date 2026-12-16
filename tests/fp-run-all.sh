#!/bin/bash
# First page tests: fp-e2e full matrix + existing card suites, each suite run on its own fresh local server. LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share
L=tests/fp-logs; mkdir -p $L; : > $L/summary.txt
for eng in chromium webkit; do for dev in phone desktop; do for sch in light dark; do
  for n in 1 2 3; do for pp in 21281 21282; do ss -ltn | grep -q ":$pp " || { x=""; [ $pp = 21282 ] && x="STRIP_SECURE=1"; env BUILDERS_SEED=0 $x PORT=$pp node tests/cards/serve-brief.mjs > work/serve-$pp.log 2>&1 & sleep 2; }; done
    node tests/fp-e2e.mjs $eng $dev $sch > $L/fp-e2e-$eng-$dev-$sch.log 2>&1; grep -aqE "Page crashed|ECONNREFUSED|CONNECTION_REFUSED|Connection refused|Could not connect|fetch failed|has been closed" $L/fp-e2e-$eng-$dev-$sch.log || break; done
  echo "fp-e2e $eng $dev $sch: $(grep -a RESULT $L/fp-e2e-$eng-$dev-$sch.log)" >> $L/summary.txt
done; done; done
echo FP_DONE >> $L/summary.txt
