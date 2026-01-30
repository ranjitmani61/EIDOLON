@echo off
wsl -d Ubuntu-24.04 bash -c "cd /mnt/c/Users/Ranji/EIDOLON/eidolon-sovereign && cd frontend && npm run dev -- --host 0.0.0.0 --port 3000"
