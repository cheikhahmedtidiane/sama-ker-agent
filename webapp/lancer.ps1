# Lance l'application Sama Kër en mode production : un seul serveur, http://localhost:8001
#
#   powershell -ExecutionPolicy Bypass -File webapp\lancer.ps1            (depuis la racine du dépôt)
#   powershell -ExecutionPolicy Bypass -File webapp\lancer.ps1 -Construire   (reconstruit l'interface)
#
# 1. construit l'interface React si besoin (npm install + npm run build) ;
# 2. démarre le serveur FastAPI, qui sert l'API ET l'interface.
param([switch]$Construire)

$ErrorActionPreference = "Stop"
$racine = Split-Path -Parent $PSScriptRoot
$front = Join-Path $PSScriptRoot "frontend"
$python = Join-Path $racine ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) { throw "Environnement Python introuvable : créez d'abord .venv (voir README)." }

if ($Construire -or -not (Test-Path (Join-Path $front "dist\index.html"))) {
    Write-Host "Construction de l'interface..." -ForegroundColor Cyan
    Push-Location $front
    try {
        if (-not (Test-Path "node_modules")) { npm install; if ($LASTEXITCODE) { throw "npm install a échoué." } }
        npm run build; if ($LASTEXITCODE) { throw "npm run build a échoué." }
    } finally { Pop-Location }
}

Write-Host "Sama Kër : http://localhost:8001  (Ctrl+C pour arrêter)" -ForegroundColor Green
Push-Location $racine
try { & $python -m uvicorn webapp.backend.main:app --port 8001 } finally { Pop-Location }
