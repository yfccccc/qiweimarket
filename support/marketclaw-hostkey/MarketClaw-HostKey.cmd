@echo off
rem MarketClaw-HostKey.cmd - offline and read-only. Double-click to run.
rem Asks the ssh-keygen.exe shipped with Windows to look up ONE host in the
rem known_hosts already saved by this Windows account, and writes only the
rem public key type and SHA256 fingerprint to MarketClaw-SSH.txt next to this
rem file. No network, no SSH connection, no private key, no clipboard, no
rem install, no administrator rights. Exit: 0 ok, 2 not found, 3 cannot write,
rem 4 unrecognised ssh-keygen output.
rem MARKETCLAW_HOSTKEY_TEST=1 only skips the Explorer window and the final key
rem press; lookup, validation and file handling are identical.
setlocal DisableDelayedExpansion
set "SYS=%SystemRoot%\System32"
"%SYS%\chcp.com" 65001 >nul 2>&1
title MarketClaw HostKey
set "HOST=123.60.14.103"
set "H1=123\.60\.14\.103"
set "H2=\[123\.60\.14\.103\]:22"
set "HERE=%~dp0"
set "KH=%USERPROFILE%\.ssh\known_hosts"
set "KG=%SYS%\OpenSSH\ssh-keygen.exe"
if not exist "%KG%" set "KG=%SystemRoot%\Sysnative\OpenSSH\ssh-keygen.exe"
set "WN=mc-hostkey-%RANDOM%%RANDOM%"
set "W=%TEMP%\%WN%"
set "SAME="
set "FLAG="
set "SKIP=0"
set "N=0"
set "TOTAL=0"
set "GOOD=0"
set "PICKED="
set "RC=0"
echo.
echo  MarketClaw: 正在查找这台电脑以前保存的服务器指纹（不联网）...
echo  MarketClaw: looking up the saved server fingerprint, offline...
echo.
if not exist "%KG%" goto :nokeygen
if not exist "%KH%" goto :nofile
"%KG%" -l -F "%HOST%" -f "%KH%" > "%W%.out" 2>nul
"%KG%" -l -F "[%HOST%]:22" -f "%KH%" >> "%W%.out" 2>nul
rem Normalise line ends, then keep only lines of the exact shapes ssh-keygen
rem prints for our two queries. Anything else is never parsed or executed.
rem find, findstr and fc cannot open paths outside the ANSI code page, so they
rem only read standard input or plain ASCII names relative to the TEMP folder.
"%SYS%\find.exe" /v "" < "%W%.out" > "%W%.raw"
"%SYS%\findstr.exe" /r /c:"." < "%W%.raw" > "%W%.all"
"%SYS%\findstr.exe" /r /c:"^# Host %H1% found: line [0-9][0-9]* *$" /c:"^# Host %H1% found: line [0-9][0-9]* REVOKED *$" /c:"^# Host %H1% found: line [0-9][0-9]* CA *$" /c:"^# Host %H2% found: line [0-9][0-9]* *$" /c:"^# Host %H2% found: line [0-9][0-9]* REVOKED *$" /c:"^# Host %H2% found: line [0-9][0-9]* CA *$" /c:"^%H1% [-A-Z0-9][-A-Z0-9]* SHA256:[A-Za-z0-9+/][A-Za-z0-9+/]*$" /c:"^%H1% [-A-Z0-9][-A-Z0-9]* SHA256:[A-Za-z0-9+/][A-Za-z0-9+/]* " /c:"^%H2% [-A-Z0-9][-A-Z0-9]* SHA256:[A-Za-z0-9+/][A-Za-z0-9+/]*$" /c:"^%H2% [-A-Z0-9][-A-Z0-9]* SHA256:[A-Za-z0-9+/][A-Za-z0-9+/]* " < "%W%.all" > "%W%.ok"
"%SYS%\find.exe" /c /v "" < "%W%.all" > "%W%.n1"
"%SYS%\find.exe" /c /v "" < "%W%.ok" > "%W%.n2"
set /p TOTAL=<"%W%.n1"
set /p GOOD=<"%W%.n2"
if not "%TOTAL%"=="%GOOD%" goto :weird
type nul > "%W%.lst"
rem Only whitelisted tokens reach CALL: the marker of a "# Host" line, or the
rem key type and fingerprint of a key line. A key comment is never touched.
for /f "usebackq tokens=1-7" %%a in ("%W%.ok") do if "%%a"=="#" (call :mark "%%g") else (call :key "%%b" "%%c")
"%SYS%\find.exe" /c "SHA256:" < "%W%.lst" > "%W%.n3"
set /p N=<"%W%.n3"
if "%N%"=="0" goto :nomatch
> "%W%.txt" echo MarketClaw SSH host key fingerprints - public information, no password or private key
>> "%W%.txt" echo Host: %HOST% port 22
>> "%W%.txt" echo Source: known_hosts already saved by this Windows account. No network was used.
>> "%W%.txt" echo Saved keys found: %N%   Revoked or CA entries not listed: %SKIP%
>> "%W%.txt" echo.
type "%W%.lst" >> "%W%.txt"
set "OUT=%HERE%MarketClaw-SSH.txt"
if not exist "%OUT%" goto :write
copy /b "%OUT%" "%W%.old" >nul 2>&1
pushd "%TEMP%"
"%SYS%\fc.exe" /b "%WN%.txt" "%WN%.old" >nul 2>&1
if not errorlevel 1 set "SAME=1"
popd
if defined SAME goto :same
for %%i in (2 3 4 5 6 7 8 9) do call :pick %%i
if not defined PICKED goto :cantwrite
:write
copy /b "%W%.txt" "%OUT%" >nul 2>&1
if errorlevel 1 goto :cantwrite
:same
echo  [成功 / OK] 找到 %N% 条已保存的指纹。
echo.
echo  结果文件已放在本工具旁边，文件夹会自动打开并选中它。
echo  请把这个文件拖到微信发给家人。里面只有公开指纹，没有密码。
echo  OK: the result file is next to this tool. Send that file to your family.
if not defined MARKETCLAW_HOSTKEY_TEST start "" "%SystemRoot%\explorer.exe" /select,"%OUT%"
goto :end

