#!/bin/bash
cd "$(dirname "$0")"

echo "  Starting DOMinate C2..."
python3 run.py &
PID_SERVER=$!

echo "  Starting Operator Panel..."
cd panel && npm run dev &
PID_PANEL=$!

trap "kill $PID_SERVER $PID_PANEL 2>/dev/null" EXIT INT TERM

wait
