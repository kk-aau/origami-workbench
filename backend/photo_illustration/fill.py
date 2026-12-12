"""Contour-aligned, inward visible rim proposals; not fold validation."""
import re
import numpy as np,cv2 as cv
def gaussian_filter1d(a,sigma,axis=-1,mode='reflect'):
    radius=int(4*sigma+.5)
    q=np.arange(-radius,radius+1)
    k=np.exp(-.5*(q/sigma)**2);k/=k.sum()
    def f(v):
        return np.convolve(np.pad(v,(radius,radius),mode='wrap' if mode=='wrap' else 'symmetric'),k,mode='valid')
    return np.apply_along_axis(f,axis,a)

def runs(a):
    n=len(a)
    for i in np.flatnonzero(a & ~np.roll(a,1)):
        j=i+1
        while j<i+n and a[j%n]:j+=1
        yield np.arange(i,j)%n

def add_rims(src,s):
    W,H=map(int,re.search(r'viewBox="0 0 (\d+) (\d+)"',s).groups())
    src=cv.resize(src,(W,H),interpolation=cv.INTER_AREA)
    mat=re.search(r'<path id="silhouette" d="([^"]*)"',s)
    poly=np.array(re.findall(r'(\d+) (\d+)',mat[1].split('Z')[0]),dtype=np.int32)
    fg=np.zeros((H,W),np.uint8);cv.fillPoly(fg,[poly],1)
    contour=max(cv.findContours(fg,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0],key=cv.contourArea)[:,0]
    D=max(W,H)
    xy=gaussian_filter1d(contour.astype(float),3,axis=0,mode='wrap')[::2]
    d=np.roll(xy,-4,axis=0)-np.roll(xy,4,axis=0)
    d/=np.linalg.norm(d,axis=1)[:,None]+1e-7
    normal=np.column_stack((d[:,1],-d[:,0]))
    lab=cv.cvtColor(src,cv.COLOR_BGR2LAB)
    lab=cv.GaussianBlur(lab.astype(np.float32),(0,0),2.4)
    offsets=np.arange(2,round(D*.042))
    # The original detector compares columns six samples apart.
    if len(offsets)<=6: return s
    def smp(ar,offset):
        pos=xy[:,None,:]+offset[None,:,None]*normal[:,None,:]
        return cv.remap(ar,pos[:,:,0].astype(np.float32),pos[:,:,1].astype(np.float32),cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
    f=smp(fg.astype(float),offsets)
    if f[:,3].mean()<.5:
        normal*=-1
        f=smp(fg.astype(float),offsets)
    a=smp(lab,offsets)
    # Inward increase in lightness detects broad dark edge bands; signed and not a color-specific threshold.
    step=a[:,6:,0]-a[:,:-6,0]
    delta_chroma=np.linalg.norm(a[:,6:,1:]-a[:,:-6,1:],axis=2)
    score=gaussian_filter1d(step-.45*delta_chroma,2.5,axis=0,mode='wrap')
    score[(f[:,6:]<.9)|(f[:,:-6]<.9)]=-20
    score[:,:4]=-20
    idx0=np.argmax(score,axis=1)
    idx=idx0.copy()
    # Coherent offsets against a local anchor, preventing jumps between unrelated edges.
    for _ in range(2):
        prev=gaussian_filter1d(idx.astype(float),3.0,mode='wrap')
        idx=np.argmax(score-.075*(np.arange(score.shape[1])[None,:]-prev[:,None])**2,axis=1)
    sc=score[np.arange(len(xy)),idx]
    off=gaussian_filter1d(offsets[idx]+3.,1.6,mode='wrap')
    paths=[]
    for inds in runs(sc>3.4):
        if len(inds)<23: continue
        edge=xy[inds]+off[inds,None]*normal[inds]
        if np.percentile(sc[inds],60)<4.4: continue
        if np.median(off[inds])<10: continue
        ids=idx[inds]+3
        j0=np.clip(ids-6,0,len(offsets)-1); j1=np.clip(ids+5,0,len(offsets)-1)
        outer=a[inds,j0]; inner=a[inds,j1]
        cdist=np.linalg.norm(outer[:,1:]-inner[:,1:],axis=1)
        ld=inner[:,0]-outer[:,0]
        med=np.median(ld)
        weber=med/max(np.median(outer[:,0])+10.,1)
        smooth=np.mean(np.abs(off[inds]-gaussian_filter1d(off[inds],5))<4.)
        # Support from a long physically plausible return band. No P/N, hue or absolute L gate.
        if len(inds)*2<D*.132 or np.median(off[inds])<D*.020: continue
        if weber<.26 or np.median(cdist)>4 or smooth<.89: continue
        if np.mean(ld>5)<.81: continue
        rim_pos=np.maximum(5,np.rint(ids*.50).astype(int))
        rim_lab=np.median(a[inds,rim_pos],axis=0)
        rim_bgr=cv.cvtColor(np.rint(rim_lab).astype('uint8').reshape(1,1,3),cv.COLOR_LAB2BGR)[0,0]
        fill='#' + ''.join(f'{i:02x}' for i in rim_bgr[::-1])
        # Taper toward silhouette so incomplete detections don't leave perpendicular hard cuts.
        nn=len(inds)
        fade=np.minimum(1,np.minimum(np.arange(nn),np.arange(nn)[::-1])/min(11,nn//4))
        # Model inflection with a simplified curved boundary instead of a stroke floating over a face.
        inner=xy[inds]+(fade*gaussian_filter1d(off[inds],2.8))[:,None]*normal[inds]
        outer=xy[inds]-normal[inds]*4
        q=np.vstack([outer,inner[::-1]])
        q=cv.approxPolyDP(q.astype(np.float32),1.55,True).reshape(-1,2)
        if len(q)<4: continue
        paths.append(f'<path fill="{fill}" d="M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in q)+'Z"/>')
    g='<g id="tonal-rim-faces" clip-path="url(#body-mask)" opacity=".78">'+'\n'.join(paths)+'</g>'
    return s.replace('<path id="silhouette"',g+'\n<path id="silhouette"')
