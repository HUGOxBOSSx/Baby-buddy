param(
  [string]$Tag,
  [switch]$CleanPrebuild,
  [string]$Architectures = 'arm64-v8a',
  [switch]$Upload
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$MobileDir = Join-Path $RepoRoot 'apps\mobile'
$AndroidDir = Join-Path $MobileDir 'android'
$OutDir = Join-Path $RepoRoot 'dist-apk'
$DebugKeystorePath = Join-Path $AndroidDir 'app\debug.keystore'
$DebugKeystoreBackup = Join-Path $env:TEMP 'baby-buddy-mx-debug.keystore'
$DebugKeystoreBackedUp = $false

# Conserva la firma debug local aunque se regenere el proyecto Android.
if ($CleanPrebuild -and (Test-Path $DebugKeystorePath)) {
  Copy-Item -Path $DebugKeystorePath -Destination $DebugKeystoreBackup -Force
  $DebugKeystoreBackedUp = $true
}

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

$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;C:\Android\gh\bin;$env:Path"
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

$syncStatus = if ($env:EXPO_PUBLIC_SUPABASE_URL -and $env:EXPO_PUBLIC_SUPABASE_ANON_KEY) { 'Supabase habilitado' } else { 'Modo offline' }
Write-Host "=== Baby Buddy MX — Build APK Local ($ReleaseTag, $Architectures, $syncStatus) ===" -ForegroundColor Cyan

# 4. Prebuild nativo solo si falta apps/mobile/android o si se pidió -CleanPrebuild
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
  if ($DebugKeystoreBackedUp) {
    Copy-Item -Path $DebugKeystoreBackup -Destination $DebugKeystorePath -Force
    Remove-Item -Force $DebugKeystoreBackup -ErrorAction SilentlyContinue
    Write-Host '✓ Firma debug local preservada después del prebuild.' -ForegroundColor DarkGray
  }
} else {
  Write-Host 'Reutilizando apps/mobile/android existente (usa -CleanPrebuild si cambiaste plugins nativos).' -ForegroundColor DarkGray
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

# 5. Compilar APK Release con Gradle (incremental + caché local)
$externalGoogleServices = Join-Path $env:USERPROFILE '.baby-buddy-mx-google-services.json'
$tempGoogleServices = Join-Path $AndroidDir 'app\google-services.json'
$copiedGoogleServices = $false
if (Test-Path $externalGoogleServices) {
  Copy-Item -Path $externalGoogleServices -Destination $tempGoogleServices -Force
  $copiedGoogleServices = $true
  Write-Host 'Incluyendo google-services.json para FCM...' -ForegroundColor DarkGray
}

Write-Host "Compilando assembleRelease ($Architectures)..." -ForegroundColor Yellow
Push-Location $AndroidDir
try {
  $keystorePath = Join-Path $AndroidDir 'app\release.keystore'
  if ((Test-Path $keystorePath) -and $env:ANDROID_KEYSTORE_PASSWORD) {
    .\gradlew.bat assembleRelease `
      "-PreactNativeArchitectures=$Architectures" `
      "-Pandroid.injected.signing.store.file=$keystorePath" `
      "-Pandroid.injected.signing.store.password=$env:ANDROID_KEYSTORE_PASSWORD" `
      "-Pandroid.injected.signing.key.alias=$env:ANDROID_KEY_ALIAS" `
      "-Pandroid.injected.signing.key.password=$env:ANDROID_KEY_PASSWORD"
  } else {
    .\gradlew.bat assembleRelease "-PreactNativeArchitectures=$Architectures"
  }
  if ($LASTEXITCODE -ne 0) { throw 'Falló gradlew assembleRelease.' }
} finally {
  Pop-Location
  if ($copiedGoogleServices -and (Test-Path $tempGoogleServices)) {
    Remove-Item -Force $tempGoogleServices -ErrorAction SilentlyContinue
  }
}

# 6. Copiar APK a dist-apk/
$apkSource = Get-ChildItem (Join-Path $AndroidDir 'app\build\outputs\apk\release') -Filter '*.apk' -Recurse |
  Select-Object -First 1
if (-not $apkSource) {
  throw 'No se encontró el APK generado.'
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$destName = "baby-buddy-mx-$ReleaseTag.apk"
$destPath = Join-Path $OutDir $destName
Copy-Item -Path $apkSource.FullName -Destination $destPath -Force

$sizeMb = [Math]::Round((Get-Item $destPath).Length / 1MB, 2)
Write-Host "✓ APK listo: $destPath ($sizeMb MB)" -ForegroundColor Green

# 7. Subir a GitHub Releases si se pasó -Upload
if ($Upload) {
  $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
  if (-not $ghCmd) {
    throw 'No se encontró gh CLI para subir el release.'
  }
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & gh release view $ReleaseTag *> $null
  $releaseExists = ($LASTEXITCODE -eq 0)
  $ErrorActionPreference = $prevEap
  if ($releaseExists) {
    & gh release upload $ReleaseTag $destPath --clobber
  } else {
    $branch = (& git rev-parse --abbrev-ref HEAD).Trim()
    & gh release create $ReleaseTag $destPath --target $branch --title "Baby Buddy MX $ReleaseTag" --notes "Compilación local Android ($Architectures)"
  }
  if ($LASTEXITCODE -ne 0) { throw 'Falló la subida a GitHub Releases.' }
  Write-Host "✓ APK publicado en GitHub Release $ReleaseTag" -ForegroundColor Green
}
