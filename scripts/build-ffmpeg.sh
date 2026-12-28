#!/bin/bash
# Builds the FFmpeg that ships inside Zip Notes, from FFmpeg's own source.
# Only FFmpeg's own parts and no network, so it stays small and under the LGPL (version 2.1 or later).
set -euo pipefail
VERSION=n8.0
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${1:?Give a folder to build in}"
[ -d "$WORK/ffmpeg" ] || git -c advice.detachedHead=false clone -q --depth 1 --branch "$VERSION" https://github.com/FFmpeg/FFmpeg.git "$WORK/ffmpeg"
cd "$WORK/ffmpeg"
FLAGS="-arch arm64 -mmacosx-version-min=14.0"
./configure --cc=clang --arch=arm64 --extra-cflags="$FLAGS" --extra-ldflags="$FLAGS" \
  --disable-autodetect --disable-network --disable-doc --disable-debug --disable-ffplay --disable-ffprobe \
  --disable-avdevice --disable-hwaccels --disable-bsfs --enable-bsf=aac_adtstoasc \
  --disable-encoders --enable-encoder=aac,pcm_s16le,pcm_f32le --disable-muxers --enable-muxer=mp4,ipod,mov,wav,adts,null
make -j"${JOBS:-4}" >/dev/null
strip ffmpeg
mkdir -p "$ROOT/frontend/src-tauri/binaries"
cp ffmpeg "$ROOT/frontend/src-tauri/binaries/ffmpeg-aarch64-apple-darwin"
./ffmpeg -hide_banner -L | head -5
