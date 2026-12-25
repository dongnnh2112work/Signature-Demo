import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
im=Image.open('public/led/star-s.webp').convert('RGBA'); print(im.size)
K=2
big=im.resize((im.width*K,im.height*K),Image.LANCZOS)
a=np.asarray(big).astype(float); r,g,b,al=[a[...,i] for i in range(4)]
solid=al>128
solid=nd.binary_fill_holes(solid)
lab,n=nd.label(solid); sz=nd.sum(solid,lab,range(1,n+1)); solid=lab==(1+np.argmax(sz))
gold=solid&(r>b+5)&(r>90)
gold=nd.binary_closing(gold,iterations=5)&solid
lab,n=nd.label(gold); sz=nd.sum(gold,lab,range(1,n+1)); order=np.argsort(sz)[::-1]
print(n,sz[order[:5]],al.min(),al.max())
masks=[solid]
H,W=solid.shape
# the S = biggest gold component containing area near centre, frame hole = interior
for k in order[:2]:
    m=lab==k+1
    ys,xs=np.where(m); print(xs.min()/K,xs.max()/K,ys.min()/K,ys.max()/K)
    masks.append(m)
def smooth(m,s): return nd.gaussian_filter(m.astype(float),s)>.5
frame=max(masks[1:],key=lambda m:np.ptp(np.where(m)[1])); S_=min(masks[1:],key=lambda m:np.ptp(np.where(m)[1]))
interior=nd.binary_fill_holes(frame)&~frame
lab,n=nd.label(interior|S_); c=lab[H//2,W//2]; interior=nd.binary_fill_holes(lab==c)
S2=nd.binary_closing(S_,iterations=4)
def edge(m,w):
    m=smooth(m,3); d=nd.distance_transform_edt(m)-nd.distance_transform_edt(~m)
    return np.clip(w/2+0.7-np.abs(d-w/2),0,1)
line=np.maximum.reduce([edge(solid,5),edge(interior,4)*.8,edge(S2,5)])
soft=nd.gaussian_filter(line,9)*1.6
body=nd.gaussian_filter(solid.astype(float),1.5)*.30          # faint dark glass so it reads on any background
alpha=np.clip(np.maximum(line*.85,soft*.45),0,1)
out=np.zeros((H,W,4))
lum=(0.3*r+.59*g+.11*b)/255
ghost=np.clip(lum,0,1)*solid*.20
A=np.clip(alpha+(1-alpha)*np.maximum(body,ghost),0,1)
col=np.array([255,226,160]); dark=np.array([10,24,84])
mix=np.clip((alpha+ghost)/(np.maximum(A,1e-3)),0,1)[...,None]
out[...,:3]=col*mix+dark*(1-mix); out[...,3]=A*255
Image.fromarray(out.clip(0,255).astype('uint8'),'RGBA').resize(im.size,Image.LANCZOS).save('public/led/star-s-outline.webp',quality=90,method=6)
