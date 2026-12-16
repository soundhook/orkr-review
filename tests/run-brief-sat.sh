#!/bin/bash
# brief-steps with the browser clock one day back (the suite's step-dated-tomorrow case is date dependent; on a Sunday tomorrow is next week). LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share
L=tests/fp-logs; : > $L/brief-sat.txt
run() { eng=$1; dev=$2; sch=$3; port=$4; extra=""; [ $eng = webkit ] && extra="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $extra node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
  out=$L/brief-sat-$eng-$dev-$sch.log
  ORKR_BASE=http://127.0.0.1:$port timeout 600 node tests/cards/brief-steps-sat.mjs $eng $dev $sch > $out 2>&1
  kill $sp; echo "brief-sat $eng $dev $sch: $(grep -aE '^RESULT' $out | tail -1)" >> $L/brief-sat.txt; }
i=0
for eng in chromium webkit; do for dev in phone desktop; do for sch in light dark; do
  run $eng $dev $sch $((19600+i)) & i=$((i+1)); if [ $((i % 4)) = 0 ]; then wait; fi
done; done; done; wait
echo BRIEF_SAT_DONE >> $L/brief-sat.txt
