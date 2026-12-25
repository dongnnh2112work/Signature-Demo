cd "$(dirname "$0")"; S=.
A='{"start":{"wish_wall":true,"wish_burst":true,"wish_backup":true},"settle":3,"cuts":[[1,{}],[8.5,{"key_moment":true},"[data-km-phase=fly]"]]}'
F='{"start":{"wish_backup":true},"settle":2,"cuts":[[2,{}],[5,{"wish_wall":true},"[data-led-stage=energy]"],[3.5,{},"[data-energy^=\"0.4\"]"],[3,{},"[data-energy^=\"0.8\"]"],[7.5,{},"[data-energy^=\"1\"]"]]}'
for r in vortex beams gold; do node $S/cap.js $S/c-$r $r 24 "$A" & done
node $S/cap.js $S/c-flow gold 24 "$F" &
wait
for r in vortex beams gold flow; do ffmpeg -loglevel error -y -framerate 24 -i $S/c-$r/%05d.jpg -c:v libx264 -crf 19 -preset fast -pix_fmt yuv420p -movflags +faststart $S/m-$r.mp4; done; ls -la $S/m-*.mp4
