#!/usr/bin/env bash
# Renders the full 85 s flow in 15 segments, 4 at a time, then the short cut. Needs the app on port 3123.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p seg; rm -f list.txt
seq 0 14 | xargs -P "${JOBS:-4}" -I{} bash -c 'i={}; n=$(printf %02d $i); node cap.js $((i*342+1)) $(((i+1)*342)) 3584 seg/$n.mp4 75000 > seg/$n.log'
for i in $(seq -w 0 14); do echo "file 'seg/$i.mp4'" >> list.txt; done
ffmpeg -loglevel error -y -f concat -safe 0 -i list.txt -c copy -movflags +faststart full.mp4
python3 cut.py
