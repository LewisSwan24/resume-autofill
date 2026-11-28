# Signing the Android app

One permanent key signs every release of the app: the APK on GitHub and, uploaded to Google Play as its app signing
key, the app Play installs. Because both carry the same signature, either one updates the other.

Builds up to 0.4.0 are signed with a test key. Android refuses to update an app with one signed by a different key
(`INSTALL_FAILED_UPDATE_INCOMPATIBLE`), so moving to the permanent key means: export the resumes, uninstall, install,
import. The first screen of the new app offers that import.

## Make the key (once)

From the repository root, in PowerShell:

```powershell
& .\mobile\scripts\make-release-key.ps1
```

It asks for a password twice (at least 8 characters, never printed) and writes two files to `~\.raf-signing`:

- `raf-release.jks`: the key (PKCS12, RSA 4096, alias `raf`, valid about 27 years).
- `keystore.properties`: where `app/build.gradle` finds the key and its password.

It refuses to run if a key is already there. Neither file is ever committed: both patterns are in `.gitignore`.

**Back up at once, offline.** Copy `raf-release.jks` to a USB drive or another disk, and keep the password apart from
it, in a password manager. If either is lost, no update can ever install over an app signed with this key, on GitHub or
on Play.

## Build with it

`app/build.gradle` reads `~/.raf-signing/keystore.properties`, or the file the `RAF_SIGNING_PROPERTIES` environment
variable names. With it, `gradlew assembleProdRelease bundleProdRelease` writes a signed APK and AAB; without it, the
release APK is left unsigned. Check a build with:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\36.0.0\apksigner.bat" verify --print-certs <apk>
```

It should print `CN=Resume Autofill`.

## Hand it to the release workflow

The workflow that builds a release from a pushed tag reads the key from the repository's secrets. Set them yourself;
the key never passes through anyone else:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.raf-signing\raf-release.jks")) | gh secret set RAF_KEYSTORE_BASE64
```

```powershell
gh secret set RAF_KEYSTORE_PASSWORD
```

The second asks for the password and does not echo it.

## Google Play

Play signs the apps it delivers with an app signing key. By default Google makes one; this project gives Play its own,
so the Play app and the GitHub APK match.

1. Create the app in Play Console.
2. Under **Protected with Play > Play Store protection > Manage Play app signing**, choose **Change key**, then
   **Provide a copy of your app signing key**, and follow the on-screen steps: download Google's PEPK tool and its
   encryption key, run it on `raf-release.jks` (alias `raf`), and upload the encrypted file it writes.
3. Do this **before** the first release to open testing or production: after that the key can no longer be changed.

Google recommends a separate upload key, used only to send builds to Play. Whether to keep one is decided when the
release workflow is set up; the app signing key above stays the same either way.
