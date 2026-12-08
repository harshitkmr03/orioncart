$env:NOTIFICATION_SERVICE_PORT = '7071'
if (-not $env:OUTBOX_HMAC_SECRET) {
    $env:OUTBOX_HMAC_SECRET = 'orioncart-outbox-dev-secret'
}
Set-Location -Path $PSScriptRoot
node server.js
