#!/bin/bash
# Real-plan fixture suite for a tree. LOCAL ONLY. One browser at a time, waits for 3 GB free. Writes the deploy pass only if EVERY combo passes.
# Dec 15: each combo also runs gate/flags.mjs (every add_note and report_status flag through the real UI) on the same server.
# Usage: bash gate/run-fixture-suite.sh <tree dir>      Combos: chromium + webkit x phone + Home Screen (standalone, notch) x light + dark
TREE=$(realpath "$1"); [ -f "$TREE/tests/busy-shape.mjs" ] && [ -f "$TREE/tests/cards/serve-brief.mjs" ] || { echo "DEPLOY GATE: this tree has no tests/busy-shape.mjs"; exit 2; }
cd "$TREE"; mkdir -p tests/fp-logs work; LOG=tests/fp-logs/gate-suite.txt; : > $LOG; total=0; passed=0; res=""
TH=$(python3 /workspace/orkr-review/gate/gate.py "$TREE" 2>/dev/null | head -0; python3 - <<PY
import sys; sys.path.insert(0, "/workspace/orkr-review/gate"); import gate; print(gate.tree_hash("$TREE"))
PY
)
# Dec 16 (the owner's rule): connect steps and outside links ship only once proven. Required check 9 of 9.
total=$((total+1)); node /workspace/orkr-review/gate/check-verified-links.mjs "$TREE" > tests/fp-logs/gate-verified-links.txt 2>&1; vrc=$?
echo "verified links: $(grep -aE '^RESULT' tests/fp-logs/gate-verified-links.txt | tail -1)" >> $LOG; echo $vrc > work/gate-rc-verified-links
for eng in chromium webkit; do for dev in phone standalone; do for sch in light dark; do
  total=$((total+1)); while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
  ( 
  port=$((23000 + RANDOM % 900)); x=""; [ $eng = webkit ] && x="STRIP_SECURE=1"
  env PORT=$port BUILDERS_SEED=0 $x node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
  a="$eng phone $sch"; [ $dev = standalone ] && a="$eng phone $sch standalone"
  ORKR_BASE=http://127.0.0.1:$port TAG=gate timeout 420 node tests/busy-shape.mjs $a > tests/fp-logs/gate-$eng-$dev-$sch.log 2>&1; rc=$?
  # Dec 15: every documented add_note / report_status flag through the real accept and UI path (tests/flags-gate.mjs, copied from gate/flags.mjs each run)
  cp /workspace/orkr-review/gate/flags.mjs tests/flags-gate.mjs
  ORKR_BASE=http://127.0.0.1:$port timeout 480 node tests/flags-gate.mjs $a > tests/fp-logs/gate-flags-$eng-$dev-$sch.log 2>&1; frc=$?; [ $frc -ne 0 ] && rc=$frc
  # Dec 15 (the owner): the full main loop on the busy-shape fixture for every release, in trees that carry tests/main-loop-gate.mjs:
  # add a task and pick Grok, working, an unfinished result must NOT show "finished. Your OK.", a finished result shows it,
  # Review it, "Looks good, done" checks it off into Done today, and it still checks off with the Make tasks panel open. Double taps and reloads.
  mrc=0; ml=""
  if [ -f tests/main-loop-gate.mjs ]; then
    ORKR_BASE=http://127.0.0.1:$port timeout 420 node tests/main-loop-gate.mjs $a > tests/fp-logs/gate-mainloop-$eng-$dev-$sch.log 2>&1; mrc=$?
    ml=" | main loop $(grep -aE '^RESULT' tests/fp-logs/gate-mainloop-$eng-$dev-$sch.log | tail -1)"; [ $mrc -ne 0 ] && rc=$mrc
  fi
  # Dec 16: trees with the Claude start work also run tests/claude-start.mjs, tests/claude-general.mjs and tests/connect-forms-1216.mjs on the same server.
  crc=0; cl=""
  for ct in claude-start claude-general connect-forms-1216 pickup-1216; do
    if [ -f tests/$ct.mjs ]; then
      d2="$dev"; sa2=""; [ $dev = standalone ] && { d2=phone; sa2=standalone; }
      ORKR_BASE=http://127.0.0.1:$port timeout 420 node tests/$ct.mjs $eng $d2 $sch $sa2 > tests/fp-logs/gate-$ct-$eng-$dev-$sch.log 2>&1; x=$?; [ $x -ne 0 ] && crc=$x
      cl="$cl | $ct $(grep -aE '^RESULT' tests/fp-logs/gate-$ct-$eng-$dev-$sch.log | tail -1)"
    fi
  done
  [ $crc -ne 0 ] && rc=$crc
  kill $sp 2>/dev/null; wait $sp 2>/dev/null
  line="$eng $dev $sch: $(grep -aE '^RESULT' tests/fp-logs/gate-$eng-$dev-$sch.log | tail -1) | flags $(grep -aE '^RESULT' tests/fp-logs/gate-flags-$eng-$dev-$sch.log | tail -1)$ml$cl"; echo "$line" >> $LOG
  echo $rc > work/gate-rc-$eng-$dev-$sch ) &
  [ $((total % ${PAR:-1})) -eq 0 ] && wait
done; done; done; wait
for f in work/gate-rc-*; do [ "$(cat $f)" = 0 ] && passed=$((passed+1)); done; rm -f work/gate-rc-*
fail=$((total-passed))
if [ $fail -eq 0 ]; then
python3 - <<PY
import sys, json, time; sys.path.insert(0, "/workspace/orkr-review/gate"); import gate
th = gate.tree_hash("$TREE"); assert th == "$TH", "tree changed while the suite ran: no pass written"
json.dump({"tree": "$TREE", "tree_hash": th, "pass_at": time.time(), "combos_total": $total, "combos_passed": $passed, "fail": 0, "log": open("$TREE/$LOG").read().splitlines()}, open(gate.pass_file(th), "w"), indent=1)
print("PASS written", gate.pass_file(th))
PY
else echo "NO PASS: $fail of $total combos failed"; cat $LOG; exit 1; fi
