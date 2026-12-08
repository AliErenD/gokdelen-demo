@echo off
setlocal
rem Gokdelen baslatici. Sunucu aciksa sadece tarayiciyi acar, kapaliysa sunucuyu baslatir.
rem tasklist ve find tam yoluyla cagrilir: PATH'te baska bir "find" (ornegin Git'in GNU find'i) olabilir.
set "SISTEM=%SystemRoot%\System32"
set "EV=%GOKDELEN_EV%"
if not defined EV set "EV=%LOCALAPPDATA%\gokdelen"
set "OTURUM=%EV%\veri\oturum.json"
set "PORT="
set "ANAHTAR="
set "PID="

if exist "%OTURUM%" (
  rem oturum.json'u baslat.ts yazar: her satirda bir alan, ornek:   "port": 4630,
  for /f "usebackq tokens=1,2 delims=:, " %%A in ("%OTURUM%") do (
    if "%%~A"=="port" set "PORT=%%B"
    if "%%~A"=="anahtar" set "ANAHTAR=%%~B"
    if "%%~A"=="pid" set "PID=%%B"
  )
)

rem Surec numarasi tek basina yetmez: sunucu kapanip dosyasini silemediyse Windows ayni
rem numarayi baska bir node programina verebilir. Bu yuzden sunucunun cevap verip vermedigine bakilir.
if defined PORT if defined ANAHTAR (
  "%SISTEM%\curl.exe" -s -o nul -m 3 "http://127.0.0.1:%PORT%/" >nul 2>&1
  if not errorlevel 1 (
    start "" "http://127.0.0.1:%PORT%/#anahtar=%ANAHTAR%"
    exit /b 0
  )
)

rem Sunucu calismiyor. Eski (olu sureci gosteren) oturum.json varsa sil.
if exist "%OTURUM%" del "%OTURUM%" >nul 2>&1
cd /d "%~dp0"
start "Gokdelen" /min node src\baslat.ts
exit /b 0
