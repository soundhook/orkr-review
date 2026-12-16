#!/bin/bash
# Bug hunt regression, full matrix, each on a fresh local server. LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share
L=tests/fp-logs; mkdir -p $L; : > $L/hunt.txt
i=0
for eng in chromium webkit; do for dev in phone desktop; do for sch in light dark; do
  port=$((21700+i)); extra=""; [ $eng = webkit ] && extra="STRIP_SECURE=1"
  ( env PORT=$port BUILDERS_SEED=0 $extra node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
    ORKR_BASE=http://127.0.0.1:$port timeout 400 node tests/bug-hunt.mjs $eng $dev $sch > $L/hunt-$eng-$dev-$sch.log 2>&1; kill $sp
    echo "hunt $eng $dev $sch: $(grep -a RESULT $L/hunt-$eng-$dev-$sch.log)" >> $L/hunt.txt ) &
  i=$((i+1)); if [ $((i % 4)) = 0 ]; then wait; fi
done; done; done; wait; echo HUNT_DONE >> $L/hunt.txt
