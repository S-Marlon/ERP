@echo off
rem ERP - desliga o backend (3001) e o front (5173) que estiverem ligados neste computador.
chcp 65001 >nul
powershell -NoProfile -Command ^
  "foreach($p in 3001,5173){ $c = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue;" ^
  " if($c){ $c | Select-Object -Expand OwningProcess -Unique | ForEach-Object { & taskkill /PID $_ /T /F | Out-Null }; Write-Host \"  Porta $p desligada\" } else { Write-Host \"  Porta $p já estava desligada\" } }"
timeout /t 3 >nul
