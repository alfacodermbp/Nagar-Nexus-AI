# Local demo only. Run from the repo after building the Next.js app.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$web = Join-Path $root 'apps/web'
if (-not (Test-Path (Join-Path $web '.next/BUILD_ID'))) { throw 'Build apps/web first.' }
foreach ($port in @(3000,8000)) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $client.Connect('127.0.0.1', $port)
        throw "Port $port is already in use."
    } catch [System.Net.Sockets.SocketException] {
        # An unused loopback port is expected.
    } finally { $client.Dispose() }
}
$env:APP_ENV = 'demo'
$env:ALLOWED_ORIGINS = 'http://127.0.0.1:3000,http://localhost:3000'
$env:NAGAR_DB = Join-Path $root '.vercel/camera-sandbox.db'
New-Item -Path (Join-Path $root '.vercel') -ItemType Directory -Force | Out-Null
$api = Start-Process -FilePath (Join-Path $root '.venv/Scripts/python.exe') -ArgumentList 'scripts/camera_server.py' -WorkingDirectory $root -WindowStyle Hidden -PassThru
try {
    $ready=$false
    for ($i=0;$i -lt 60;$i++) {
        if ($api.HasExited) { throw 'Camera API stopped. Check the local model dependencies.' }
        try {
            $status=Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/v1/health' -UseBasicParsing -TimeoutSec 2
            if ($status.StatusCode -eq 200) { $ready=$true; break }
        } catch { Start-Sleep -Seconds 1 }
    }
    if (!$ready) { throw 'Camera API startup timed out.' }
    $ui=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList 'node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000' -WorkingDirectory $web -WindowStyle Hidden -PassThru
    Start-Sleep -Seconds 3
    if ($ui.HasExited) { throw 'Web server stopped.' }
    Write-Output "http://127.0.0.1:3000  Web PID $($ui.Id)  API PID $($api.Id)"
} catch {
    if (!$api.HasExited) { Stop-Process -InputObject $api }
    throw
}
