#!/bin/bash
cd /workspace/orkr-review/next-push-1213-streak-share; L=tests/fp-logs; : > $L/serial-batch.txt
memwait() { while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done; }
one() { name=$1; eng=$2; shift 2; memwait; x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"; port=$((24000 + RANDOM % 900)); env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
  ORKR_BASE=http://127.0.0.1:$port SHOTS=tests/hunt-out/notes/ timeout 600 "$@" > $L/b-$name.log 2>&1; kill $sp; wait $sp 2>/dev/null
  echo "$name: $(grep -aE '^(RESULT|TOTAL)' $L/b-$name.log | tail -1)" >> $L/serial-batch.txt; }
one real-use-webkit-phone-light webkit node tests/real-use.mjs webkit phone light
one real-use-chromium-phone-dark chromium node tests/real-use.mjs chromium phone dark
one sched-chromium-phone-light chromium node tests/sched-e2e.mjs chromium phone light
one sched-webkit-phone-dark webkit node tests/sched-e2e.mjs webkit phone dark
one notes-below-chromium-phone-light chromium node tests/cards/notes-below.mjs chromium phone light
one notes-below-webkit-standalone-dark webkit node tests/cards/notes-below.mjs webkit standalone dark
one notes-dupes-chromium-phone-light chromium node tests/cards/notes-dupes.mjs chromium phone light
one standalone-light chromium node tests/standalone.mjs light
one standalone-dark chromium node tests/standalone.mjs dark
one toast-standalone-light chromium node tests/toast-standalone.mjs light
one mcp-wording chromium node tests/mcp-wording.mjs
one hunt-chromium-phone-light chromium node tests/bug-hunt.mjs chromium phone light
one hunt-webkit-desktop-dark webkit node tests/bug-hunt.mjs webkit desktop dark
one label-cards-chromium-phone-light chromium node tests/cards/label-cards.mjs chromium phone light
memwait; env PORT=21281 BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-21281.log 2>&1 & s1=$!; sleep 2; node tests/fp-e2e.mjs chromium phone light > $L/b-fp-e2e.log 2>&1; kill $s1; echo "fp-e2e: $(grep -a RESULT $L/b-fp-e2e.log)" >> $L/serial-batch.txt
memwait; env PORT=21913 BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-21913.log 2>&1 & s3=$!; sleep 2; (cd tests && node app-walk.mjs > fp-logs/b-app-walk.log 2>&1; node story.mjs http://127.0.0.1:21913 > fp-logs/b-story.log 2>&1); kill $s3
echo "app-walk: $(grep -aE 'TOTAL' tests/fp-logs/b-app-walk.log | tail -1) story: $(grep -aE 'TOTAL' tests/fp-logs/b-story.log | tail -1)" >> $L/serial-batch.txt
echo SERIAL_DONE >> $L/serial-batch.txt
