param(
    [string]$Profile = 'rail-relay',
    [string]$Region = 'ap-southeast-2',
    [string]$Stack = 'rail-relay-demo'
)
# Applies the Rail Relay colours and logo to the Cognito managed login pages.
# The style lives outside CloudFormation because Cognito allows one style per
# app client, and this one was created before the template described it.
$ErrorActionPreference = 'Stop'
$here = Join-Path (Split-Path -Parent $PSScriptRoot) 'infrastructure/login-branding'
$aws = @('--profile', $Profile, '--region', $Region, '--no-cli-pager')
$outputs = aws cloudformation describe-stacks @aws --stack-name $Stack --query 'Stacks[0].Outputs' --output json | ConvertFrom-Json
$pool = ($outputs | Where-Object OutputKey -eq 'UserPool').OutputValue
$client = ($outputs | Where-Object OutputKey -eq 'UserPoolClient').OutputValue
$style = aws cognito-idp describe-managed-login-branding-by-client @aws --user-pool-id $pool --client-id $client `
    --query 'ManagedLoginBranding.ManagedLoginBrandingId' --output text
$settings = 'file://' + (Join-Path $here 'settings.json')
$assets = 'file://' + (Join-Path $here 'assets.json')
if ($style -and $style -ne 'None') {
    aws cognito-idp update-managed-login-branding @aws --user-pool-id $pool --managed-login-branding-id $style `
        --no-use-cognito-provided-values --settings $settings --assets $assets `
        --query 'ManagedLoginBranding.ManagedLoginBrandingId' --output text
} else {
    aws cognito-idp create-managed-login-branding @aws --user-pool-id $pool --client-id $client `
        --settings $settings --assets $assets --query 'ManagedLoginBranding.ManagedLoginBrandingId' --output text
}
