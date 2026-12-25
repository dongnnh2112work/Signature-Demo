# Short cut: speed-ramps the charging part (source frames 240..3969) into ~11 s, with motion blur.
import subprocess,numpy as np,sys
W,H=3584,896;N=W*H*3//2
A,B=240,3965;OUT=660
def smooth(t):return t*t*(3-2*t)
# speed profile: 1x at the start, fast in the middle, 1x at the end
def prof(peak):
    v=np.ones(OUT);
    for i in range(OUT):
        s=i/60
        up=smooth(min(1,max(0,(s-2.2)/1.2)));dn=smooth(min(1,max(0,(OUT/60-.5-s)/1.0)))
        v[i]=1+(peak-1)*min(up,dn)
    return v
lo,hi=1,40
for _ in range(50):
    m=(lo+hi)/2
    if prof(m).sum()<B-A:lo=m
    else:hi=m
v=prof(lo);pos=A+np.concatenate([[0],np.cumsum(v)[:-1]])
print('peak speed %.1fx'%lo,flush=True)
start,end=30,5130
plan=[[n] for n in range(start,A)]
for p,s in zip(pos,v):
    k=max(1,min(5,int(round(s*.5))));a=int(p);plan.append([a+j for j in range(k)])
plan+=[[n] for n in range(int(pos[-1]+v[-1]),end+1)]
print('frames',len(plan),'sec',len(plan)/60,flush=True)
src=subprocess.Popen(['ffmpeg','-loglevel','error','-f','concat','-safe','0','-i','list.txt','-f','rawvideo','-pix_fmt','yuv420p','-'],stdout=subprocess.PIPE,bufsize=N*4)
col=['-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv']
dst=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','yuv420p','-s',f'{W}x{H}','-framerate','60','-i','-','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p',*col,'-movflags','+faststart','short.mp4'],stdin=subprocess.PIPE)
buf={};cur=0
for w in plan:
    while cur<w[-1]:
        cur+=1;d=src.stdout.read(N)
        assert len(d)==N,cur
        if cur>=w[0]:buf[cur]=np.frombuffer(d,np.uint8)
    for k in [k for k in buf if k<w[0]]:del buf[k]
    f=[buf[k] for k in w]
    dst.stdin.write(f[0].tobytes() if len(f)==1 else ((sum(x.astype(np.uint16) for x in f)+len(f)//2)//len(f)).astype(np.uint8).tobytes())
src.stdout.close();src.kill();dst.stdin.close();dst.wait();print('ok')