:mark
set "FLAG=%~1"
goto :eof

:key
set "ALG=%~1"
set "FP=%~2"
if not "%FP:~0,7%"=="SHA256:" goto :eof
if "%FP:~49,1%"=="" goto :eof
if not "%FP:~50%"=="" goto :eof
for /f "delims=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-" %%x in ("%ALG%") do goto :eof
for /f "delims=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/" %%x in ("%FP:~7%") do goto :eof
if defined FLAG set /a SKIP+=1
if defined FLAG goto :eof
"%SYS%\findstr.exe" /x /l /c:"%ALG% %FP%" < "%W%.lst" >nul 2>&1
if not errorlevel 1 goto :eof
>> "%W%.lst" echo %ALG% %FP%
goto :eof

:pick
if defined PICKED goto :eof
if exist "%HERE%MarketClaw-SSH-%~1.txt" goto :eof
set "OUT=%HERE%MarketClaw-SSH-%~1.txt"
set "PICKED=1"
goto :eof

:nokeygen
set "RC=2"
echo  [没有成功 / NOT FOUND] 这台电脑没有 Windows 自带的 ssh-keygen 工具。
goto :advice
:nofile
set "RC=2"
echo  [没有成功 / NOT FOUND] 当前登录的 Windows 账号下没有保存过服务器记录。
goto :advice
:nomatch
set "RC=2"
echo  [没有成功 / NOT FOUND] 当前账号保存的记录里没有这台服务器。
if not "%SKIP%"=="0" echo  有 %SKIP% 条已作废的记录，没有列出。
goto :advice
:weird
set "RC=4"
echo  [没有成功 / UNRECOGNISED] 这台电脑的 ssh-keygen 输出了本工具不认识的内容，为安全起见没有处理。
goto :advice
:cantwrite
set "RC=3"
echo  [没有成功 / CANNOT WRITE] 找到了指纹，但无法在本工具旁边写文件。
echo  请把本工具复制到“桌面”再双击一次。 Copy this tool to the Desktop and run it again.
goto :end
:advice
echo.
echo  请这样做（任选其一）：
echo    1. 换回以前用来连接服务器的那个 Windows 账号，再双击本工具。
echo    2. 或者请家人到云服务器厂商的官方控制台查看这台服务器的主机指纹。
echo  注意：不要用“现在连一下服务器看到的指纹”来代替，那个不能作为凭据。
echo  没有生成任何文件。 No file was created. Use the original Windows account
echo  or the cloud provider's official console. A live network scan is NOT accepted.
:end
if not "%RC%"=="0" echo  [code %RC%: lines %TOTAL%, accepted %GOOD%, keys %N%, skipped %SKIP%]
del "%W%.out" "%W%.raw" "%W%.all" "%W%.ok" "%W%.n1" "%W%.n2" "%W%.n3" "%W%.lst" "%W%.txt" "%W%.old" >nul 2>&1
echo.
if not defined MARKETCLAW_HOSTKEY_TEST echo  按任意键关闭窗口 / Press any key to close.
if not defined MARKETCLAW_HOSTKEY_TEST pause >nul
endlocal & exit /b %RC%
