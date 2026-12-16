#!/bin/bash
# usage: bshape-one.sh <tag> <pubdir> <eng> <dev> <scheme> [standalone]
cd /workspace/orkr-review/next-push-1213-streak-share; tag=$1; pub=$(realpath $2); shift 2
while [ $(free -m | awk '/Mem:/{print $7}') -lt 3000 ]; do sleep 5; done
port=$((22000 + RANDOM % 900)); x=""; [ $1 = webkit ] && x="STRIP_SECURE=1"
env PORT=$port BUILDERS_SEED=0 PUB=$pub $x node tests/cards/serve-brief.mjs > work/serve-$port.log 2>&1 & sp=$!; sleep 2
TAG=$tag ORKR_BASE=http://127.0.0.1:$port timeout 300 node tests/busy-shape.mjs "$@" > tests/fp-logs/js-$tag-$(echo $* | tr ' ' '-').log 2>&1; rc=$?
kill $sp; wait $sp 2>/dev/null; echo "$tag $*: $(grep -aE '^RESULT' tests/fp-logs/js-$tag-$(echo $* | tr ' ' '-').log | tail -1)"; exit $rc
