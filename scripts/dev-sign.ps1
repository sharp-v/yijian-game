# Signs local Windows artifacts with a development self-signed certificate.
# The result is cryptographically signed, but NOT trusted by other Windows machines.
# Production releases must use a CA-issued certificate (see docs/RELEASING.md).
param(
  [string]$Thumbprint = '',
  [string[]]$Files = @()
)

$ErrorActionPreference = 'Stop'
$subject = 'CN=Yijian Dev Signing, O=Yijian, C=CN'

if (-not $Thumbprint) {
  $candidate = Get-ChildItem Cert:\CurrentUser\My |
    Where-Object { $_.Subject -eq $subject -and $_.HasPrivateKey } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1
  if ($candidate) {
    $Thumbprint = $candidate.Thumbprint
  } else {
    $cert = New-SelfSignedCertificate `
      -Type CodeSigningCert `
      -Subject $subject `
      -CertStoreLocation 'Cert:\CurrentUser\My' `
      -KeyExportPolicy Exportable `
      -KeyAlgorithm RSA `
      -KeyLength 3072 `
      -HashAlgorithm SHA256 `
      -NotAfter (Get-Date).AddYears(2) `
      -KeyUsage DigitalSignature
    $Thumbprint = $cert.Thumbprint
    $pfxPath = Join-Path (Resolve-Path '.cache').Path 'dev-signing.pfx'
    $password = ConvertTo-SecureString -String 'YijianDev!2026' -Force -AsPlainText
    Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $password | Out-Null
    Write-Host "Created development certificate: $pfxPath"
  }
}

$cert = Get-Item "Cert:\CurrentUser\My\$Thumbprint"
if (-not $cert.HasPrivateKey) {
  throw "Certificate $Thumbprint has no private key"
}

if (-not $Files.Count) {
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  $Files = @(
    "release/Yijian-$version-Setup.exe",
    'release/win-unpacked/*.exe'
  )
}

$signed = 0
foreach ($pattern in $Files) {
  foreach ($file in Get-ChildItem $pattern -ErrorAction SilentlyContinue) {
    $result = Set-AuthenticodeSignature -FilePath $file.FullName -Certificate $cert -HashAlgorithm SHA256
    $check = Get-AuthenticodeSignature $file.FullName
    Write-Host ("{0}  status={1}  signer={2}" -f $file.Name, $check.Status, $check.SignerCertificate.Subject)
    $signed += 1
  }
}
Write-Host "Signed $signed file(s) with development certificate $Thumbprint"
