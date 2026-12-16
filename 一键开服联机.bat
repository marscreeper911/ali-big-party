@echo off
title Ali's Party Launcher
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch_online.ps1"
if errorlevel 1 pause
