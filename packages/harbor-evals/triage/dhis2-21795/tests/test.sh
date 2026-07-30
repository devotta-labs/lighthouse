#!/bin/sh
set -eu

node /tests/grader.mjs \
  /logs/agent/run.json \
  /tests/expected.json \
  /logs/verifier/reward.json \
  /logs/verifier/comparison.json
