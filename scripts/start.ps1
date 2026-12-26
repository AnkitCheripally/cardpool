# CardPool one-command local startup (Windows PowerShell).
# Starts backend (dev/sandbox, seeded) + web app, waits for health, prints
# URLs + sandbox logins. Ctrl+C stops both.
# Overrides: $env:BACKEND_PORT=18080; $env:APP_PORT=15173; .\scripts\start.ps1
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$BackendPort = if ($env:BACKEND_PORT) { $env:BACKEND_PORT } else { "8080" }
$AppPort = if ($env:APP_PORT) { $env:APP_PORT } else { "5173" }
$BackendProc = $null
$AppProc = $null

function Fail($Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# --- Java 21 (detect Eclipse Adoptium install if JAVA_HOME/java missing) ---
function Get-JavaMajor {
    try {
        $line = (& java -version 2>&1 | Select-Object -First 1).ToString()
        if ($line -match 'version "(\d+)') { return [int]$Matches[1] }
    } catch { }
    return 0
}
if ((Get-JavaMajor) -lt 21) {
    $adoptium = "C:\Program Files\Eclipse Adoptium"
    if (Test-Path $adoptium) {
        $jdk = Get-ChildItem $adoptium -Directory |
            Where-Object { $_.Name -match 'jdk-21' } | Select-Object -First 1
        if ($jdk) {
            $env:JAVA_HOME = $jdk.FullName
            $env:Path = "$env:JAVA_HOME\bin;$env:Path"
        }
    }
}
if ((Get-JavaMajor) -lt 21) {
    Fail @"
Java 21 not found (or the java on PATH is a stub).
Install Temurin JDK 21, then re-run:
  winget install --id EclipseAdoptium.Temurin.21.JDK -e
"@
}

# --- Node 20+ ---------------------------------------------------------------
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Fail @"
Node 20+ not found.
Install Node LTS, then re-run:
  winget install --id OpenJS.NodeJS.LTS -e
"@
}
$nodeMajor = [int]((node -v) -replace '^v(\d+).*', '$1')
if ($nodeMajor -lt 20) { Fail "Node 20+ required (found $(node -v)). Install: winget install --id OpenJS.NodeJS.LTS -e" }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Fail "npm not found (it ships with Node)." }

foreach ($port in @($BackendPort, $AppPort)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        Fail "Port $port is already in use. Stop that process or override: `$env:BACKEND_PORT=18080; `$env:APP_PORT=15173; .\scripts\start.ps1"
    }
}

try {
    # --- Frontend dependencies (first run only) ---
    if (-not (Test-Path (Join-Path $Root "app\node_modules"))) {
        Write-Host "Installing web app dependencies (first run)..."
        Push-Location (Join-Path $Root "app")
        npm install
        if ($LASTEXITCODE -ne 0) { Pop-Location; Fail "npm install failed." }
        # Some npm setups block esbuild's postinstall; approve + rebuild.
        npm install-scripts approve esbuild 2>$null | Out-Null
        npm rebuild esbuild 2>$null | Out-Null
        Pop-Location
    }

    # --- Backend ---
    Write-Host "Starting backend on http://localhost:$BackendPort (dev/sandbox profile)..."
    $env:CORS_ALLOWED_ORIGINS = "http://localhost:$AppPort,http://localhost:5173,http://localhost:4173"
    $BackendProc = Start-Process -FilePath "cmd.exe" -PassThru -NoNewWindow `
        -WorkingDirectory (Join-Path $Root "backend") `
        -ArgumentList "/c", "mvnw.cmd -q spring-boot:run -Dspring-boot.run.profiles=dev -Dspring-boot.run.arguments=--server.port=$BackendPort"

    Write-Host "Waiting for backend health..."
    $healthy = $false
    foreach ($i in 1..90) {
        try {
            $health = Invoke-RestMethod "http://localhost:$BackendPort/actuator/health" -TimeoutSec 2
            if ($health.status -eq "UP") { $healthy = $true; break }
        } catch { }
        if ($BackendProc.HasExited) { Fail "Backend exited during startup - see output above." }
        Start-Sleep -Seconds 2
    }
    if (-not $healthy) { Fail "Backend did not become healthy in time - see output above." }
    Write-Host "Backend UP."

    # --- Web app ---
    Write-Host "Starting web app on http://localhost:$AppPort ..."
    $env:VITE_API_BASE_URL = "http://localhost:$BackendPort"
    $AppProc = Start-Process -FilePath "cmd.exe" -PassThru -NoNewWindow `
        -WorkingDirectory (Join-Path $Root "app") `
        -ArgumentList "/c", "npm run dev -- --port $AppPort --strictPort --host localhost"

    foreach ($i in 1..30) {
        try {
            Invoke-WebRequest "http://localhost:$AppPort" -TimeoutSec 2 -UseBasicParsing | Out-Null
            break
        } catch { }
        if ($AppProc.HasExited) { Fail "Web app exited during startup - see output above." }
        Start-Sleep -Seconds 1
    }

    Write-Host ""
    Write-Host "============================================================"
    Write-Host " CardPool is running"
    Write-Host "============================================================"
    Write-Host " Web app:   http://localhost:$AppPort"
    Write-Host " Backend:   http://localhost:$BackendPort/actuator/health"
    Write-Host " Swagger:   http://localhost:$BackendPort/swagger-ui.html"
    Write-Host " H2 (dev):  http://localhost:$BackendPort/h2-console"
    Write-Host "            JDBC jdbc:h2:mem:cardpool - user sa - empty password"
    Write-Host ""
    Write-Host " Sandbox logins (local demo only):"
    Write-Host "   USER           user@cardpool.local    / User@12345"
    Write-Host "   ADMIN          admin@cardpool.local   / Admin@123"
    Write-Host "   SUPPORT_AGENT  support@cardpool.local / Support@123"
    Write-Host "   Sandbox OTP:   123456"
    Write-Host ""
    Write-Host " Press Ctrl+C to stop both services."
    Write-Host "============================================================"

    while (-not $BackendProc.HasExited -and -not $AppProc.HasExited) {
        Start-Sleep -Seconds 2
    }
    if ($BackendProc.HasExited) { Fail "Backend stopped unexpectedly." }
    if ($AppProc.HasExited) { Fail "Web app stopped unexpectedly." }
}
finally {
    Write-Host ""
    Write-Host "Stopping CardPool..."
    foreach ($proc in @($AppProc, $BackendProc)) {
        if ($proc -and -not $proc.HasExited) {
            # Kill the whole tree (cmd -> mvn/java, cmd -> npm/vite).
            taskkill /PID $proc.Id /T /F 2>$null | Out-Null
        }
    }
}
