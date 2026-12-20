param(
    [string]$Profile = 'rail-relay',
    [string]$Region = 'ap-southeast-2',
    [string]$Stack = 'rail-relay-demo',
    [string]$SourceRoot,
    [string]$ExpectedCommit,
    [ValidateSet('rail-relay', 'main')][string]$Branch = 'rail-relay'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$repo = Split-Path -Parent $PSScriptRoot
if (-not $SourceRoot) { $SourceRoot = $repo }
$source = (Resolve-Path -LiteralPath $SourceRoot).Path
$web = Join-Path $source 'apps/web'
$sourceCommit = git -C $source rev-parse HEAD
if ($ExpectedCommit -and $sourceCommit -ne $ExpectedCommit) {
    throw "Build source is $sourceCommit. Expected $ExpectedCommit."
}
$webChanges = @(git -C $source status --porcelain -- apps/web)
$release = Join-Path $repo '.aws-sam'
$awsOptions = @('--profile', $Profile, '--region', $Region, '--no-cli-pager')
$outputs = aws cloudformation describe-stacks @awsOptions --stack-name $Stack `
    --query 'Stacks[0].Outputs' --output json | ConvertFrom-Json
$values = @{}
foreach ($output in $outputs) {
    $values[$output.OutputKey] = $output.OutputValue
}
$siteOrigin = if ($Branch -eq 'rail-relay') { $values.BrandWebOrigin } else { $values.WebOrigin }
if (-not ($values.ApiBase -and $values.AppId -and $siteOrigin)) {
    throw "Stack $Stack lacks Amplify and API deployment outputs."
}

$previousApiUrl = $env:VITE_API_URL
Push-Location -LiteralPath $web
try {
    $env:VITE_API_URL = $values.ApiBase
    npm.cmd run build
} finally {
    $env:VITE_API_URL = $previousApiUrl
    Pop-Location
}

@{ sourceCommit = $sourceCommit; hasWebChanges = $webChanges.Count -gt 0 } |
    ConvertTo-Json -Compress |
    Set-Content -LiteralPath (Join-Path $web 'dist/release.json')

New-Item -Path $release -ItemType Directory -Force | Out-Null
$zip = Join-Path $release "web-$(New-Guid).zip"
# Write entries with forward slashes: Windows PowerShell 5.1 would store backslashes,
# and Amplify then cannot find the assets.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$dist = (Resolve-Path -LiteralPath (Join-Path $web 'dist')).Path
$archive = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
try {
    Get-ChildItem -LiteralPath $dist -Recurse -File | ForEach-Object {
        $name = $_.FullName.Substring($dist.Length + 1).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $name) | Out-Null
    }
} finally {
    $archive.Dispose()
}
$deployment = aws amplify create-deployment @awsOptions --app-id $values.AppId `
    --branch-name $Branch --output json | ConvertFrom-Json
# Keep the signed upload URL in memory and out of the command output.
Invoke-WebRequest -UseBasicParsing -Uri $deployment.zipUploadUrl -Method Put -InFile $zip -ContentType 'application/zip' | Out-Null
aws amplify start-deployment @awsOptions --app-id $values.AppId --branch-name $Branch `
    --job-id $deployment.jobId --query 'jobSummary.status' --output text

for ($attempt = 0; $attempt -lt 30; $attempt++) {
    $status = aws amplify get-job @awsOptions --app-id $values.AppId --branch-name $Branch `
        --job-id $deployment.jobId --query 'job.summary.status' --output text
    if ($status -eq 'SUCCEED') {
        Write-Output $siteOrigin
        exit 0
    }
    if ($status -in @('FAILED', 'CANCELLED')) { throw "Amplify job $($deployment.jobId) ended with $status." }
    Start-Sleep -Seconds 5
}
throw "Amplify job $($deployment.jobId) is still pending."
