#!/bin/bash
cd /mnt/c/Users/ASPERGAB/Documents/Tools/dominate/dominate
/tmp/dominate-test-venv/bin/pip install playwright -q 2>&1 | tail -3
/tmp/dominate-test-venv/bin/python -m playwright install chromium 2>&1 | tail -5
echo "=== Done ==="
