@echo off
chcp 65001 > nul
title jagijudo Cloudflare Pages 배포 (hyangysary)

echo ========================================================
echo   jagijudo.com Cloudflare Pages 배포 시작
echo ========================================================
echo.

cd /d "%~dp0"

if not exist "index.html" (
    echo [오류] 현재 폴더에 index.html 파일이 없습니다!
    echo         jagijudo 로컬 폴더에서 실행해 주세요.
    pause
    exit /b 1
)

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [오류] Node.js가 설치되어 있지 않습니다.
    echo         https://nodejs.org 에서 설치한 뒤 다시 실행해 주세요.
    pause
    exit /b 1
)

set PROJECT_NAME=hyangysary

rem dist 폴더에 공개할 파일만 새로 모음 (배포 스크립트·문서·SQL·압축파일 제외)
if exist dist rmdir /s /q dist
mkdir dist

robocopy . dist /E /XD dist .git functions node_modules .wrangler /XF deploy.bat *.md *.zip *.sql >nul
if %errorlevel% geq 8 (
    echo [오류] dist 폴더로 파일을 복사하지 못했습니다. robocopy 코드 %errorlevel%
    pause
    exit /b 1
)

echo [안내] 프로젝트 [%PROJECT_NAME%] 로 업로드합니다...
echo [안내] functions 폴더는 현재 폴더에서 자동으로 함께 배포됩니다.
echo.
rem functions 폴더는 현재 폴더(cwd)에 있어야 wrangler pages deploy 가 함께 배포함
call npx --yes wrangler pages deploy dist --project-name=%PROJECT_NAME% --branch=main

echo.
if %errorlevel% equ 0 (
    echo ========================================================
    echo   [성공] 배포 완료
    echo   숫자야구  : https://jagijudo.com/baseball
    echo   홈페이지  : https://jagijudo.com/
    echo ========================================================
) else (
    echo ========================================================
    echo   [실패] 위 메시지를 확인하세요.
    echo   - Cloudflare에 로그인되어 있는지 확인해 주세요.
    echo   - Pages 프로젝트 [%PROJECT_NAME%] 의 D1 바인딩 BASEBALL_DB 를 확인해 주세요.
    echo ========================================================
)
pause
