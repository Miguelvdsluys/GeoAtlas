#!/usr/bin/env bash
# End-to-end live-update test on an Android emulator (run by the live-update-e2e job in .github/workflows/android-app.yml).
# Installs app version 1000, which must download bundle 1001 from the e2e test release by itself,
# switch to it while it is in the background (nobody taps anything) and keep using it on later starts (no rollback).
set -euo pipefail
PKG=com.geoatlas.game
APK=android/app/build/outputs/apk/debug/app-debug.apk

wait_for() { # $1 = text to wait for in logcat, $2 = seconds
  for _ in $(seq 1 $(( $2 / 2 ))); do
    if adb logcat -d | grep -q "$1"; then return 0; fi
    sleep 2
  done
  return 1
}
start_app() { adb logcat -c; adb shell am start -n "$PKG/.MainActivity" >/dev/null; }
step() { echo; echo "=== $1"; }

adb install -r "$APK"

step "1. Start app 1000 and let it fetch the update"
start_app
wait_for "running version 1000" 60 || { echo "FAIL: app 1000 did not start"; adb logcat -d | grep -i "GeoAtlas\|Capacitor" | tail -50; exit 1; }
wait_for "live update ready b1001" 120 || { echo "FAIL: update not downloaded"; adb logcat -d | grep -i "GeoAtlas\|LiveUpdate\|Capacitor" | tail -80; exit 1; }
adb logcat -d | grep "\[GeoAtlas\]"

step "2. Put the app away: it must switch to version 1001 by itself"
adb logcat -c
adb shell input keyevent KEYCODE_HOME
wait_for "running version 1001" 60 || { echo "FAIL: update not applied"; adb logcat -d | grep -i "GeoAtlas\|LiveUpdate\|Capacitor" | tail -80; exit 1; }
adb logcat -d | grep "\[GeoAtlas\]"

adb shell am start -n "$PKG/.MainActivity" >/dev/null

step "3. Wait past the rollback timeout and restart again: still 1001"
sleep 15
adb shell am force-stop "$PKG"
start_app
wait_for "running version 1001" 60 || { echo "FAIL: bundle was rolled back"; adb logcat -d | grep -i "GeoAtlas\|LiveUpdate" | tail -80; exit 1; }
adb logcat -d | grep "\[GeoAtlas\]"

echo; echo "PASS: live update downloaded, applied and kept"
