@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Instalador - Carrossel Animado Alpha 0.5 (After Effects)
color 0B
echo ============================================================================
echo   CARROSSEL ANIMADO Alpha 0.5 - INSTALADOR PARA WINDOWS
echo   Plugin separado, so para Adobe After Effects 2022 ou mais novo
echo   (nome provisorio)
echo ============================================================================
echo.
set "SOURCE_DIR=%~dp0CarrosselAnimado_CEP"
set "EXT_ROOT=%APPDATA%\Adobe\CEP\extensions"
set "TARGET_USER=%EXT_ROOT%\CarrosselAnimado"
if not exist "%SOURCE_DIR%\CSXS\manifest.xml" (
    echo [ERRO] Extraia TODO o arquivo ZIP antes de executar o instalador!
    echo        Nao execute de dentro do ZIP.
    pause
    exit /b 1
)
tasklist /FI "IMAGENAME eq AfterFX.exe" 2>nul | find /I "AfterFX.exe" >nul
if not errorlevel 1 (
    echo [AVISO] O After Effects esta aberto. Feche-o antes de instalar para o
    echo         painel novo carregar sem conflito.
    choice /C SN /M "Continuar mesmo assim"
    if errorlevel 2 exit /b 0
    echo.
)
echo Para o After Effects carregar este painel, e preciso ativar o
echo PlayerDebugMode no registro do SEU usuario (HKCU\Software\Adobe\CSXS.9 a 14).
echo Atencao: isso tambem permite que OUTROS paineis CEP nao assinados carreguem.
echo Instale apenas extensoes de fontes em que voce confia.
echo.
choice /C SN /M "Ativar o PlayerDebugMode e instalar o Carrossel Animado"
if errorlevel 2 (
    echo Instalacao cancelada.
    pause
    exit /b 0
)
echo.
for /f %%I in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%I"
if not defined STAMP set "STAMP=backup"
echo [1/4] Guardando backup da instalacao anterior, se existir...
if exist "%TARGET_USER%" (
    move "%TARGET_USER%" "%EXT_ROOT%\CarrosselAnimado_backup_%STAMP%" >nul 2>&1
    if exist "%TARGET_USER%" (
        echo [ERRO] Nao foi possivel mover a instalacao atual. Feche o After Effects e tente de novo.
        pause
        exit /b 1
    )
    echo       Backup em: %EXT_ROOT%\CarrosselAnimado_backup_%STAMP%
)
echo [2/4] Ativando PlayerDebugMode (CSXS 9 a 14)...
for %%V in (9 10 11 12 13 14) do (
    reg add "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)
echo [3/4] Instalando em "%TARGET_USER%"...
mkdir "%TARGET_USER%" >nul 2>&1
xcopy "%SOURCE_DIR%\*" "%TARGET_USER%\" /E /I /Y /Q >nul
if errorlevel 1 (
    echo [ERRO] Falha ao copiar os arquivos.
    pause
    exit /b 1
)
echo [4/4] Validando arquivos...
set "FAIL="
for %%F in ("CSXS\manifest.xml" "client\index.html" "client\main.js" "client\style.css" "host\hostscript.jsx") do (
    if not exist "%TARGET_USER%\%%~F" (
        echo [ERRO] Arquivo ausente apos a copia: %%~F
        set "FAIL=1"
    )
)
if defined FAIL (
    pause
    exit /b 1
)
echo.
echo ============================================================================
echo   [SUCESSO] Carrossel Animado Alpha 0.5 instalado!
echo   1. Abra o Adobe After Effects.
echo   2. Menu: Janela ^> Extensoes ^> Carrossel Animado
echo      (ou Window ^> Extensions ^> Carrossel Animado)
echo   Para remover: Desinstalar_CarrosselAnimado_Windows.bat
echo ============================================================================
echo.
pause
exit /b 0
