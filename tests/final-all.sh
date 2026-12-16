#!/bin/bash
M=/workspace/orkr-review/next-push-1214-mcp-links; cd $M
echo "== mcp after"; rm -f screenshots/for-owner/*.png; TAG=after bash tests/mcp-links-run.sh
echo "== mcp before"; bash tests/before-run.sh
echo "== fixture"; bash /workspace/orkr-review/gate/run-fixture-suite.sh $M
echo "== sweep"; for eng in chromium webkit; do for c in "phone light" "phone dark" "phone light standalone" "phone dark standalone" "desktop light" "desktop dark"; do
  while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  port=$((26000 + RANDOM % 900)); x=""; case " $c " in *" webkit "*) x="STRIP_SECURE=1";; esac
  [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-sweep-$port.log 2>&1 & sp=$!; sleep 3
  L=tests/fp-logs/sweep-$eng-$(echo $c | tr ' ' '-').log
  TAG=after ORKR_BASE=http://127.0.0.1:$port timeout 600 node tests/sweep-1214.mjs $eng $c > $L 2>&1
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  echo "sweep $eng $c: $(grep -aE '^RESULT' $L | tail -1) fails=$(grep -ac '^FAIL' $L)"
done; done
echo "== plan badge"; bash tests/plan-badge-run.sh
echo ALL_DONE
