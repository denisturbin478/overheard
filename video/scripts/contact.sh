#!/bin/sh
# Contact sheet from a finished video: sh scripts/contact.sh ../demo/overheard-demo.mp4 out/sheet.png 2.9 7.2 ...
set -e
video="$1"; out="$2"; shift 2
dir=$(mktemp -d)
i=0
for t in "$@"; do
  i=$((i + 1))
  ffmpeg -loglevel error -y -ss "$t" -i "$video" -frames:v 1 -vf scale=1280:-1 "$dir/$(printf %02d $i).jpg"
done
python3 "$(dirname "$0")/sheet.py" "$out" 3 640 "$dir"/*.jpg
rm -rf "$dir"
