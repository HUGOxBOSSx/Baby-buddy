param(
  [string]$Tag,
  [switch]$CleanPrebuild,
  [string]$Architectures = 'arm64-v8a,armeabi-v7a',
  [string]$KeystorePath
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$MobileDir = Join-Path $RepoRoot 'apps\mobile'
$AndroidDir = Join-Path $MobileDir 'android'
$OutDir = Join-Path $RepoRoot 'dist-aab'

# 1. Resolver JAVA_HOME y ANDROID_HOME si la sesión actual no los ha recargado
if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
  $jdk = Get-ChildItem 'C:\Program Files\Eclipse Adoptium\jdk-17*' -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending |
    Select-Object -First 1
  if ($jdk) {
    $env:JAVA_HOME = $jdk.FullName
  }
}

if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
  if (Test-Path 'C:\Android\Sdk') {
    $env:ANDROID_HOME = 'C:\Android\Sdk'
  } elseif (Test-Path "$env:LOCALAPPDATA\Android\Sdk") {
    $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
  }
}
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
  throw 'No se encontró JDK 17. Verifica JAVA_HOME.'
}
if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
  throw 'No se encontró Android SDK. Verifica ANDROID_HOME.'
}

$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
$env:EXPO_NO_TELEMETRY = '1'

# 2. Leer versión desde apps/mobile/app.json si no se pasó -Tag
if (-not $Tag) {
  $appJson = Get-Content (Join-Path $MobileDir 'app.json') -Raw | ConvertFrom-Json
  $Tag = [string]$appJson.expo.version
}
$Tag = $Tag.TrimStart('v')
$ReleaseTag = "v$Tag"

# 3. Cargar EXPO_PUBLIC_* desde ~/.baby-buddy-mx.env o .env.local si existen
$EnvFiles = @(
  (Join-Path $env:USERPROFILE '.baby-buddy-mx.env'),
  (Join-Path $RepoRoot '.env.local')
)
foreach ($EnvFile in $EnvFiles) {
  if (Test-Path $EnvFile) {
    Get-Content $EnvFile | ForEach-Object {
      $line = $_.Trim()
      if ($line -and -not $line.StartsWith('#') -and $line -match '^([A-Za-z0-9_]+)=(.*)$') {
        $k = $Matches[1]
        $v = $Matches[2].Trim().Trim('"').Trim("'")
        if ($k.StartsWith('EXPO_PUBLIC_')) {
          [Environment]::SetEnvironmentVariable($k, $v, 'Process')
        }
      }
    }
  }
}

# Forzar canal Play Store (100% gratis, sin anuncios y sin auto-update APK)
$env:EXPO_PUBLIC_DISTRIBUTION_CHANNEL = 'playstore'
$env:EXPO_PUBLIC_LAUNCH_FREE_ALL = 'true'

# 4. Validar Upload Keystore (obligatoria para AAB de Google Play)
$candidateKeystores = @()
if ($KeystorePath) { $candidateKeystores += $KeystorePath }
$candidateKeystores += (Join-Path $env:USERPROFILE '.baby-buddy-mx-upload.keystore')
$candidateKeystores += (Join-Path $AndroidDir 'app\release.keystore')

