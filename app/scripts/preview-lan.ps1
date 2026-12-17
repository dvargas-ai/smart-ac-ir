# Inicia la compilación HTTPS en una dirección privada de esta PC.
param(
    [Parameter(Mandatory)][ipaddress]$Address,
    [ValidateRange(1024, 65535)][int]$Port = 8443,
    [switch]$AllowLocalFirewall
)

$ErrorActionPreference = 'Stop'
$bytes = $Address.GetAddressBytes()
$isPrivate = $Address.AddressFamily -eq 'InterNetwork' -and (
    $bytes[0] -eq 10 -or
    ($bytes[0] -eq 172 -and $bytes[1] -ge 16 -and $bytes[1] -le 31) -or
    ($bytes[0] -eq 192 -and $bytes[1] -eq 168)
)
if (-not $isPrivate) { throw 'Usa una dirección IPv4 privada de tu PC.' }
$localAddresses = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
    ForEach-Object { $_.GetIPProperties().UnicastAddresses.Address }
if ($Address -notin $localAddresses) { throw 'La dirección indicada no pertenece a esta PC.' }

if ($AllowLocalFirewall) {
    $network = Get-NetIPAddress -AddressFamily IPv4 -IPAddress ($Address.ToString())
    $category = (Get-NetConnectionProfile -InterfaceIndex $network.InterfaceIndex).NetworkCategory
    $profile = if ($category -eq 'DomainAuthenticated') { 'Domain' } else { [string]$category }
    if ($profile -notin @('Private', 'Public', 'Domain')) { throw 'No se pudo determinar el perfil de red.' }
    $rule = @{
        Name = "BrisaLocalHttps$Port"
        DisplayName = "Brisa HTTPS local ($Port)"
        Direction = 'Inbound'
        Action = 'Allow'
        Protocol = 'TCP'
        LocalPort = $Port
        LocalAddress = $Address.ToString()
        RemoteAddress = 'LocalSubnet'
        InterfaceAlias = $network.InterfaceAlias
        Profile = $profile
        Program = (Get-Command node.exe).Source
        EdgeTraversalPolicy = 'Block'
    }
    New-NetFirewallRule @rule | Select-Object Name, Enabled, Profile
    return
}

$app = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path -LiteralPath (Join-Path $app 'dist/service-worker.js'))) {
    throw 'Desde app ejecuta npm.cmd run build para preparar la PWA.'
}
$certDirectory = Join-Path $env:LOCALAPPDATA "Brisa/preview-lan/$Address"
$caFile = Join-Path $certDirectory 'Brisa-LAN-CA.crt'
$certificateFile = Join-Path $certDirectory 'server.pem'
$keyFile = Join-Path $certDirectory 'server-key.pem'
$expiryFile = Join-Path $certDirectory 'expires.txt'
$now = [DateTimeOffset]::UtcNow
$reuseCertificate = (Test-Path -LiteralPath $caFile) -and (Test-Path -LiteralPath $certificateFile) -and
    (Test-Path -LiteralPath $keyFile) -and (Test-Path -LiteralPath $expiryFile) -and
    ([DateTimeOffset]::Parse((Get-Content -LiteralPath $expiryFile -Raw).Trim()) -gt $now)

if (-not $reuseCertificate) {
    New-Item -ItemType Directory -Path $certDirectory -Force | Out-Null
    $rootKey = [System.Security.Cryptography.RSA]::Create(3072)
    $serverKey = [System.Security.Cryptography.RSA]::Create(2048)
    try {
        $sha = [System.Security.Cryptography.HashAlgorithmName]::SHA256
        $padding = [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
        $rootRequest = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
            'CN=Brisa LAN local', $rootKey, $sha, $padding
        )
        $rootRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true, $true, 0, $true)
        )
        $rootRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new('KeyCertSign', $true)
        )
        $rootRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509SubjectKeyIdentifierExtension]::new($rootRequest.PublicKey, $false)
        )
        $root = $rootRequest.CreateSelfSigned($now.AddMinutes(-10), $now.AddDays(15))

        $serverRequest = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
            "CN=$Address", $serverKey, $sha, $padding
        )
        $serverRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false, $false, 0, $true)
        )
        $serverRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new('DigitalSignature', $true)
        )
        $serverRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509AuthorityKeyIdentifierExtension]::CreateFromCertificate($root, $true, $false)
        )
        $usages = [System.Security.Cryptography.OidCollection]::new()
        [void]$usages.Add([System.Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.1'))
        $serverRequest.CertificateExtensions.Add(
            [System.Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension]::new($usages, $false)
        )
        $san = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
        $san.AddIpAddress($Address)
        $serverRequest.CertificateExtensions.Add($san.Build())

        $serial = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(16)
        $serial[0] = 1
        $expiry = $now.AddDays(14)
        $server = $serverRequest.Create($root, $now.AddMinutes(-5), $expiry, $serial)
        [IO.File]::WriteAllBytes($caFile, $root.Export('Cert'))
        [IO.File]::WriteAllText($certificateFile, $server.ExportCertificatePem())
        [IO.File]::WriteAllText($keyFile, $serverKey.ExportPkcs8PrivateKeyPem())
        [IO.File]::WriteAllText($expiryFile, $expiry.ToString('o'))
    } finally {
        if ($server) { $server.Dispose() }
        if ($root) { $root.Dispose() }
        $serverKey.Dispose()
        $rootKey.Dispose()
    }
}

Write-Host "Certificado público para Android: $caFile"
Write-Host "SHA-256: $((Get-FileHash -LiteralPath $caFile -Algorithm SHA256).Hash)"
& node (Join-Path $PSScriptRoot 'preview-lan.mjs') ($Address.ToString()) $Port $certificateFile $keyFile
exit $LASTEXITCODE
