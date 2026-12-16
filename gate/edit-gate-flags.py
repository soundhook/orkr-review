
p='/workspace/orkr-review/gate/run-fixture-suite.sh'
s=open(p).read()
o='''  ORKR_BASE=http://127.0.0.1:$port TAG=gate timeout 420 node tests/busy-shape.mjs $a > tests/fp-logs/gate-$eng-$dev-$sch.log 2>&1; rc=$?
'''
n='''  ORKR_BASE=http://127.0.0.1:$port TAG=gate timeout 420 node tests/busy-shape.mjs $a > tests/fp-logs/gate-$eng-$dev-$sch.log 2>&1; rc=$?
  # Dec 15: every documented add_note / report_status flag through the real accept and UI path (tests/flags-gate.mjs, copied from gate/flags.mjs each run)
  cp /workspace/orkr-review/gate/flags.mjs tests/flags-gate.mjs
  ORKR_BASE=http://127.0.0.1:$port timeout 480 node tests/flags-gate.mjs $a > tests/fp-logs/gate-flags-$eng-$dev-$sch.log 2>&1; frc=$?; [ $frc -ne 0 ] && rc=$frc
'''
assert s.count(o)==1; s=s.replace(o,n)
o2='''line="$eng $dev $sch: $(grep -aE '^RESULT' tests/fp-logs/gate-$eng-$dev-$sch.log | tail -1)"'''
assert s.count(o2)==1
s=s.replace(o2,'''line="$eng $dev $sch: $(grep -aE '^RESULT' tests/fp-logs/gate-$eng-$dev-$sch.log | tail -1) | flags $(grep -aE '^RESULT' tests/fp-logs/gate-flags-$eng-$dev-$sch.log | tail -1)"''')
s=s.replace('''# Usage: bash gate/run-fixture-suite.sh <tree dir>''','''# Dec 15: each combo also runs gate/flags.mjs (every add_note and report_status flag through the real UI) on the same server.
# Usage: bash gate/run-fixture-suite.sh <tree dir>''',1)
open(p,'w').write(s); print('ok')
