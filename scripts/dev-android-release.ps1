# Builds a dev release-signed Android APK to validate the release signing configuration.
# The keystore is generated locally under .cache and must NOT be used for production.
param(
  [string]$Keystore = '.cache/dev-release.keystore',
  [string]$Alias = 'yijian',
  [string]$StorePassword = 'YijianDevRelease!2026',
  [string]$KeyPassword = 'YijianDevRelease!2026'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$root = (Get-Location).Path
$keystorePath = Join-Path $root $Keystore
$jdk = (Resolve-Path '.cache/jdk21/jdk-21.0.13.1+2').Path
$keytool = Join-Path $jdk 'bin/keytool.exe'

if (-not (Test-Path $keystorePath)) {
  Write-Host "Generating development release keystore: $keystorePath"
  $keytoolArgs = @(
    '-genkeypair', '-v',
    '-keystore', "`"$keystorePath`"",
    '-alias', $Alias,
    '-keyalg', 'RSA',
    '-keysize', '2048',
    '-validity', '10000',
    '-storepass', $StorePassword,
    '-keypass', $KeyPassword,
    '-dname', "`"CN=Yijian Dev Release, O=Yijian, C=CN`""
  ) -join ' '
  cmd /c "`"$keytool`" $keytoolArgs 2>&1" | Select-Object -Last 3
  if (-not (Test-Path $keystorePath)) { throw "Failed to create keystore: $keystorePath" }
}

$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;$env:Path"
$env:GRADLE_USER_HOME = (Resolve-Path '.cache/gradle').Path
$env:ANDROID_HOME = (Resolve-Path '.cache/android-sdk').Path
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:TEMP = (Resolve-Path '.cache/tmp').Path
$env:TMP = $env:TEMP
$env:YIJIAN_RELEASE_KEYSTORE = $keystorePath
$env:YIJIAN_RELEASE_STORE_PASSWORD = $StorePassword
$env:YIJIAN_RELEASE_KEY_ALIAS = $Alias
$env:YIJIAN_RELEASE_KEY_PASSWORD = $KeyPassword

Push-Location android
try {
  cmd /c "gradlew.bat assembleRelease --no-daemon --console=plain > ..\release\android-release-build.log 2>&1"
  if ($LASTEXITCODE -ne 0) {
    Get-Content ..\release\android-release-build.log -Tail 25
    throw "assembleRelease failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

$apk = 'android/app/build/outputs/apk/release/app-release.apk'
if (-not (Test-Path $apk)) { throw "release APK not found: $apk" }
$apksigner = Join-Path $env:ANDROID_HOME 'build-tools/35.0.0/apksigner.bat'
cmd /c "`"$apksigner`" verify --print-certs $apk 2>&1"
if ($LASTEXITCODE -ne 0) { throw "apksigner verification failed with exit code $LASTEXITCODE" }
Write-Host "Release-signed APK: $apk"
