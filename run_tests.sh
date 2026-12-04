#!/bin/bash
cd /mnt/c/Users/ASPERGAB/Documents/Tools/dominate/dominate
/tmp/dominate-test-venv/bin/python -m pytest tests/ -v 2>&1 | tail -25
echo "---"
/tmp/dominate-test-venv/bin/python scripts/ci_gate.py 2>&1 | tail -15
