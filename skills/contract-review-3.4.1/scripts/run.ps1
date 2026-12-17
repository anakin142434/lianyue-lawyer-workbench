# Feature-aware launcher. Optional CONTRACT_REVIEW_PYTHON is authoritative.
$ErrorActionPreference='Stop'
$scriptDir=$PSScriptRoot
$env:PYTHONDONTWRITEBYTECODE='1'
$env:PYTHONIOENCODING='utf-8'
$candidates=@()
if($env:CONTRACT_REVIEW_PYTHON){$candidates=@($env:CONTRACT_REVIEW_PYTHON)}
else {
    $candidates+=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
    $found=Get-Command python -ErrorAction SilentlyContinue
    if($found){$candidates+=$found.Source}
}
foreach($candidate in $candidates){
    if(Test-Path -LiteralPath $candidate){
        & $candidate (Join-Path $scriptDir 'runtime_check.py') --require docx | Out-Null
        if($LASTEXITCODE -eq 0){
            & $candidate (Join-Path $scriptDir 'risk_engine.py') @args
            exit $LASTEXITCODE
        }
    }
}
Write-Error 'No usable Word runtime. Install requirements.txt in an isolated environment and set CONTRACT_REVIEW_PYTHON.'
exit 1
