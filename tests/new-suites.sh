#!/bin/bash
# Bug hunt + real use + Home Screen + notes-below suites, full matrix, fresh local server each. LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share
L=tests/fp-logs; mkdir -p $L; : > $L/new.txt
run() { name=$1; file=$2; eng=$3; dev=$4; sch=$5; port=$6; extra=""; [ $eng = webkit ] && extra="STRIP_SECURE=1"
  out=$L/$name-$eng-$dev-$sch.log
  for n in 1 2 3; do env PORT=$port BUILDERS_SEED=0 $extra node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2; SHOTS=tests/hunt-out/notes/ ORKR_BASE=http://127.0.0.1:$port timeout 600 node $file $eng $dev $sch > $out 2>&1; kill $sp 2>/dev/null; grep -aqE "Page crashed|ECONNREFUSED|CONNECTION_REFUSED|Connection refused|Could not connect|fetch failed|has been closed" $out || break; done
  echo "$name $eng $dev $sch: $(grep -aE '^(RESULT|TOTAL)' $out | tail -1)" >> $L/new.txt; }
i=0
for s in "hunt tests/bug-hunt.mjs" "real-use tests/real-use.mjs" "notes-below tests/cards/notes-below.mjs" "notes-dupes tests/cards/notes-dupes.mjs"; do set -- $s
 for eng in chromium webkit; do for dev in phone desktop; do for sch in light dark; do
  run $1 $2 $eng $dev $sch $((21800+i)) & i=$((i+1)); if [ $((i % 4)) = 0 ]; then wait; fi
 done; done; done; done; wait
for sch in light dark; do env PORT=21799 BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-21799.log 2>&1 & sp=$!; sleep 2; ORKR_BASE=http://127.0.0.1:21799 timeout 300 node tests/standalone.mjs $sch > $L/standalone-$sch.log 2>&1; kill $sp; echo "standalone chromium phone $sch: $(grep -a RESULT $L/standalone-$sch.log)" >> $L/new.txt; done
echo NEW_DONE >> $L/new.txt
