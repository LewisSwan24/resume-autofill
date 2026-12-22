#!/usr/bin/env bash
# Runs inside the emulator step of .github/workflows/mobile-device.yml, from the repository root. TESTS: a title pattern.
set -uo pipefail
OUT=mobile/e2e/ci-out
mkdir -p "$OUT"
export RAF_SERIAL
RAF_SERIAL=$(adb devices | awk '/^emulator-/{print $1; exit}')
adb shell dumpsys webviewupdate | grep -i "current webview package" | tee "$OUT/webview.txt"
export RAF_APK="$PWD/debug-app/app-dev-debug.apk"
export RAF_PREV_APK="$(ls "$PWD"/release-files/previous/*.apk)" RAF_CAND_APK="$(ls "$PWD"/release-files/candidate/*.apk)"

# The emulator has a hardware keyboard, which hides the on-screen one unless this is set; and its own launcher sometimes
# reports "isn't responding" over the app.
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell settings put global hide_error_dialogs 1

adb logcat -G 16M
adb logcat -c
npx playwright test --config mobile/e2e/playwright.config.ts --grep "${TESTS:-@core}"
status=$?
adb logcat -d > "$OUT/logcat.txt"
exit $status
