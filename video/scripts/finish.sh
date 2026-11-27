#!/bin/sh
# Final encode of the rendered master: standard-range H.264 at a size that
# uploads everywhere, audio lifted to about -15 LUFS (peaks held at -1.5 dB by a limiter),
# close to what video sites play at.
#   sh scripts/finish.sh out/master.mp4 ../demo/overheard-demo.mp4
set -e
ffmpeg -loglevel error -y -i "$1" \
  -vf "scale=in_range=full:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset slow -crf "${CRF:-23}" -profile:v high -r 30 \
  -af "volume=5dB,alimiter=limit=0.84:attack=3:release=60:level=false" \
  -c:a aac -b:a 160k -ar 48000 -ac 2 \
  -movflags +faststart "$2"
ls -la "$2"
