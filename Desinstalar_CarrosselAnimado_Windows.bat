@echo off
chcp 65001 >nul
setlocal
title Desinstalar - Carrossel Animado
set "EXT_ROOT=%APPDATA%\Adobe\CEP\extensions"
set "TARGET_USER=%EXT_ROOT%\CarrosselAnimado"
echo Isso remove o painel Carrossel Animado do After Effects.
echo Seus projetos .aep nao sao apagados.
choice /C SN /M "Remover o painel"
if errorlevel 2 exit /b 0
for /f %%I in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%I"
if exist "%TARGET_USER%" (
    move "%TARGET_USER%" "%EXT_ROOT%\CarrosselAnimado_removido_%STAMP%" >nul 2>&1
    echo Painel movido para backup: %EXT_ROOT%\CarrosselAnimado_removido_%STAMP%
) else (
    echo Painel nao encontrado em "%TARGET_USER%".
)
echo.
echo O PlayerDebugMode pode ser usado por outros paineis (ex.: PixelFlow).
echo So remova se nenhum outro painel seu precisar dele.
choice /C SN /M "Remover tambem o PlayerDebugMode (CSXS 9 a 14)"
if not errorlevel 2 (
    for %%V in (9 10 11 12 13 14) do (
        reg delete "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /f >nul 2>&1
    )
    echo PlayerDebugMode removido.
)
echo Feche e abra o After Effects para concluir.
pause
exit /b 0