$resolvedKeystore = $candidateKeystores | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $resolvedKeystore -or -not $env:ANDROID_KEYSTORE_PASSWORD -or -not $env:ANDROID_KEY_ALIAS -or -not $env:ANDROID_KEY_PASSWORD) {
  $defaultKs = Join-Path $env:USERPROFILE '.baby-buddy-mx-upload.keystore'
  throw @"
Falta la Upload Keystore o sus variables de entorno para firmar el AAB de Play Store.
Genera tu Upload Keystore fuera del repo con:
  keytool -genkeypair -v -storetype PKCS12 -keystore "$defaultKs" -alias babybuddymx-upload -keyalg RSA -keysize 2048 -validity 10000
Y define en tu sesión PowerShell:
  `$env:ANDROID_KEYSTORE_PASSWORD = '<tu_password>'
  `$env:ANDROID_KEY_ALIAS = 'babybuddymx-upload'
  `$env:ANDROID_KEY_PASSWORD = '<tu_password>'
"@
}
$resolvedKeystore = (Resolve-Path $resolvedKeystore).Path

Write-Host "=== Baby Buddy MX — Build AAB Play Store ($ReleaseTag, $Architectures) ===" -ForegroundColor Cyan

# 5. Prebuild nativo solo si falta apps/mobile/android o si se pidió -CleanPrebuild
if ($CleanPrebuild -or -not (Test-Path (Join-Path $AndroidDir 'gradlew.bat'))) {
  Write-Host 'Ejecutando expo prebuild android...' -ForegroundColor Yellow
  Push-Location $MobileDir
  try {
    if ($CleanPrebuild) {
      npx expo prebuild --platform android --clean
    } else {
      npx expo prebuild --platform android
    }
    if ($LASTEXITCODE -ne 0) { throw 'Falló expo prebuild.' }
  } finally {
    Pop-Location
  }
} else {
  $appJsonMeta = (Get-Content (Join-Path $MobileDir 'app.json') -Raw | ConvertFrom-Json).expo
  $appGradlePath = Join-Path $AndroidDir 'app\build.gradle'
  if (Test-Path $appGradlePath) {
    $gradleText = Get-Content $appGradlePath -Raw
    $vc = [string]$appJsonMeta.android.versionCode
    $vn = [string]$appJsonMeta.version
    $gradleText = [regex]::Replace($gradleText, 'versionCode\s+\d+', "versionCode $vc")
    $gradleText = [regex]::Replace($gradleText, 'versionName\s+"[^"]*"', "versionName `"$vn`"")
    Set-Content -Path $appGradlePath -Value $gradleText -NoNewline
  }
}

# 6. Compilar AAB Release con Gradle (R8 + shrinkResources + firma Upload)
$externalGoogleServices = Join-Path $env:USERPROFILE '.baby-buddy-mx-google-services.json'
$tempGoogleServices = Join-Path $AndroidDir 'app\google-services.json'
$copiedGoogleServices = $false
if (Test-Path $externalGoogleServices) {
  Copy-Item -Path $externalGoogleServices -Destination $tempGoogleServices -Force
  $copiedGoogleServices = $true
  Write-Host 'Incluyendo google-services.json para FCM...' -ForegroundColor DarkGray
}

Write-Host "Compilando bundleRelease ($Architectures)..." -ForegroundColor Yellow
Push-Location $AndroidDir
try {
  .\gradlew.bat bundleRelease `
    "-PreactNativeArchitectures=$Architectures" `
    "-Pandroid.enableMinifyInReleaseBuilds=true" `
    "-Pandroid.enableShrinkResourcesInReleaseBuilds=true" `
    "-PBBMX_UPLOAD_STORE_FILE=$resolvedKeystore" `
    "-PBBMX_UPLOAD_STORE_PASSWORD=$env:ANDROID_KEYSTORE_PASSWORD" `
    "-PBBMX_UPLOAD_KEY_ALIAS=$env:ANDROID_KEY_ALIAS" `
    "-PBBMX_UPLOAD_KEY_PASSWORD=$env:ANDROID_KEY_PASSWORD"
  if ($LASTEXITCODE -ne 0) { throw 'Falló gradlew bundleRelease.' }
} finally {
  Pop-Location
  if ($copiedGoogleServices -and (Test-Path $tempGoogleServices)) {
    Remove-Item -Force $tempGoogleServices -ErrorAction SilentlyContinue
  }
}

# 7. Copiar AAB y mapping.txt a dist-aab/
$aabSource = Join-Path $AndroidDir 'app\build\outputs\bundle\release\app-release.aab'
if (-not (Test-Path $aabSource)) {
  throw 'No se encontró el AAB generado.'
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$destPath = Join-Path $OutDir "baby-buddy-mx-$ReleaseTag.aab"
Copy-Item -Path $aabSource -Destination $destPath -Force

$mappingSource = Join-Path $AndroidDir 'app\build\outputs\mapping\release\mapping.txt'
if (Test-Path $mappingSource) {
  $mappingDest = Join-Path $OutDir "baby-buddy-mx-$ReleaseTag-mapping.txt"
  Copy-Item -Path $mappingSource -Destination $mappingDest -Force
}

$sizeMb = [Math]::Round((Get-Item $destPath).Length / 1MB, 2)
Write-Host "✓ AAB listo para Play Store: $destPath ($sizeMb MB)" -ForegroundColor Green
