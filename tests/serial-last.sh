#!/bin/bash
cd /workspace/orkr-review/next-push-1213-streak-share; L=tests/fp-logs; : > $L/serial-last.txt
memwait() { while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done; }
one() { name=$1; eng=$2; shift 2; memwait; x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"; env PORT=21970 BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-21970.log 2>&1 & sp=$!; sleep 2
  ORKR_BASE=http://127.0.0.1:21970 SHOTS=tests/hunt-out/notes/ timeout 500 "$@" > $L/l-$name.log 2>&1; kill $sp; wait $sp 2>/dev/null
  echo "$name: $(grep -aE '^(RESULT|TOTAL)' $L/l-$name.log | tail -1)" >> $L/serial-last.txt; }
one real-use-webkit-phone-light webkit node tests/real-use.mjs webkit phone light
one sched-chromium-phone-light chromium node tests/sched-e2e.mjs chromium phone light
one mcp-wording chromium node tests/mcp-wording.mjs
one notes-below-chromium-phone-light chromium node tests/cards/notes-below.mjs chromium phone light
one standalone-light chromium node tests/standalone.mjs light
one hunt-chromium-phone-light chromium node tests/bug-hunt.mjs chromium phone light
one toast-standalone-light chromium node tests/toast-standalone.mjs light
one label-cards-chromium-phone-light chromium node tests/cards/label-cards.mjs chromium phone light
echo SERIAL_DONE >> $L/serial-last.txt
