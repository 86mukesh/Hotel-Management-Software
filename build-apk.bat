@echo off
setlocal
set "PROJECT_DIR=%~dp0"
set "ANDROID_TOOLING=%PROJECT_DIR%android-tooling"
set "JAVA_HOME=%ANDROID_TOOLING%\jdk"
set "ANDROID_HOME=%ANDROID_TOOLING%\android-sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "ANDROID_USER_HOME=%ANDROID_TOOLING%\.android-user"
set "ANDROID_EMULATOR_HOME=%ANDROID_TOOLING%\.android-emulator"
set "GRADLE_USER_HOME=%ANDROID_TOOLING%\.gradle-cache"
set "TEMP=%PROJECT_DIR%.build-tmp"
set "TMP=%TEMP%"
set "npm_config_cache=%PROJECT_DIR%.npm-cache"

if not exist "%TEMP%" mkdir "%TEMP%"
call npm.cmd run build:web
if errorlevel 1 exit /b %ERRORLEVEL%
call npx.cmd cap sync android
if errorlevel 1 exit /b %ERRORLEVEL%
call android\gradlew.bat --no-daemon --max-workers=2 -p android assembleDebug
if errorlevel 1 exit /b %ERRORLEVEL%

if not exist "%PROJECT_DIR%dist" mkdir "%PROJECT_DIR%dist"
copy /Y "%PROJECT_DIR%android\app\build\outputs\apk\debug\app-debug.apk" "%PROJECT_DIR%dist\GrandRoyalPalace-debug.apk" >nul
if errorlevel 1 exit /b %ERRORLEVEL%

echo APK created at %PROJECT_DIR%dist\GrandRoyalPalace-debug.apk
