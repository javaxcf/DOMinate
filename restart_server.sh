#!/bin/bash
# Kill existing server
pkill -f "uvicorn.*8443" 2>/dev/null
sleep 1

# Start fresh
cd /mnt/c/Users/ASPERGAB/Documents/Tools/dominate/dominate
nohup /tmp/dominate-test-venv/bin/python -c "
import uvicorn
uvicorn.run('server.main:app', host='0.0.0.0', port=8443, log_level='info')
" > /tmp/dominate-server.log 2>&1 &
echo "Server PID: $!"
sleep 2
tail -5 /tmp/dominate-server.log
