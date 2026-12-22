# Releasing

A pushed version tag runs `.github/workflows/release.yml`. It builds the extension zip and the Android app signed with
the permanent key (`mobile/SIGNING.md`), checks the signature against `mobile/signing-cert.sha256` and the version
against the tag, and opens a **draft** GitHub Release. Nothing is published and nothing goes to a store until a person
does it.

## Steps

1. Set the version in `package.json`, `mobile/package.json`, `mobile/package-lock.json` (two places) and the default
   in `mobile/android/app/build.gradle`, and merge that to `main` with both CI workflows green. Then try it out with a
   rehearsal tag (last section) and start the **Device tests** workflow by hand with that tag as the candidate: it runs
   the core phone tests on an emulator and updates the last release to the rehearsal.
2. Tag the commit on `main` and push the tag:

   ```powershell
   git tag -a v0.5.0 -m "0.5.0"
   ```

   ```powershell
   git push origin v0.5.0
   ```

3. Wait for the **Release** workflow. It stops if the tag is not on `main`, if either package names another version,
   or if the APK is not signed with the pinned certificate.
4. Open the draft on the Releases page. Replace every `TODO` with the notes, in English and Simplified Chinese; the
   commits since the last release are listed under the English one to write from. Then publish it.
5. For Google Play, download the AAB from the workflow run's **play-bundle-v0.5.0** artifact (kept 90 days) and upload
   it in Play Console. For the Chrome Web Store, upload the release's `chrome.zip`.

## Versions

The app's `versionCode` comes from the version: major × 10000 + minor × 100 + patch, so 0.5.0 is 500. It only grows,
whichever workflow builds it. Minor and patch stay below 100.

## Trying the workflow out

A tag with a suffix, such as `v0.5.0-rehearsal.1`, runs the same workflow and opens a draft pre-release. Delete it and
its tag afterwards:

```powershell
gh release delete v0.5.0-rehearsal.1 --cleanup-tag --yes
```
