"""air_s.png + air_b.png (optional) -> v4 pictures: natural local contrast and today's green hybrid pitch."""
import sys, os, numpy as np, cv2
OUT='v4/public/img/'; PH='v4/photo/'; os.makedirs(OUT,exist_ok=True); os.makedirs(PH,exist_ok=True)
s=cv2.imread('air_s.png'); 
if os.path.exists('air_b.png'): s=cv2.addWeighted(cv2.imread('air_b.png'),.65,s,.35,0)
def hdr(im,clip=1.6,vib=.22,mix=.55):
    lab=cv2.cvtColor(im,cv2.COLOR_BGR2LAB); L=lab[...,0]
    C=cv2.createCLAHE(clip,(8,6)).apply(L); L2=cv2.addWeighted(C,mix,L,1-mix,0).astype(np.float32)/255
    L2=np.where(L2<.35,L2+(.35-L2)*L2*.55,L2); lab[...,0]=np.clip(L2*255,0,255)
    f=lab.astype(np.float32); ab=f[...,1:]-128; ch=np.hypot(ab[...,0],ab[...,1])[...,None]
    f[...,1:]=128+ab*(1+vib*np.clip(1-ch/75,0,1)); o=cv2.cvtColor(np.clip(f,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR)
    return cv2.addWeighted(o,1.35,cv2.GaussianBlur(o,(0,0),1.6),-.35,0)
a=hdr(s)
# the pitch: goal line corners in 1280x720 units, clockwise from the far left
q=np.float32([[413,311],[762,232],[951,315],[542,443]])*4
flat=np.float32([[0,0],[105,0],[105,68],[0,68]]); M=cv2.getPerspectiveTransform(q,flat)
h,w=a.shape[:2]; yy,xx=np.mgrid[0:h,0:w].astype(np.float32); d=M[2,0]*xx+M[2,1]*yy+M[2,2]; u=(M[0,0]*xx+M[0,1]*yy+M[0,2])/d
hsv=cv2.cvtColor(s,cv2.COLOR_BGR2HSV); big=np.zeros((h,w),np.uint8); c=q.mean(0); cv2.fillConvexPoly(big,((q-c)*1.075+c).astype(np.int32),255)
g=((hsv[...,0]>17)&(hsv[...,0]<60)&(hsv[...,1]>60)&(hsv[...,2]<150)&(big>0)).astype(np.uint8)*255
g=cv2.morphologyEx(g,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); m=(cv2.GaussianBlur(g,(0,0),1.8).astype(np.float32)/255)[...,None]
lum=cv2.cvtColor(s,cv2.COLOR_BGR2GRAY).astype(np.float32)/255; base=cv2.GaussianBlur(lum,(0,0),40); sh=cv2.GaussianBlur(lum,(0,0),3)
light=np.clip(.62+.38*sh/np.maximum(base,.05),.45,1.1)+np.clip(lum-sh,-.03,.03)*1.6
st=np.tanh(np.sin(u*np.pi/5.83)*6)*.055; rng=np.random.default_rng(1); n=cv2.GaussianBlur(rng.normal(0,1,(h,w)).astype(np.float32),(0,0),1.1)*.045
k=(light*(1+st)+n)[...,None]; grass=np.clip(np.float32([40,106,70])*k,0,255)
lines=np.clip((lum-sh-.05)*9,0,1)[...,None]*(big>0)[...,None]; grass=grass*(1-lines)+np.float32([225,238,232])*lines
a=np.clip(a*(1-m)+grass*m,0,255).astype(np.uint8)
cv2.imwrite('air_final.png',a); W=[cv2.IMWRITE_WEBP_QUALITY]
cv2.imwrite(OUT+'air.webp',cv2.resize(a,(2560,1440),interpolation=cv2.INTER_AREA),W+[80]); cv2.imwrite(PH+'air-s.webp',cv2.resize(a,(320,180),interpolation=cv2.INTER_AREA),W+[60])
for j in range(2):
    for i in range(4): cv2.imwrite(f'{OUT}air-{i}{j}.webp',a[j*1440:(j+1)*1440,i*1280:(i+1)*1280],W+[78])
for n in ('front','right','back','left','up','down'):
    f=f'big_{n}.png' if os.path.exists(f'big_{n}.png') else f'small_{n}.png'
    if os.path.exists(f):
        x=cv2.resize(cv2.imread(f),(2800,2800),interpolation=cv2.INTER_AREA); cv2.imwrite(OUT+n+'.webp',x,W+[78])
os.system(f'ls -la {OUT}')
