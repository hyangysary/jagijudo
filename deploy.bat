@echo off
chcp 65001 > nul
setlocal
title jagijudo deploy (hyangysary) v20261223b
cd /d "%~dp0"
echo ========================================================
echo   jagijudo.com Cloudflare Pages deploy  v20261223b
echo   folder: %CD%
echo ========================================================
echo.
if not exist "index.html" goto :no_index
if not exist "baseball.html" goto :no_files
if not exist "functions\api\baseball\[[path]].js" goto :no_files
where node >nul 2>nul
if %errorlevel% neq 0 goto :no_node
set PROJECT_NAME=hyangysary
if exist dist rmdir /s /q dist
mkdir dist
robocopy . dist /E /XD dist .git functions node_modules .wrangler /XF deploy.bat *.md *.zip *.sql >nul
if %errorlevel% geq 8 goto :robo_fail
echo [안내] 프로젝트 [%PROJECT_NAME%] 로 업로드합니다...
echo [안내] functions 폴더는 현재 폴더에서 자동으로 함께 배포됩니다.
echo.
call npx --yes wrangler pages deploy dist --project-name=%PROJECT_NAME% --branch=main
if %errorlevel% neq 0 goto :failed
echo.
echo ========================================================
echo   [성공] 배포 완료
echo   숫자야구  : https://jagijudo.com/baseball
echo   홈페이지  : https://jagijudo.com/
echo ========================================================
goto :end
:no_index
echo [오류] index.html 이 없습니다. jagijudo 로컬 폴더에서 실행해 주세요.
goto :end
:no_files
echo [오류] baseball.html 또는 functions\api\baseball\[[path]].js 가 없습니다.
echo        ZIP의 내용을 로컬 jagijudo 폴더에 그대로 풀어 주세요.
goto :end
:no_node
echo [오류] Node.js가 설치되어 있지 않습니다. https://nodejs.org 에서 설치해 주세요.
goto :end
:robo_fail
echo [오류] dist 폴더로 파일을 복사하지 못했습니다. robocopy 코드 %errorlevel%
goto :end
:failed
echo.
echo ========================================================
echo   [실패] 위 메시지를 확인하세요.
echo   - Cloudflare에 로그인되어 있는지 확인해 주세요. (npx wrangler login)
echo   - Pages 프로젝트 [%PROJECT_NAME%] 의 D1 바인딩 BASEBALL_DB 를 확인해 주세요.
echo ========================================================
:end
echo.
echo Press any key to close...
pause >nul
