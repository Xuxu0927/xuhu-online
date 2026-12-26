param(
    [ValidateSet('Start', 'Stop')][string]$Action = 'Start',
    [switch]$CheckOnly,
    [switch]$NoBrowser,
    # Validation only: never bypasses API authentication or creates an account.
    [switch]$SkipAdminSetup
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$webRoot = Join-Path $repoRoot 'XHBlogs'
$localStateRoot = Join-Path $repoRoot '.backups\local-preview'
$stateFile = Join-Path $localStateRoot 'processes.json'
$pythonExe = Join-Path $repoRoot '.venv\Scripts\python.exe'
if (Test-Path -LiteralPath (Join-Path $repoRoot '.venv-local\Scripts\python.exe')) { $pythonExe = Join-Path $repoRoot '.venv-local\Scripts\python.exe' }
$apiPort = 18084
$webPort = 18082
$siteUrl = "http://localhost:$webPort"

function Test-ProjectProcess($command, [string]$kind) {
    if (-not $command) { return $false }
    if ($kind -eq 'api') {
        $allowedPythonExes = @((Join-Path $repoRoot '.venv\Scripts\python.exe'), (Join-Path $repoRoot '.venv-local\Scripts\python.exe'))
        return $command.ExecutablePath -in $allowedPythonExes -and $command.CommandLine -match "\s-m\s+uvicorn\s+cms_core\.main:app\s+--host\s+127\.0\.0\.1\s+--port\s+$apiPort(?:\s|$)"
    }
    if ($kind -eq 'web') {
        $escapedRoot = [WildcardPattern]::Escape($webRoot)
        return $command.CommandLine -like "*$escapedRoot*next*dev*--port $webPort*"
    }
    return $false
}

function Get-ProjectListenerProcess([int]$port, [string]$kind) {
    $listeners = @(Get-Listener $port)
    if (-not $listeners.Count) { return $null }
    $candidate = $null
    foreach ($listener in $listeners) {
        $currentId = [int]$listener.OwningProcess
        $seen = @{}
        $match = $null
        while ($currentId -gt 0 -and -not $seen.ContainsKey($currentId)) {
            $seen[$currentId] = $true
            $entry = Get-CimInstance Win32_Process -Filter "ProcessId=$currentId"
            if (-not $entry) { break }
            if (Test-ProjectProcess $entry $kind) {
                $match = Get-Process -Id $currentId -ErrorAction SilentlyContinue
                break
            }
            $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($entry.ParentProcessId)"
            if (-not $parent -or $parent.CreationDate -gt $entry.CreationDate) { break }
            $currentId = [int]$parent.ProcessId
        }
        if (-not $match -or ($candidate -and $candidate.Id -ne $match.Id)) { return $null }
        $candidate = $match
    }
    return $candidate
}

function Process-Record($process, [string]$kind) {
    if (-not $process) { return $null }
    return @{ id=$process.Id; started=$process.StartTime.ToUniversalTime().Ticks.ToString(); kind=$kind }
}

function Write-State($api, $web) {
    New-Item -ItemType Directory -Path $localStateRoot -Force | Out-Null
    $temporary = Join-Path $localStateRoot 'processes.json.tmp'
    @{root=$repoRoot;api=$api;web=$web} | ConvertTo-Json | Set-Content -LiteralPath $temporary -Encoding UTF8
    Move-Item -LiteralPath $temporary -Destination $stateFile -Force
}

function Get-OwnedProcess($record) {
    if (-not $record) { return $null }
    $recordId = 0
    if (-not [int]::TryParse([string]$record.id, [ref]$recordId) -or $recordId -le 0) { return $null }
    $process = Get-Process -Id $recordId -ErrorAction SilentlyContinue
    if (-not $process) { return $null }
    try { if (-not $process.StartTime -or $process.StartTime.ToUniversalTime().Ticks.ToString() -ne [string]$record.started) { return $null } }
    catch { return $null }
    $command = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)"
    if (-not (Test-ProjectProcess $command $record.kind)) { return $null }
    return $process
}
function Stop-ProcessTree([int]$taskProcessId) {
    foreach ($child in @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$taskProcessId")) {
        Stop-ProcessTree ([int]$child.ProcessId)
    }
    Stop-Process -Id $taskProcessId -ErrorAction SilentlyContinue
}
function Read-State {
    if (-not (Test-Path -LiteralPath $stateFile)) { return $null }
    try {
        $saved = Get-Content -Raw -LiteralPath $stateFile | ConvertFrom-Json
        if ($saved.root -eq $repoRoot) { return $saved }
    } catch { }
    return $null
}
function Test-Health([string]$url) {
    try { return (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 }
    catch { return $false }
}
function Get-Listener([int]$port) {
    return @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
}
function Test-ListenerOwner([int]$listenerId, [int]$ownerId) {
    $currentId = $listenerId
    $seen = @{}
    while ($currentId -gt 0 -and -not $seen.ContainsKey($currentId)) {
        if ($currentId -eq $ownerId) { return $true }
        $seen[$currentId] = $true
        $entry = Get-CimInstance Win32_Process -Filter "ProcessId=$currentId"
        if (-not $entry) { return $false }
        $currentId = [int]$entry.ParentProcessId
    }
    return $false
}
function Test-OwnedListener([int]$port, [int]$ownerId) {
    $listeners = @(Get-Listener $port)
    if (-not $listeners.Count) { return $false }
    foreach ($listener in $listeners) {
        if (-not (Test-ListenerOwner ([int]$listener.OwningProcess) $ownerId)) { return $false }
    }
    return $true
}

$mutexHasher = [Security.Cryptography.SHA256]::Create()
try { $mutexKey = [BitConverter]::ToString($mutexHasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($repoRoot.ToLowerInvariant()))).Replace('-','').Substring(0,24) }
finally { $mutexHasher.Dispose() }
$launchMutex = [Threading.Mutex]::new($false, "Local\XuhuLocalPreview-$mutexKey")
$mutexAcquired = $false
try {
    try { $mutexAcquired = $launchMutex.WaitOne($(if ($Action -eq 'Stop') { 60000 } else { 0 })) }
    catch [Threading.AbandonedMutexException] { $mutexAcquired = $true }
    if (-not $mutexAcquired) { Write-Host 'Local preview startup is already in progress. Wait for it to finish before trying again.'; exit 0 }
    $saved = Read-State
    if ($Action -eq 'Stop') {
        foreach ($kind in @('api','web')) {
            $owned = if ($saved) { Get-OwnedProcess $saved.$kind } else { $null }
            if (-not $owned) { $owned = Get-ProjectListenerProcess $(if ($kind -eq 'api') { $apiPort } else { $webPort }) $kind }
            if ($owned) { Stop-ProcessTree $owned.Id }
        }
        Write-State $null $null
        Write-Host 'Local preview stopped. Other services were not touched.'
        exit 0
    }
    if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Missing .venv. Create the project Python environment first.' }
    $nodeExe = (Get-Command node.exe -ErrorAction Stop).Source
    $nextEntry = Join-Path $webRoot 'node_modules\next\dist\bin\next'
    if (-not (Test-Path -LiteralPath $nextEntry)) { throw 'Missing website dependencies. Run npm ci in XHBlogs first.' }
    $env:PYTHONPATH = Join-Path $repoRoot 'my-blog-manager'
    $env:CONTENT_ROOT = Join-Path $repoRoot 'runtime\content'
    $env:SECRETS_ROOT = Join-Path $repoRoot 'runtime\secrets'
    $env:CMS_INTERNAL_URL = "http://127.0.0.1:$apiPort"
    $env:ADMIN_ORIGIN = $siteUrl
    & $pythonExe -c 'import uvicorn, fastapi, cms_core.main' *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Missing API dependencies. Install my-blog-manager/requirements.txt in .venv.' }
    $ownedApi = if ($saved) { Get-OwnedProcess $saved.api } else { $null }
    $ownedWeb = if ($saved) { Get-OwnedProcess $saved.web } else { $null }
    if (-not $ownedApi) { $ownedApi = Get-ProjectListenerProcess $apiPort 'api' }
    if (-not $ownedWeb) { $ownedWeb = Get-ProjectListenerProcess $webPort 'web' }
    foreach ($port in @($apiPort, $webPort)) {
        $listeners = @(Get-Listener $port)
        $expected = if ($port -eq $apiPort) { $ownedApi } else { $ownedWeb }
        if ($listeners.Count -gt 0 -and (-not $expected -or -not (Test-OwnedListener $port $expected.Id))) {
            throw "Port $port is occupied by another process. Close it or use Stop-Local.bat for this launcher."
        }
    }
    $apiRecord = Process-Record $ownedApi 'api'
    $webRecord = Process-Record $ownedWeb 'web'
    if ($ownedApi -or $ownedWeb) { Write-State $apiRecord $webRecord }
    if ($CheckOnly) { Write-Host "Ready: local data, API $apiPort, website $webPort. No cloud connection is needed."; exit 0 }
    Set-Location -LiteralPath $repoRoot
    if (-not $SkipAdminSetup -and -not (Test-Path -LiteralPath (Join-Path $env:SECRETS_ROOT 'admin.json'))) {
        Write-Host 'First use: create your local administrator (admin). Choose a password of at least 12 characters.'
        & $pythonExe -m cms_core.cli init-admin --username admin
        if ($LASTEXITCODE -ne 0) { throw 'Local administrator setup was not completed.' }
    }
    if ($ownedApi -and $ownedWeb -and (Test-Health "http://127.0.0.1:$apiPort/health") -and (Test-Health "$siteUrl/api/health")) {
        Write-Host 'Local preview is already running.'
        Write-Host "Website: $siteUrl"
        Write-Host "Admin:   $siteUrl/admin"
        if (-not $NoBrowser) { Start-Process "$siteUrl/admin" }
        exit 0
    }
    New-Item -ItemType Directory -Path $localStateRoot -Force | Out-Null
    $logStamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    if (-not $ownedApi) {
        $apiProcess = Start-Process -FilePath $pythonExe -ArgumentList @('-m','uvicorn','cms_core.main:app','--host','127.0.0.1','--port',"$apiPort") -WorkingDirectory $repoRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $localStateRoot "$logStamp-api.log") -RedirectStandardError (Join-Path $localStateRoot "$logStamp-api-error.log")
        $apiRecord = @{id=$apiProcess.Id;started=$apiProcess.StartTime.ToUniversalTime().Ticks.ToString();kind='api'}
    }
    Write-State $apiRecord $webRecord
    if (-not $ownedWeb) {
        $webProcess = Start-Process -FilePath $nodeExe -ArgumentList @(('"{0}"' -f $nextEntry),'dev','--webpack','--hostname','127.0.0.1','--port',"$webPort") -WorkingDirectory $webRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $localStateRoot "$logStamp-web.log") -RedirectStandardError (Join-Path $localStateRoot "$logStamp-web-error.log")
        $webRecord = @{id=$webProcess.Id;started=$webProcess.StartTime.ToUniversalTime().Ticks.ToString();kind='web'}
    }
    Write-State $apiRecord $webRecord
    Write-Host 'Starting local website and API...'
    $ready = $false
    for ($attempt=0; $attempt -lt 45; $attempt++) {
        if (-not (Get-OwnedProcess $apiRecord) -or -not (Get-OwnedProcess $webRecord)) { throw "A service exited. Check logs in $localStateRoot" }
        if ((Test-OwnedListener $apiPort ([int]$apiRecord.id)) -and (Test-OwnedListener $webPort ([int]$webRecord.id)) -and (Test-Health "http://127.0.0.1:$apiPort/health") -and (Test-Health "$siteUrl/api/health")) { $ready=$true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw "Startup timed out. Check logs in $localStateRoot" }
    Write-Host "Website: $siteUrl"
    Write-Host "Admin:   $siteUrl/admin"
    Write-Host 'Double-click Stop-Local.bat to stop this local preview.'
    if (-not $NoBrowser) { Start-Process "$siteUrl/admin" }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($mutexAcquired) { $launchMutex.ReleaseMutex() }
    $launchMutex.Dispose()
}
