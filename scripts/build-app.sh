#!/bin/bash
# Build Hearth.app around the local server. Usage: scripts/build-app.sh [target path]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${1:-$HOME/Applications/Hearth.app}"
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT

if ! command -v swiftc >/dev/null; then
  echo "swiftc not found. Install the Xcode command line tools." >&2
  exit 1
fi

echo "Compiling the window shell…"
xcrun swiftc -O -swift-version 5 -target "$(uname -m)-apple-macosx13.0" -framework Cocoa -framework WebKit "$ROOT/desktop/main.swift" -o "$BUILD/Hearth"

if [ ! -f "$ROOT/design/icon.svg.png" ]; then
  qlmanage -t -s 1024 -o "$ROOT/design" "$ROOT/design/icon.svg" >/dev/null 2>&1
fi

echo "Building the icon…"
ICONSET="$BUILD/Hearth.iconset"
mkdir -p "$ICONSET"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$ROOT/design/icon.svg.png" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$ROOT/design/icon.svg.png" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$BUILD/icon.icns"

echo "Assembling $TARGET…"
rm -rf "$TARGET"
mkdir -p "$TARGET/Contents/MacOS" "$TARGET/Contents/Resources"
cp "$BUILD/Hearth" "$TARGET/Contents/MacOS/Hearth"
cp "$BUILD/icon.icns" "$TARGET/Contents/Resources/icon.icns"
printf '%s\n' "$ROOT" > "$TARGET/Contents/Resources/hearth-path.txt"

cat > "$TARGET/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Hearth</string>
  <key>CFBundleDisplayName</key><string>Hearth</string>
  <key>CFBundleIdentifier</key><string>com.tideheart.hearth</string>
  <key>CFBundleExecutable</key><string>Hearth</string>
  <key>CFBundleIconFile</key><string>icon.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key><true/>
  </dict>
  <key>NSHumanReadableCopyright</key><string>Local-first. Your words stay yours.</string>
</dict>
</plist>
PLIST

plutil -lint "$TARGET/Contents/Info.plist" >/dev/null
codesign --force --deep --sign - "$TARGET" >/dev/null 2>&1 || true
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$TARGET" >/dev/null 2>&1 || true

echo "Done: $TARGET"
