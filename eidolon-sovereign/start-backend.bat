@echo off
cd /d "c:\Users\Ranji\EIDOLON\eidolon-sovereign\backend\neural-processor\api-gateway\fastapi-server"
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
