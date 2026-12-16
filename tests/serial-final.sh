#!/bin/bash
# One browser at a time, waits for 3 GB free, kills its own server after each run. LOCAL ONLY.
cd /workspace/orkr-review/next-push-1213-streak-share; L=tests/fp-logs; : > $L/serial.txt
memwait() { while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done; }
one() { name=$1; eng=$2; shift 2; memwait; x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"; env PORT=21910 BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-21910.log 2>&1 & sp=$!; sleep 2
  ORKR_BASE=http://127.0.0.1:21910 SHOTS=tests/hunt-out/notes/ timeout 500 "$@" > $L/s-$name.log 2>&1; kill $sp; wait $sp 2>/dev/null
  echo "$name: $(grep -aE '^(RESULT|TOTAL)' $L/s-$name.log | tail -1)" >> $L/serial.txt; }
one real-use-webkit-phone-light webkit node tests/real-use.mjs webkit phone light
one notes-below-chromium-phone-light chromium node tests/cards/notes-below.mjs chromium phone light
one real-use-chromium-phone-dark chromium node tests/real-use.mjs chromium phone dark
one real-use-chromium-desktop-light chromium node tests/real-use.mjs chromium desktop light
one notes-below-webkit-standalone-light webkit node tests/cards/notes-below.mjs webkit standalone light
one notes-dupes-chromium-phone-light chromium node tests/cards/notes-dupes.mjs chromium phone light
one standalone-light chromium node tests/standalone.mjs light
one standalone-dark chromium node tests/standalone.mjs dark
one label-cards-chromium-phone-light chromium node tests/cards/label-cards.mjs chromium phone light
one sched-chromium-phone-light chromium node tests/sched-e2e.mjs chromium phone light
one hunt-webkit-desktop-light webkit node tests/bug-hunt.mjs webkit desktop light
one sched-webkit-phone-dark webkit node tests/sched-e2e.mjs webkit phone dark
memwait; env PORT=21281 BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-21281.log 2>&1 & s1=$!; sleep 2; node tests/fp-e2e.mjs chromium phone light > $L/s-fp-e2e.log 2>&1; kill $s1; echo "fp-e2e chromium phone light: $(grep -a RESULT $L/s-fp-e2e.log)" >> $L/serial.txt
memwait; env PORT=21913 BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-21913.log 2>&1 & s3=$!; sleep 2; (cd tests && node app-walk.mjs > fp-logs/s-app-walk.log 2>&1; node story.mjs http://127.0.0.1:21913 > fp-logs/s-story.log 2>&1); kill $s3
echo "app-walk: $(grep -aE 'RESULT|pass=' tests/fp-logs/s-app-walk.log | tail -1) story: $(grep -aE 'RESULT|pass=' tests/fp-logs/s-story.log | tail -1)" >> $L/serial.txt
echo SERIAL_DONE >> $L/serial.txt
