#!/bin/bash
# Dec 13 paste fix: every existing suite that applies, fresh local servers. LOCAL ONLY (127.0.0.1, fake keys).
cd /workspace/orkr-review/next-push-1213-streak-share
echo start $(date +%T) > tests/fp-logs/ALL.txt
bash tests/fp-run-suites.sh; echo suites-done $(date +%T) >> tests/fp-logs/ALL.txt
bash tests/sched-run.sh; echo sched-done $(date +%T) >> tests/fp-logs/ALL.txt
BUILDERS_SEED=0 PORT=21281 node tests/cards/serve-brief.mjs > work/serve-21281.log 2>&1 & s1=$!
BUILDERS_SEED=0 STRIP_SECURE=1 PORT=21282 node tests/cards/serve-brief.mjs > work/serve-21282.log 2>&1 & s2=$!
sleep 3; bash tests/fp-run-all.sh; kill $s1 $s2; echo fp-done $(date +%T) >> tests/fp-logs/ALL.txt
BUILDERS_SEED=0 PORT=21913 node tests/cards/serve-brief.mjs > work/serve-21913.log 2>&1 & s3=$!; sleep 2
(cd tests && node app-walk.mjs > fp-logs/app-walk.log 2>&1; node story.mjs http://127.0.0.1:21913 > fp-logs/story.log 2>&1); kill $s3
echo "app-walk: $(grep -aE 'RESULT|pass=' tests/fp-logs/app-walk.log | tail -1) story: $(grep -aE 'RESULT|pass=' tests/fp-logs/story.log | tail -1)" >> tests/fp-logs/ALL.txt; echo ALL_DONE >> tests/fp-logs/ALL.txt
