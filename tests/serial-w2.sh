#!/bin/bash
cd /workspace/orkr-review/next-push-1213-streak-share; L=tests/fp-logs; : > $L/serial-w2.txt
PAR=4 bash /workspace/orkr-review/gate/run-fixture-suite.sh $PWD > work/gate-run.out 2>&1; echo "gate: $(tail -1 work/gate-run.out)" >> $L/serial-w2.txt
memwait() { while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done; }
one() { name=$1; eng=$2; shift 2; memwait; x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"; port=$((24000 + RANDOM % 900)); env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
  ORKR_BASE=http://127.0.0.1:$port SHOTS=tests/hunt-out/notes/ timeout 600 "$@" > $L/w2-$name.log 2>&1; kill $sp; wait $sp 2>/dev/null; echo "$name: $(grep -aE '^(RESULT|TOTAL)' $L/w2-$name.log | tail -1)" >> $L/serial-w2.txt; }
# wording.mjs takes the base url as argv 2
memwait; port=24950; env PORT=$port BUILDERS_SEED=0 node tests/cards/serve-brief.mjs > work/serve-w.log 2>&1 & sp=$!; sleep 2; (cd tests && node wording.mjs http://127.0.0.1:$port > fp-logs/w2-wording.log 2>&1); kill $sp; echo "wording: $(grep -aE 'TOTAL' $L/w2-wording.log | tail -1)" >> $L/serial-w2.txt
one real-use-webkit-phone-light webkit node tests/real-use.mjs webkit phone light
one real-use-chromium-phone-dark chromium node tests/real-use.mjs chromium phone dark
one notes-below-chromium-phone-light chromium node tests/cards/notes-below.mjs chromium phone light
one notes-below-webkit-standalone-dark webkit node tests/cards/notes-below.mjs webkit standalone dark
one game-chromium-phone-light chromium node tests/game.mjs chromium phone light
one game-webkit-phone-dark webkit node tests/game.mjs webkit phone dark
one label-cards chromium node tests/cards/label-cards.mjs chromium phone light
one mcp-wording chromium node tests/mcp-wording.mjs
one notes-dupes chromium node tests/cards/notes-dupes.mjs chromium phone light
one hunt-chromium chromium node tests/bug-hunt.mjs chromium phone light
echo SERIAL_DONE >> $L/serial-w2.txt
