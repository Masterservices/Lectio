#!/bin/bash
# Runs one group on the emulator and keeps everything it prints. A failed test stays a failure.
set -o pipefail
here=$(cd "$(dirname "$0")" && pwd)
if [ "$1" = reference ]; then
  python3 -u "$here/../pdf-lab/scripts/lab_check.py" isole-isolement-cycle results
else
  python3 -u "$here/safe_check.py" "$1" heavy results
fi 2>&1 | tee results/console.txt
