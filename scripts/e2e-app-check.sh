#!/usr/bin/env bash
# Opens the real Android app on an emulator and walks through the quizzes inside its WebView
# (run by the app-check job in .github/workflows/android-app.yml). Screenshots land in e2e-shots/.
set -euo pipefail
PKG=com.geoatlas.game
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
# The app asks for notification permission on first start (daily reminder); grant it so no system dialog covers the app.
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS || true
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow || true   # in-app APK update check
adb shell wm density 440   # phone-sized CSS viewport (~390 px wide)
adb logcat -c
adb shell am start -n "$PKG/.MainActivity" >/dev/null
for _ in $(seq 1 30); do pid=$(adb shell pidof "$PKG" | tr -d "\r" || true); [ -n "$pid" ] && break; sleep 2; done
sleep 15
sock=$(adb shell cat /proc/net/unix | grep -o "webview_devtools_remote_[0-9]*" | head -1 || true)
echo "devtools socket: $sock"
adb forward tcp:9222 "localabstract:$sock"
mkdir -p e2e-shots
node scripts/e2e-app-check.mjs || status=$?
echo; echo "=== crashes / renderer problems in logcat"
adb logcat -d | grep -iE "renderer|crash|fatal|lowmemory|lmkd|killing|OutOfMemory|SIGSEGV|gpu process|WebViewChromium|cr_" | tail -80 || true
echo; echo "=== app console"
adb logcat -d | grep -iE "Capacitor/Console|GeoAtlas" | tail -80 || true
echo; echo "=== daily reminder alarms"
adb shell dumpsys alarm | grep -A3 "com.geoatlas.game" | grep -iE "when|origWhen|TimedNotificationPublisher" | head -12 || true
adb shell dumpsys notification | grep -iE "daily-challenge|Dagelijkse" | head -5 || true
exit ${status:-0}
