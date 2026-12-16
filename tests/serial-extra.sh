#!/bin/bash
cd /workspace/orkr-review/next-push-1213-streak-share; L=tests/fp-logs; : > $L/serial-extra.txt
memwait() { while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done; }
one() { name=$1; eng=$2; shift 2; memwait; x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"; env PORT=21971 BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-21971.log 2>&1 & sp=$!; sleep 2
  ORKR_BASE=http://127.0.0.1:21971 SHOTS=tests/hunt-out/notes/ timeout 500 "$@" > $L/x-$name.log 2>&1; kill $sp; wait $sp 2>/dev/null
  echo "$name: $(grep -aE '^(RESULT|TOTAL)' $L/x-$name.log | tail -1)" >> $L/serial-extra.txt; }
one real-use-chromium-phone-dark chromium node tests/real-use.mjs chromium phone dark
one standalone-dark chromium node tests/standalone.mjs dark
one toast-standalone-dark chromium node tests/toast-standalone.mjs dark
one notes-dupes-chromium-phone-light chromium node tests/cards/notes-dupes.mjs chromium phone light
one hunt-webkit-desktop-light webkit node tests/bug-hunt.mjs webkit desktop light
memwait; env PORT=21281 BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-21281.log 2>&1 & s1=$!; sleep 2; node tests/fp-e2e.mjs chromium phone light > $L/x-fp-e2e.log 2>&1; kill $s1; echo "fp-e2e chromium phone light: $(grep -a RESULT $L/x-fp-e2e.log)" >> $L/serial-extra.txt
echo SERIAL_DONE >> $L/serial-extra.txt
