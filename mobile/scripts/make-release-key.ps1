# Creates the Android app's permanent signing key and the keystore.properties that app/build.gradle reads.
# Run it once, in PowerShell, from the repository root:
#   & .\mobile\scripts\make-release-key.ps1
# You type the password. It reaches keytool through an environment variable that is cleared afterwards, and it is
# never printed. The same key signs the GitHub APK and, uploaded to Google Play as its app signing key, the Play app
# (see mobile/SIGNING.md), so either can update the other.
param(
    # Where the key and keystore.properties go. app/build.gradle reads this folder unless RAF_SIGNING_PROPERTIES says otherwise.
    [string]$Dir = (Join-Path $HOME '.raf-signing')
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
$jks = Join-Path $Dir 'raf-release.jks'
$props = Join-Path $Dir 'keystore.properties'
if (Test-Path $jks) { throw "$jks already exists. Delete it yourself only if you are sure: an app signed with it can only be updated by it." }

$keytool = (Get-Command keytool -ErrorAction SilentlyContinue).Source
if (-not $keytool -and $env:JAVA_HOME) { $keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe' }
if (-not $keytool -or -not (Test-Path $keytool)) { throw 'keytool not found: put a JDK on PATH or set JAVA_HOME.' }

# A smoke test of this script may hand the password in RAF_MAKE_KEY_PASSWORD. The real key is made with a typed one.
if ($env:RAF_MAKE_KEY_PASSWORD) {
    $pa = $env:RAF_MAKE_KEY_PASSWORD
} else {
    $a = Read-Host 'Key password (at least 8 characters)' -AsSecureString
    $b = Read-Host 'Same password again' -AsSecureString
    $pa = [Net.NetworkCredential]::new('', $a).Password
    $pb = [Net.NetworkCredential]::new('', $b).Password
    if ($pa -ne $pb) { throw 'The two passwords differ.' }
    $pb = $null
}
if ($pa.Length -lt 8) { throw 'The password is shorter than 8 characters.' }

try {
    $env:RAF_KS_PW = $pa
    & $keytool -genkeypair -keystore $jks -storetype PKCS12 -alias raf -keyalg RSA -keysize 4096 -validity 10000 `
        -dname 'CN=Resume Autofill' -storepass:env RAF_KS_PW -keypass:env RAF_KS_PW 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "keytool failed with exit code $LASTEXITCODE" }
} finally {
    Remove-Item Env:RAF_KS_PW -ErrorAction SilentlyContinue
}

# A PKCS12 store has one password for the store and the key.
[IO.File]::WriteAllLines($props, @('storeFile=raf-release.jks', "storePassword=$pa", 'keyAlias=raf', "keyPassword=$pa"))
$pa = $null

Write-Host ''
Write-Host "Created $jks"
Write-Host "Created $props"
Write-Host ''
Write-Host 'Back it up now, offline: copy raf-release.jks to a USB drive or another disk, and keep the password apart'
Write-Host '(a password manager). Without both, no update can ever install over an app signed with this key.'
Write-Host ''
Write-Host 'For the release workflow, put the key and its password in the repository''s secrets. In this folder''s'
Write-Host 'repository, run these two; the second asks for the password and does not echo it:'
Write-Host "  [Convert]::ToBase64String([IO.File]::ReadAllBytes('$jks')) | gh secret set RAF_KEYSTORE_BASE64"
Write-Host '  gh secret set RAF_KEYSTORE_PASSWORD'
