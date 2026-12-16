# 《阿狸大聚会》一键本地开服 & 公网联机启动器
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '============================================================' -ForegroundColor Yellow
Write-Host '        《阿狸大聚会》一键本地开服 & 公网联机启动器        ' -ForegroundColor Yellow
Write-Host '============================================================' -ForegroundColor Yellow
Write-Host ''

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host '[错误] 未检测到 Node.js！请先前往 https://nodejs.org 下载安装 LTS 版本。' -ForegroundColor Red
    Read-Host '按回车键退出'
    exit 1
}

if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
    Write-Host '[1/4] 首次运行，正在安装依赖包...' -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[错误] npm install 失败，请检查网络连接。' -ForegroundColor Red
        Read-Host '按回车键退出'
        exit 1
    }
}

if ((-not (Test-Path (Join-Path $Root 'dist\index.html'))) -or (-not (Test-Path (Join-Path $Root 'dist-server\server\index.js')))) {
    Write-Host '[2/4] 正在构建游戏前端与服务端...' -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[错误] 构建失败！' -ForegroundColor Red
        Read-Host '按回车键退出'
        exit 1
    }
}

$serverProc = $null
$alreadyRunning = $false
try {
    $resp = Invoke-WebRequest -Uri 'http://localhost:3001/api/health' -UseBasicParsing -TimeoutSec 2
    if ($resp.StatusCode -eq 200) { $alreadyRunning = $true }
} catch {}

if ($alreadyRunning) {
    Write-Host '[3/4] 检测到《阿狸大聚会》服务器已在端口 3001 运行中！' -ForegroundColor Green
} else {
    Write-Host '[3/4] 正在启动《阿狸大聚会》游戏服务器（端口 3001）...' -ForegroundColor Cyan
    $serverProc = Start-Process -FilePath 'node' -ArgumentList 'dist-server/server/index.js' -WorkingDirectory $Root -PassThru -WindowStyle Minimized

    $ready = $false
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        try {
            $r = Invoke-WebRequest -Uri 'http://localhost:3001/api/health' -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -eq 200) { $ready = $true; break }
        } catch {}
    }
    if (-not $ready) {
        Write-Host '[错误] 游戏服务器启动超时，请检查 3001 端口是否被占用。' -ForegroundColor Red
        Read-Host '按回车键退出'
        exit 1
    }
    Write-Host '      游戏服务器启动成功！' -ForegroundColor Green
}

$cfExe = $null
$cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($cfCmd) {
    $cfExe = $cfCmd.Source
} else {
    $localCf = Join-Path $Root 'tools\cloudflared.exe'
    if (-not (Test-Path $localCf)) {
        Write-Host '[4/4] 首次使用公网联机，正在下载官方 Cloudflare Tunnel 工具（约 35MB）...' -ForegroundColor Cyan
        New-Item -ItemType Directory -Force -Path (Join-Path $Root 'tools') | Out-Null
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $localCf
        } catch {
            Write-Host ''
            Write-Host '[提示] 自动下载 cloudflared 失败，仍可在局域网/本机游玩。' -ForegroundColor Yellow
            Start-Process 'http://localhost:3001'
            Read-Host '按回车键关闭窗口'
            exit 0
        }
    }
    $cfExe = $localCf
}

Write-Host ''
Write-Host '正在连接 Cloudflare 节点生成公网 HTTPS 联机链接（约需 3~8 秒）...' -ForegroundColor Cyan
Write-Host ''

$tunnelUrlRegistered = $false

try {
    $ErrorActionPreference = 'Continue'
    & $cfExe tunnel --url http://localhost:3001 2>&1 | ForEach-Object {
        $line = if ($_ -is [System.Management.Automation.ErrorRecord]) {
            $_.Exception.Message
        } else {
            "$_"
        }
        if (-not $tunnelUrlRegistered -and $line -match 'https://([a-z0-9-]+\.trycloudflare\.com)') {
            $pubUrl = $Matches[0]
            $pubHost = $Matches[1]
            $tunnelUrlRegistered = $true
            Write-Host "正在等待 Cloudflare 公网域名 DNS 生效（$pubHost，约 5~15 秒）..." -ForegroundColor Cyan
            for ($d = 0; $d -lt 15; $d++) {
                Start-Sleep -Seconds 1
                try {
                    $dns = Resolve-DnsName -Name $pubHost -ErrorAction Stop
                    if ($dns) { break }
                } catch {}
            }
            $lanHint = ''
            try {
                $body = @{ url = $pubUrl } | ConvertTo-Json
                Invoke-RestMethod -Uri 'http://localhost:3001/api/public-url' -Method Post -ContentType 'application/json' -Body $body | Out-Null
                $net = Invoke-RestMethod -Uri 'http://localhost:3001/api/network-info' -Method Get
                if ($net.lanUrls -and $net.lanUrls.Count -gt 0) {
                    $lanHint = $net.lanUrls[0]
                }
            } catch {}

            Write-Host ''
            Write-Host '============================================================' -ForegroundColor Green
            Write-Host '  [成功] 公网联机隧道已打通！' -ForegroundColor Green
            Write-Host "  公网联机网址：$pubUrl" -ForegroundColor Yellow
            if ($lanHint) {
                Write-Host "  同 Wi-Fi / 热点手机直连：$lanHint" -ForegroundColor Cyan
            }
            Write-Host '  提示：房间内点击【复制公网邀请链接】会自动使用公网地址！' -ForegroundColor White
            Write-Host '  注意：联机期间请勿关闭本窗口，否则临时域名会立即失效！' -ForegroundColor Gray
            Write-Host '============================================================' -ForegroundColor Green
            Write-Host ''
            Start-Process $pubUrl
        }
        Write-Host $line
    }
} finally {
    if ($serverProc -and -not $serverProc.HasExited) {
        Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue
    }
}
