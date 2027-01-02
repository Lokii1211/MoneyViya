#!/usr/bin/env bash
# Launch the fresh debug APK in an ephemeral GitHub-hosted runner. No user data.
set -euo pipefail
: "${ANDROID_HOME:?Android SDK required}"
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
export ANDROID_USER_HOME="$HOME/.android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
image='system-images;android-35;google_apis;x86_64'
sdkmanager --install 'emulator' 'platform-tools' "$image" >/dev/null
avdmanager create avd -f -n viya_smoke -k "$image" --device pixel_6 -p "$ANDROID_AVD_HOME/viya_smoke.avd" <<< "no"
test -f "$ANDROID_AVD_HOME/viya_smoke.avd/config.ini"
# Keep the emulator and command-line SDK aligned even when their default user directories differ.
printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-35\n' "$ANDROID_AVD_HOME/viya_smoke.avd" > "$ANDROID_AVD_HOME/viya_smoke.ini"
emulator -list-avds | grep -F viya_smoke
sudo chgrp "$(id -gn)" /dev/kvm
sudo chmod g+rw /dev/kvm
emulator -avd viya_smoke -no-window -no-boot-anim -no-snapshot -gpu swiftshader -no-audio -camera-back none -camera-front none >"$RUNNER_TEMP/emulator.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 4
kill -0 "$pid" || { tail -30 "$RUNNER_TEMP/emulator.log"; exit 1; }
timeout 120 adb wait-for-device || { tail -30 "$RUNNER_TEMP/emulator.log"; exit 1; }
timeout 240 bash -c 'until adb shell getprop sys.boot_completed | grep -q 1; do sleep 2; done'
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell settings put system screen_off_timeout 600000
adb shell input keyevent 82
adb shell wm dismiss-keyguard
adb install -r ../mobile-output/Viya-test.apk
# Allow the stock image to finish provisioning before measuring the cold start.
adb shell cmd package compile -m speed -f com.heyviya.app
adb shell am start -W -n com.heyviya.app/.MainActivity
for attempt in {1..12}; do
  sleep 2
  # Some images report success on an empty accessibility root. Never reuse an old dump.
  adb shell rm -f /sdcard/viya.xml
  adb shell uiautomator dump /sdcard/viya.xml >/dev/null || continue
  adb shell test -s /sdcard/viya.xml || continue
  adb exec-out cat /sdcard/viya.xml > "$RUNNER_TEMP/ui.xml" || continue
  python3 scripts/android_dialog.py "$RUNNER_TEMP/ui.xml" || {
    status=$?
    if [ "$status" = 75 ]; then continue; fi
    exit "$status"
  }
  if grep -q 'com.heyviya.app' "$RUNNER_TEMP/ui.xml" && ! grep -Eiq 'heyviya.vercel.app|Where did my|Start tracking free' "$RUNNER_TEMP/ui.xml" && grep -Eiq 'Sign in|Phone number|Daily spending, goals and reminders' "$RUNNER_TEMP/ui.xml"; then
    echo 'Android 15 emulator launched the bundled Viya sign-in screen without web landing or URL bar.'
    exit 0
  fi
done
adb logcat -b crash -d | tail -50
adb logcat -d -s 'Capacitor/Console:E' 'AndroidRuntime:E' | tail -25
adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' || true
exit 1
