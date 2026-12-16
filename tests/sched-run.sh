#!/bin/bash
# Schedule it e2e, full matrix, each on a fresh local server. LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share
L=tests/fp-logs; mkdir -p $L; : > $L/sched.txt
run() { eng=$1; dev=$2; sch=$3; port=$4; extra=""; [ $eng = webkit ] && extra="STRIP_SECURE=1"
  out=$L/sched-$eng-$dev-$sch.log
  for n in 1 2 3; do env PORT=$port BUILDERS_SEED=0 $extra node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2; ORKR_BASE=http://127.0.0.1:$port timeout 500 node tests/sched-e2e.mjs $eng $dev $sch > $out 2>&1; kill $sp 2>/dev/null; grep -aqE "Page crashed|ECONNREFUSED|CONNECTION_REFUSED|Connection refused|Could not connect|fetch failed|has been closed" $out || break; done
  echo "sched $eng $dev $sch: $(grep -a RESULT $out | tail -1)" >> $L/sched.txt; }
i=0
for eng in chromium webkit; do for dev in phone desktop; do for sch in light dark; do
  run $eng $dev $sch $((21500+i)) & i=$((i+1)); if [ $((i % 4)) = 0 ]; then wait; fi
done; done; done; wait
echo SCHED_DONE >> $L/sched.txt
