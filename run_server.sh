#!/bin/bash
cd /mnt/c/Users/ASPERGAB/Documents/Tools/dominate/dominate
/tmp/dominate-test-venv/bin/python -c "
import uvicorn
uvicorn.run('server.main:app', host='0.0.0.0', port=8443, log_level='info')
"