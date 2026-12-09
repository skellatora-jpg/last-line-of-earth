#!/usr/bin/env bash
# Builds dist/LastLineOfEarth.apk from game/ and android/ with the plain Android SDK tools (no Gradle).
# Needs: a JDK (17+), and an Android SDK folder holding build-tools/<version>/ and platforms/android-<N>/android.jar.
#   ANDROID_SDK=/path/to/sdk  KEYSTORE=/path/to/release.keystore  KEYPASS=...  bash tools/build_apk.sh
# The same keystore must sign every release, or phones refuse to install an update over the old app. Keep it out of git.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_SDK:-${ANDROID_HOME:-}}"; [ -n "$SDK" ] || { echo "set ANDROID_SDK"; exit 1; }
BT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)"; JAR="$(ls "$SDK"/platforms/android-*/android.jar | sort -V | tail -1)"
KEYSTORE="${KEYSTORE:-android/release.keystore}"; export KEYPASS="${KEYPASS:-}"
[ -f "$KEYSTORE" ] || { echo "no keystore at $KEYSTORE"; exit 1; }
[ -f game/index.html ] || { echo "build the game first: node tools/build.js"; exit 1; }
EXE=""; BAT=""; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) EXE=".exe"; BAT=".bat";; esac
VER="${VERSION_CODE:-$(date +%y%m%d%H)}"; NAME="${VERSION_NAME:-$(date +%Y.%m.%d)}"
OUT=dist/apk; rm -rf "$OUT"; mkdir -p "$OUT/res" "$OUT/classes" "$OUT/dex"
"$BT/aapt2$EXE" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2$EXE" link -o "$OUT/base.apk" -I "$JAR" --manifest android/AndroidManifest.xml -A game \
  --version-code "$VER" --version-name "$NAME" --min-sdk-version 24 --target-sdk-version 34 "$OUT/res.zip"
javac -source 11 -target 11 -nowarn -cp "$JAR" -d "$OUT/classes" $(find android/src -name '*.java')
"$BT/d8$BAT" --release --lib "$JAR" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
"$(command -v python3 || command -v python)" -c "import zipfile,sys; zipfile.ZipFile(sys.argv[1],'a',zipfile.ZIP_DEFLATED).write(sys.argv[2],'classes.dex')" "$OUT/base.apk" "$OUT/dex/classes.dex"
"$BT/zipalign$EXE" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"
"$BT/apksigner$BAT" sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out dist/LastLineOfEarth.apk "$OUT/aligned.apk"
"$BT/apksigner$BAT" verify dist/LastLineOfEarth.apk && ls -la dist/LastLineOfEarth.apk
