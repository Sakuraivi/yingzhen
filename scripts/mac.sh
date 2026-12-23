#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
app="dist/映帧.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build
cp scripts/Info.plist "$app/Contents/"
cp Studio.icns "$app/Contents/Resources/"
cp -R licenses "$app/Contents/Resources/"
for arch in arm64 amd64; do
 CGO_ENABLED=0 GOOS=darwin GOARCH="$arch" go build -buildvcs=false -trimpath -ldflags="-s -w" -o "build/$arch" .
done
lipo -create build/arm64 build/amd64 -output "$app/Contents/MacOS/YingZhen"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --sequesterRsrc --keepParent "$app" dist/YingZhen-macOS.zip
