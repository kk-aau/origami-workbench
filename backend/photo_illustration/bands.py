"""Offline narrow paper band detection with independent contour evidence."""


import re

import cv2 as cv

import numpy as np

from .fill import gaussian_filter1d, runs

def detect(bgr,m):
    h,w=m.shape; S=max(w,h)/800
    gray=cv.cvtColor(bgr,cv.COLOR_BGR2LAB).astype(np.float32)
    gray=cv.GaussianBlur(gray,(0,0),max(.6,S))
    off=np.arange(0,max(20,int(32*S)),dtype='float32')
    ans=[]
    for contour in cv.findContours(m,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0]:
        v=contour[:,0]
        if len(v)<max(60,200*S):continue
        v=gaussian_filter1d(v.astype(float),max(1,2.4*S),axis=0,mode='wrap')
        tangent=np.roll(v,-4,axis=0)-np.roll(v,4,axis=0)
        normal=np.c_[tangent[:,1],-tangent[:,0]]
        normal/=np.linalg.norm(normal,axis=1)[:,None]+1e-9
        def take(arr,sign):
            xy=v[:,None,:]+sign*normal[:,None,:]*off[None,:,None]
            return cv.remap(arr,xy[:,:,0].astype(np.float32),xy[:,:,1].astype(np.float32),cv.INTER_LINEAR)
        f=take(m.astype('float32'),1)
        if f[:,4].mean()<.5:normal*=-1;f=take(m.astype('float32'),1)
        z=take(gray,1)
        # Narrow dark chromatic strip, distinct from V3's wide achromatic bands.
        b=max(2,int(3*S))
        d=z[:,2*b:]-z[:,:-2*b]
        dl=d[:,:,0]; c=np.linalg.norm(d[:,:,1:],axis=2)
        k=np.arange(d.shape[1])+b
        q=gaussian_filter1d(np.clip(dl,0,40)*np.clip(c,0,20),2.6,axis=0,mode='wrap')
        good=(f[:,2*b:]>.97)&(f[:,:-2*b]>.97)&(k>=max(b+2,int(5*S)))&(k<=max(10,int(21*S)))
        q[~good]=0
        idx=np.argmax(q,axis=1)
        j=np.arange(len(v))
        contrast=dl[j,idx]; chroma=c[j,idx]; widths=k[idx]
        ok=(contrast>=16)&(chroma>=6)&(q[j,idx]>=90)
        ok=cv.morphologyEx(np.r_[ok[-10:],ok,ok[:10]].astype('uint8')[None,:],cv.MORPH_CLOSE,np.ones((1,9),np.uint8))[0,10:-10]>0
        for ix in runs(ok):
            if len(ix)<max(35, int(49*S)):continue
            ww=widths[ix].astype(float)
            fit=gaussian_filter1d(ww,4)
            if np.mean(np.abs(ww-fit)>4*S)>.22:continue
            if np.median(contrast[ix])<22 or np.median(chroma[ix])<7:continue
            a=v[ix]; inner=a+fit[:,None]*normal[ix]
            outer_lab=z[ix,np.maximum(2,idx[ix]//2+1)]
            tone=np.median(outer_lab,axis=0)
            col=cv.cvtColor(np.rint(tone)[None,None,:].astype('uint8'),cv.COLOR_LAB2BGR)[0,0]
            ans.append((a,inner,col,dict(n=len(ix),median_width=round(float(np.median(ww)),1),delta_l=round(float(np.median(contrast[ix])),1),delta_ab=round(float(np.median(chroma[ix])),1),bbox=np.rint([a.min(0),a.max(0)]).astype(int).tolist())))
    return ans

def image_case(data,s):
    w,h=map(int,re.search(r'viewBox="0 0 (\d+) (\d+)"',s).groups())
    im=cv.resize(data,(w,h),interpolation=cv.INTER_AREA)
    c=re.search(r'<path id="silhouette" d="([^"]+)"',s)[1]
    m=np.zeros((h,w),np.uint8)
    for p in c.split('Z'):
        xy=np.array(re.findall(r'(\d+) (\d+)',p),dtype=np.int32)
        if len(xy):cv.fillPoly(m,[xy],1)
    return im.astype(float)/255,m,s

def svg_trial(s,items):
    fill=[]
    for a,b,c,_ in items:
        v=cv.approxPolyDP(np.vstack([a,b[::-1]]).astype('float32'),1.1,True)[:,0]
        h='#'+''.join(f'{x:02x}' for x in c[::-1])
        fill.append(f'<path d="M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in v)+f'Z" fill="{h}"/>')
    if not fill:return s
    g='<g id="experimental-narrow-bands" clip-path="url(#body-mask)" opacity=".73">'+''.join(fill)+'</g>'
    return s.replace('<path id="silhouette"',g+'\n<path id="silhouette"')

def angles(u,v):
    return np.rad2deg(np.arctan2(u[...,0]*v[...,1]-u[...,1]*v[...,0],np.sum(u*v,axis=-1)))

def silhouette(m,b):
    H,W=m.shape
    out=[]
    for c in cv.findContours(m,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0]:
        v=gaussian_filter1d(c[:,0].astype(float),2,axis=0,mode='wrap')
        if len(v)<=2*b:continue
        t=angles(v-np.roll(v,b,axis=0),np.roll(v,-b,axis=0)-v)
        peak=np.flatnonzero((abs(t)>25)&(abs(t)>=np.maximum.reduce([abs(np.roll(t,j)) for j in range(-4,5)])))
        for i in peak:out.append((v[i],t[i]))
    return out

def evaluate(b,m,items):
    gray=cv.cvtColor(b,cv.COLOR_BGR2LAB)[:,:,0]
    src=cv.GaussianBlur(gray,(0,0),1.1)
    seg=cv.createLineSegmentDetector(cv.LSD_REFINE_STD).detect(src)[0]
    seg=[] if seg is None else seg.reshape(-1,2,2)
    H,W=m.shape
    dist=cv.distanceTransform(m,cv.DIST_L2,5)
    corners=silhouette(m,10)
    matches=[]
    for A,B,col,info in items:
        best=None
        for line in seg:
            a,z=line
            delta=z-a
            ll=float(np.linalg.norm(delta))
            if ll<42:continue
            u=delta/ll
            ht=(B-a)@u
            dd=np.linalg.norm(B-a-ht[:,None]*u,axis=1)
            same=(dd<=4)&(ht>=-3)&(ht<=ll+3)
            score=(same.sum(), ll)
            if same.mean()<.40:continue
            x=a+np.arange(-28,ll+28)[:,None]*u
            x=x.round().astype(int);x[:,0]=np.clip(x[:,0],0,W-1);x[:,1]=np.clip(x[:,1],0,H-1)
            corner_xyz=np.array([q for q,_ in corners],dtype=float).reshape(-1,2)
            vv=corner_xyz-a
            pos=vv@u
            side=np.linalg.norm(vv-pos[:,None]*u,axis=1)
            def nearest(end):
                choices=np.flatnonzero((abs(pos-end)<=18)&(side<=9))
                if not len(choices):return None
                return corner_xyz[min(choices,key=lambda t: abs(pos[t]-end)+side[t])].tolist()
            close=[nearest(0),nearest(ll)]
            on=dist[x[:,1],x[:,0]]
            actual=float(np.mean(on[(np.arange(len(x))-28>8)&(np.arange(len(x))-28<ll-8)]>1.45))

            r=np.arange(len(x))-28
            head=np.flatnonzero((r<=8)&(on<=1.45))
            tail=np.flatnonzero((r>=ll-8)&(on<=1.45))
            e0=head[-1] if len(head) else 0;e1=tail[0] if len(tail) else len(x)-1
            contact=[x[e0],x[e1]]
            near_corner=[min((np.linalg.norm(c-p) for p,_ in corners),default=1e9) for c in contact]
            ext=max(0,-r[e0])+max(0,r[e1]-ll)
            if not best or score>best[0]:
                best=score,dict(score=round(float(same.mean()),2),length=round(ll,1),line=line.round(1).tolist(),m_contacts=[len(head)>0,len(tail)>0],e=[c.tolist() for c in contact],ext=round(float(ext),1),corner=[round(q,1) for q in near_corner],fit_scale=round(float(ll/len(A)),2),close=close,interior=round(actual,2))
        matches.append(best[1] if best else None)
    return matches

def accept(q):
    return q and q['score']>=.60 and q['interior']>=.9 and all(x is not None for x in q['close']) and any(q['m_contacts']) and .55<=q['fit_scale']<=1.2

def polygon(b,m,item,q):
    A,B,col,info=item
    ends=np.array(q['close'],dtype=float)
    orient=np.linalg.norm(A[0]-ends[0])<np.linalg.norm(A[0]-ends[1])
    if not orient:ends=ends[::-1]
    pattern=np.array(q['line']); line=pattern if orient else pattern[::-1]
    contour=max(cv.findContours(m,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0],key=cv.contourArea)[:,0]
    raw=gaussian_filter1d(contour.astype(float),2,axis=0,mode='wrap')
    ii,jj=[int(np.linalg.norm(raw-c,axis=1).argmin()) for c in ends]
    n=len(raw)
    path1=np.arange(ii,ii+(jj-ii)%n+1)%n
    path2=np.arange(ii,ii-(ii-jj)%n-1,-1)%n
    steps=min((path1,path2),key=len)
    if not .55*len(A)<len(steps)<1.3*len(A):return None
    outer=raw[steps]
    # Fully contained near the original vector clip; one boundary is shared with the silhouette.
    e=outer[[0,-1]]
    # Align to the measured interior edge, but move smoothly onto silhouette contacts.
    mid=line[0]*.84+line[1]*.16
    tail=line[0]*.18+line[1]*.82
    u=np.linspace(0,1,50)[:,None]
    inside=(1-u)**3*e[0]+3*u*(1-u)**2*mid+3*u*u*(1-u)*tail+u**3*e[1]
    px=inside.round().astype(int)
    if np.mean(m[px[:,1],px[:,0]]>0)<.95:return None
    # Use a sampled photograph tone already estimated when detecting the band.
    return outer,inside,col,info


def append_paper_bands(photo, base_svg):
    a,m,s=image_case(photo,base_svg)
    b=np.rint(a*255).astype('uint8')
    items=detect(b,m)
    keep=[p for item,q in zip(items,evaluate(b,m,items))
          if accept(q) and (p:=polygon(b,m,item,q)) is not None]
    return svg_trial(s,keep)
