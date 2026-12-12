"""Offline SVG color refinement and conservative narrow-boundary recovery.
Requires original photo, matching V4 SVG, and a transparent V4 render at the same viewBox.
No reference points read. Marked lines are used only by the separate QA script.
"""
import re
import cv2 as cv
import numpy as np

def ramp(x,l,h):
    q=np.clip((x-l)/(h-l),0,1)
    return q*q*(3-2*q)

def fill_color(token,amount):
    rgb=np.array(list(bytes.fromhex(token[1:])),np.float32).reshape(1,1,3)/255
    lab=cv.cvtColor(rgb,cv.COLOR_RGB2Lab)
    l,a,b=lab[0,0]
    neutral=ramp(l,46,64)*(1-ramp(l,87,97))*(1-ramp(abs(a),7,23))*(1-ramp(b,20,32))*ramp(b,0,7)
    warm=ramp(l,20,32)*(1-ramp(l,55,69))*ramp(a,11,24)*ramp(b,8,16)*(1-ramp(b,26,34))
    lift=(12*neutral+5*warm)*amount
    if lift<.35:return token
    lab[0,0,0]=l+lift
    src=np.rint(cv.cvtColor(lab,cv.COLOR_Lab2RGB)[0,0]*255).astype(np.uint8)
    return '#'+bytes(src).hex()

def width_to_1000(im):
    h,w=im.shape[:2]; size=np.array([w,h])*1000/max(w,h)
    return cv.resize(im,tuple(np.maximum(1,np.rint(size).astype(int))),interpolation=cv.INTER_AREA if max(w,h)>=1000 else cv.INTER_CUBIC)

def remap(a,q):
    q=q.astype(np.float32)
    return cv.remap(a,q[...,0],q[...,1],cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)

def detect(photo,rendered):
    g=cv.cvtColor(photo,cv.COLOR_BGR2GRAY).astype(np.float32)
    mask=rendered[:,:,3]>127
    dt=cv.distanceTransform(np.pad(mask.astype(np.uint8),1),cv.DIST_L2,5)[1:-1,1:-1]
    sg=cv.cvtColor(rendered,cv.COLOR_BGRA2GRAY).astype(np.float32)
    lab=cv.cvtColor(photo,cv.COLOR_BGR2LAB).astype(np.float32)
    lsd=cv.createLineSegmentDetector(cv.LSD_REFINE_ADV)
    found=[]
    for scale in (1.4,2.,3.):
        lines,_,_,nfa=lsd.detect(cv.GaussianBlur(g.astype(np.uint8),(0,0),scale))
        if lines is None:continue
        for e,s in zip(lines.reshape(-1,2,2),nfa.ravel()):
            v=e[1]-e[0]; length=np.linalg.norm(v)
            if length<29 or length>145 or s<20:continue
            n=np.array([-v[1],v[0]])/length
            p=np.linspace(*e,31)
            if np.percentile(remap(dt,p[:,None]),10)<13:continue
            offs=np.arange(-17,18)
            z=remap(g,p[:,None,:]+offs[None,:,None]*n)
            z=cv.GaussianBlur(z,(5,1),.9)
            z=z-z.mean(1,keepdims=True)
            med=np.median(z,axis=0)
            pos=9+int(np.argmin(med[9:26]))
            if not 11<=pos<=23:continue
            if pos+11>z.shape[1]:continue
            a=z[:,pos-10:pos-6].mean(1); b=z[:,pos+7:pos+11].mean(1); mid=z[:,pos-1:pos+2].mean(1)
            if len(a)!=31 or pos+11>z.shape[1]:continue
            strength=np.minimum(a-mid,b-mid)
            if np.median(strength)<15 or (strength>=8).mean()<.75:continue
            p=p+offs[pos]*n
            if np.percentile(remap(dt,p[:,None]),10)<13:continue
            q=p[:,None,:]+np.array([-9,-8,8,9])[None,:,None]*n
            labvals=remap(lab,q)
            change=np.linalg.norm(labvals[:,:2,1:].mean(1)-labvals[:,2:,1:].mean(1),axis=1)
            if np.median(change)>15:continue
            # Suppress a redundant stroke over a boundary already encoded in the SVG.
            vals=remap(sg,p[:,None,:]+np.arange(-6,7)[None,:,None]*n)
            if (np.ptp(vals,axis=1)>=13).mean()>.33:continue
            rgb=np.median(remap(photo.astype(np.float32),p[:,None,:]),axis=(0,1))[::-1]
            found.append(dict(p=p[[1,-2]].tolist(), strength=float(np.median(strength)*length),
                              color='#'+bytes(np.round(rgb*.88).astype(np.uint8)).hex(),scale=scale))
    final=[]
    for f in sorted(found,key=lambda f:-f['strength']):
        p=np.linspace(*f['p'],21)
        # Distinct smoothing scales must agree on overlapping positions, not extend weak ends.
        def agrees(v):
            q=np.linspace(*v['p'],28)
            delta=np.linalg.norm(p[:,None]-q,axis=2)
            va=p[-1]-p[0]; vb=q[-1]-q[0]
            cosine=abs(va@vb)/(np.linalg.norm(va)*np.linalg.norm(vb))
            return cosine>=.965 and (delta.min(1)<5).mean()>=.5
        if not any(v['scale']!=f['scale'] and agrees(v) for v in found):continue
        if any(agrees(v) for v in final):continue
        final.append(f)
    return final

def apply(photo,svg,rendered,brightness):
    if brightness:
        svg=re.sub(r'(\b(?:fill|stroke|stop-color)=")(#[\da-fA-F]{6})(")',lambda m:m[1]+fill_color(m[2],brightness)+m[3],svg)
    if rendered is None:
        return svg
    src=width_to_1000(photo)
    v4=cv.resize(rendered,(src.shape[1],src.shape[0]),interpolation=cv.INTER_AREA)
    fresh=detect(src,v4)
    if fresh:
        _,_,w,h=map(float,re.search(r'viewBox="([^"]+)"',svg)[1].split())
        k=np.array([w/src.shape[1],h/src.shape[0]])
        lines=[]
        for f in fresh:
            a,b=np.array(f['p'])*k
            coord=lambda q:' '.join(f'{x:.2f}' for x in q)
            lines.append(f'<path d="M {coord(a)} L {coord(b)}" stroke="{f["color"]}" stroke-width="{max(w,h)*.00265:.2f}" stroke-linecap="round" opacity=".72"/>')
        svg=svg.replace('</svg>','<g id="detected-paper-edges" clip-path="url(#body-mask)" fill="none">'+''.join(lines)+'</g>\n</svg>')
    return svg
