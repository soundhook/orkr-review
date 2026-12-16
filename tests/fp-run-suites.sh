#!/bin/bash
# Existing card suites on fresh servers, 4 in parallel. LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share
L=tests/fp-logs; mkdir -p $L; : > $L/suites.txt
run() { s=$1; eng=$2; dev=$3; sch=$4; port=$5; extra=""; [ $eng = webkit ] && extra="STRIP_SECURE=1"
  out=$L/$s-$eng-$dev-$sch.log
  for n in 1 2 3; do env PORT=$port BUILDERS_SEED=0 $extra node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2; ORKR_BASE=http://127.0.0.1:$port timeout 400 node tests/cards/$s.mjs $eng $dev $sch > $out 2>&1; kill $sp 2>/dev/null; grep -aqE "Page crashed|ECONNREFUSED|CONNECTION_REFUSED|Connection refused|Could not connect|fetch failed|has been closed" $out || break; done
  echo "$s $eng $dev $sch: $(grep -aE '^(RESULT|TOTAL)' $out | tail -1)" >> $L/suites.txt; }
i=0
for s in card-states brief-steps label-cards; do for eng in chromium webkit; do for dev in phone desktop; do for sch in light dark; do
  run $s $eng $dev $sch $((21300+i)) & i=$((i+1))
  if [ $((i % 4)) = 0 ]; then wait; fi
done; done; done; done; wait
echo SUITES_DONE >> $L/suites.txt
