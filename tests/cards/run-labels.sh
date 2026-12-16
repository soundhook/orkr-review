#!/bin/bash
# Label card tests plus existing card tests, local preview only. 19081 chromium, 19082 webkit (Secure flag stripped).
cd "$(dirname "$0")/../.."
L=tests/cards/logs; : > $L/summary.txt
restart() { for p in 19081 19082; do kill $(cat work/serve-$p.pid) 2>/dev/null; done; sleep 1
  (PORT=19081 BUILDERS_SEED=0 nohup node tests/cards/serve-brief.mjs > work/serve-19081.log 2>&1 & echo $! > work/serve-19081.pid)
  (PORT=19082 STRIP_SECURE=1 BUILDERS_SEED=0 nohup node tests/cards/serve-brief.mjs > work/serve-19082.log 2>&1 & echo $! > work/serve-19082.pid); sleep 2; }
for s in label-cards card-states brief-steps brief-e2e; do
  for eng in chromium webkit; do port=19081; [ $eng = webkit ] && port=19082
    for dev in phone desktop; do for sch in light dark; do
      restart; out=$L/$s-$eng-$dev-$sch.log
      for n in 1 2 3 4 5; do ORKR_BASE=http://127.0.0.1:$port timeout 400 node tests/cards/$s.mjs $eng $dev $sch > $out 2>&1; grep -aq "Page crashed" $out || break; done
      echo "$s $eng $dev $sch: $(grep -aE '^(RESULT|TOTAL)' $out | tail -1) tries=$n exit_crash=$(grep -ac 'Page crashed' $out)" >> $L/summary.txt
    done; done
  done
done
echo ALL_DONE >> $L/summary.txt
