#!/bin/bash
cd /workspace/orkr-review/next-push-1213-streak-share; L=tests/fp-logs; : > $L/serial-batch2.txt
memwait() { while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done; }
BUILDERS_SEED=0 PORT=21281 node tests/cards/serve-brief.mjs > work/serve-21281.log 2>&1 & s1=$!
BUILDERS_SEED=0 STRIP_SECURE=1 PORT=21282 node tests/cards/serve-brief.mjs > work/serve-21282.log 2>&1 & s2=$!
sleep 3
for c in "chromium phone light" "webkit phone dark" "chromium desktop dark" "webkit desktop light"; do memwait; n=$(echo $c | tr ' ' '-'); port=21281; case $c in webkit*) port=21282;; esac
  node tests/fp-e2e.mjs $c > $L/b2-fp-$n.log 2>&1; echo "fp-e2e $c: $(grep -a RESULT $L/b2-fp-$n.log)" >> $L/serial-batch2.txt
  ORKR_BASE=http://127.0.0.1:$port node tests/marquee.mjs $c > $L/b2-mq-$n.log 2>&1; echo "marquee $c: $(grep -a RESULT $L/b2-mq-$n.log)" >> $L/serial-batch2.txt
  ORKR_BASE=http://127.0.0.1:$port node tests/game.mjs $c > $L/b2-game-$n.log 2>&1; echo "game $c: $(grep -a RESULT $L/b2-game-$n.log)" >> $L/serial-batch2.txt
done
kill $s1 $s2; node tests/unit-game.mjs > $L/b2-unit.log 2>&1; echo "unit-game: $(tail -1 $L/b2-unit.log)" >> $L/serial-batch2.txt
echo SERIAL_DONE >> $L/serial-batch2.txt
