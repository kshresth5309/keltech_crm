param(
    [Parameter(Mandatory = $true)]
    [string]$ApprovedSha
)

$ErrorActionPreference = "Stop"

if ((git branch --show-current) -ne "main") {
    throw "Production releases must run from the main branch."
}

if (git status --porcelain) {
    throw "The production release worktree must be clean."
}

git fetch origin main
if ($LASTEXITCODE -ne 0) {
    throw "Unable to refresh origin/main."
}

$headSha = git rev-parse HEAD
$remoteSha = git rev-parse origin/main

if ($headSha -ne $remoteSha) {
    throw "Local main does not match origin/main."
}

if ($headSha -ne $ApprovedSha) {
    throw "HEAD does not match the approved release commit."
}

Write-Output "Production release preflight passed for $headSha"
