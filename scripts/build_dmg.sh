#!/bin/bash
# Builds "dist/Zip Notes.dmg" for Macs with Apple silicon.
# Ad-hoc signed: there is no Apple Developer ID, so a downloaded copy has to be allowed
# once in System Settings. Needs Node, pnpm, Rust, CMake and Apple's command line tools.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
BIN="$ROOT/frontend/src-tauri/binaries"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$ROOT/target}"
export MACOSX_DEPLOYMENT_TARGET=14.0 CMAKE_DISABLE_FIND_PACKAGE_OpenSSL=TRUE
# Without this the speech engine is tuned to the Mac that builds it, and can crash on older ones.
export CMAKE_PROJECT_INCLUDE="$ROOT/.github/force-portable-ggml.cmake"
# Keep this Mac's folder names out of the app.
export RUSTFLAGS="--remap-path-prefix=$HOME=/build ${RUSTFLAGS:-}"
export CFLAGS="-ffile-prefix-map=$HOME=/build ${CFLAGS:-}" CXXFLAGS="-ffile-prefix-map=$HOME=/build ${CXXFLAGS:-}"

[ -x "$BIN/ffmpeg-aarch64-apple-darwin" ] || { echo "Run scripts/build-ffmpeg.sh first" >&2; exit 1; }
cd "$ROOT"
cargo build --release --locked -p llama-helper --features metal
strip -o "$BIN/llama-helper-aarch64-apple-darwin" "$CARGO_TARGET_DIR/release/llama-helper"
cd frontend
npx tauri build --bundles app -- --locked
node "$ROOT/.github/verify-portable-ggml.cjs" "$CARGO_TARGET_DIR/release" --require-llama

APP="$CARGO_TARGET_DIR/release/bundle/macos/Zip Notes.app"
codesign --verify --deep --strict "$APP"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/dmg"
ditto "$APP" "$WORK/dmg/Zip Notes.app"
ln -s /Applications "$WORK/dmg/Applications"
mkdir -p "$ROOT/dist"
# macOS guesses the size too small for this app, so leave room. Empty space is squeezed out.
SIZE=$(( $(du -sm "$WORK/dmg" | cut -f1) + 60 ))
hdiutil create -quiet -megabytes "$SIZE" -volname "Zip Notes" -srcfolder "$WORK/dmg" -fs APFS -format ULMO -ov "$ROOT/dist/Zip Notes.dmg"
hdiutil verify -quiet "$ROOT/dist/Zip Notes.dmg"
rm -rf "$APP"   # a second copy with the same ID confuses macOS permissions
ls -la "$ROOT/dist"; shasum -a 256 "$ROOT/dist/Zip Notes.dmg"
