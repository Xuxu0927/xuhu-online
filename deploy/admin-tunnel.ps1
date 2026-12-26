param([switch]$VerifyOnly)
$ErrorActionPreference = 'Stop'
$keyFile = Join-Path $env:USERPROFILE '.ssh\xhblogs_aliyun_8_133_165_170'
$trustFile = Join-Path $env:USERPROFILE '.ssh\known_hosts_xhblogs_aliyun'
$url = 'http://localhost:18081/admin/login'
$healthUrl = 'http://127.0.0.1:18081/admin/login'
$listener = Get-NetTCPConnection -LocalPort 18081 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener[0].OwningProcess)"
    if ($owner.Name -eq 'ssh.exe' -and $owner.CommandLine -match '127\.0\.0\.1:18081:127\.0\.0\.1:18081' -and $owner.CommandLine -match 'admin@8\.133\.165\.170') {
        if (!$VerifyOnly) { Start-Process $url }
        Write-Host 'Cloud admin tunnel is already running. Keep its window open.'
        exit 0
    }
    throw 'Port 18081 is occupied by another application. Close that application and try again.'
}
if (!(Test-Path -LiteralPath $keyFile) -or !(Test-Path -LiteralPath $trustFile)) {
    throw 'The configured SSH key or server trust file is missing.'
}
$arguments = @('-i', ('"{0}"' -f $keyFile), '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes', '-o', ('"UserKnownHostsFile={0}"' -f $trustFile), '-o', 'ExitOnForwardFailure=yes', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=30', '-o', 'ServerAliveCountMax=3', '-N', '-L', '127.0.0.1:18081:127.0.0.1:18081', 'admin@8.133.165.170')
$tunnel = Start-Process ssh.exe -ArgumentList $arguments -PassThru -WindowStyle Hidden
Add-Type -AssemblyName System.Net.Http
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.UseProxy = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(2)
try {
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if ($tunnel.HasExited) { throw 'SSH connection failed. Check the server connection and SSH key.' }
        try {
            $response = $client.GetAsync($healthUrl).GetAwaiter().GetResult()
            $status = [int]$response.StatusCode
            $response.Dispose()
            if ($status -eq 200) { $ready = $true; break }
        } catch { }
        Start-Sleep -Milliseconds 500
    }
    if (!$ready) { throw 'The cloud admin did not respond. Try again after checking the server.' }
    if ($VerifyOnly) { Write-Host 'Cloud admin tunnel and login page verified.'; return }
    Start-Process $url
    Write-Host 'Cloud admin opened. Sign in with your existing administrator account.'
    Write-Host 'Keep this window open while editing. Press Ctrl+C to disconnect.'
    while (!$tunnel.HasExited) { Start-Sleep -Seconds 1 }
    throw 'The cloud admin connection ended. Run Open-Cloud-Admin.bat to reconnect.'
} finally {
    $client.Dispose()
    if (!$tunnel.HasExited) { Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue }
}
