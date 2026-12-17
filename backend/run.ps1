$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $env:PYTHONPATH = Join-Path $PSScriptRoot 'src'
    & .\.venv\Scripts\python.exe -m climate_api
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
