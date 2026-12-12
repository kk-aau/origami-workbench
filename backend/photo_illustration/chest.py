"""Offline photo -> layered SVG experiment; requires numpy, opencv-python. All processing is local."""
import html
from .two_sides import detect
from .foreground import experimental_mask, grid_kernel, has_grabcut_samples, restore_neutral_panels, studio_mask
from .foreground_probe import recover
import cv2 as c
import numpy as np

def biggest(mask, keep=1):
    n,l,stats,_=c.connectedComponentsWithStats(mask.astype('uint8'),8)
    return np.isin(l,1+np.argsort(stats[1:,4])[-keep:]) if n>1 else mask

def contours(mask, eps=1.25, minarea=0):
    polygons,_=c.findContours(mask.astype('uint8'),c.RETR_CCOMP,c.CHAIN_APPROX_SIMPLE)
    out=[]
    for q in polygons:
        if abs(c.contourArea(q))<minarea: continue
        u=c.approxPolyDP(q,eps,True).reshape(-1,2)
        if len(u)>=3: out.append('M'+'L'.join(f'{x} {y}' for x,y in u)+'Z')
    return ' '.join(out)

def ridge_split(src,lab,fg,foreground_model=None):
    """Conservative split of a same-paper color region only at a long, low-step ridge."""
    h,w=fg.shape; D=max(h,w)
    smooth=c.GaussianBlur(lab.astype('float32'),(0,0),3*D/800)
    # Ridge detector kernels are tuned to 800px; normalize detection, not render.
    scaled=c.resize(src,(round(w*800/D),round(h*800/D)),interpolation=c.INTER_AREA)
    scaledmask=c.resize(fg.astype('uint8'),(scaled.shape[1],scaled.shape[0]),interpolation=c.INTER_NEAREST)>0
    yy,xx=np.indices((h,w),dtype=np.float32)
    candidates=[]
    for energy,*xy,angle,support in detect(scaled,scaledmask):
        p,q=np.asarray(xy,dtype=float).reshape(2,2)*D/800
        direction=q-p; length=np.linalg.norm(direction)
        if length<D*.117 or energy<300: continue
        u=direction/length; v=np.array([-u[1],u[0]])
        section=p+np.linspace(.1,.9,36)[:,None]*direction
        med=[]
        for off in (-.015,.015):
            xy=np.rint(section+D*off*v).astype(int)
            sx=np.clip(xy[:,0],0,w-1); sy=np.clip(xy[:,1],0,h-1)
            if np.mean(fg[sy,sx])<.96: break
            med.append(smooth[sy,sx])
        if len(med)!=2: continue
        left,right=med
        # Exclude dark-to-gold material boundaries and broad lighting steps.
        if np.median(np.linalg.norm(left[:,1:]-right[:,1:],axis=1))>6: continue
        if np.median(np.abs(left[:,0]-right[:,0]))>9: continue
        material=np.median(np.concatenate([left,right])[:,1:],axis=0)
        spread=np.median(np.linalg.norm(np.concatenate([left,right])[:,1:]-material,axis=1))
        if spread>4.5: continue
        region=(np.linalg.norm(smooth[:,:,1:]-material,axis=2)<max(8.,2.6*spread))&fg
        region=c.morphologyEx(region.astype('uint8'),c.MORPH_CLOSE,np.ones((5,5),np.uint8)).astype(bool)&fg
        n,comp,stats,_=c.connectedComponentsWithStats(region.astype('uint8'))
        cx,cy=np.rint((p+q)*.5).astype(int)
        gid=comp[cy,cx]
        if gid==0: continue
        region=comp==gid
        if foreground_model and region.sum()>.82*fg.sum(): continue
        x=xx-p[0]; y=yy-p[1]
        along=x*u[0]+y*u[1]
        across=x*v[0]+y*v[1]
        slit=(np.abs(across)<2.4)&region
        if np.count_nonzero(slit)<length*.9: continue
        first=region&(across<0)
        second=region&~first
        if min(first.sum(),second.sum())<.13*region.sum() or min(first.sum(),second.sum())<D**2*.004: continue
        limits=along[slit]
        # Don't invent a long unsupported fold through another part of the same material.
        if np.percentile(limits,3)<-D*.075 or np.percentile(limits,97)>length+D*.075: continue
        l0=float(np.median(left[:,0])); l1=float(np.median(right[:,0]))
        candidates.append((energy,first,second,l0,l1,p,q,material))
        break
    if not candidates:return None
    _,first,second,l0,l1,p,q,material=candidates[0]
    # Observed side ordering, gently amplified for readability.
    middle=(l0+l1)*.5
    shift=max(5.,min(12.,abs(l0-l1)*.85))
    lo,hi=np.clip([middle-shift,middle+shift],0,255)
    values=[(hi if l0>=l1 else lo), (lo if l0>=l1 else hi)]
    faces=[]
    for reg,L in zip((first,second),values):
        rgb=c.cvtColor(np.uint8([[[L,*material]]]),c.COLOR_LAB2RGB)[0,0]
        color='#'+''.join(f'{j:02x}' for j in rgb)
        shape=contours(reg,max(2.0,D*.0045),D**2*.0015)
        if not shape:return None
        faces.append(f'<path fill="{color}" stroke="{color}" stroke-width="1.4" stroke-linejoin="round" d="{shape}"/>')
    return '<g id="ridge-planes" opacity=".77">'+chr(10).join(faces)+'</g>'

def render(src,title,size,max_colors,structure=False):
    photo=src
    h0,w0=src.shape[:2]
    if max(h0,w0)>size:
        src=c.resize(src,(max(1,round(w0*size/max(w0,h0))),max(1,round(h0*size/max(w0,h0)))),interpolation=c.INTER_AREA)
    h,w=src.shape[:2]
    if min(h,w)<9: raise ValueError('照片太窄，无法辨认纸面；请裁剪到折纸主体附近。')
    lab=c.cvtColor(src,c.COLOR_BGR2LAB)
    fg,method=experimental_mask(src,lab)
    if fg is None:
        ab=lab[:,:,1:].astype('float32')
        margin=max(3,min(w,h)//30)
        border=np.concatenate([ab[:margin].reshape(-1,2),ab[-margin:].reshape(-1,2),ab[:,:margin].reshape(-1,2),ab[:,-margin:].reshape(-1,2)])
        bg=np.median(border,axis=0)
        chroma=np.linalg.norm(ab-bg,axis=2)
        low=max(5.,float(np.percentile(np.linalg.norm(border-bg,axis=1),95))+2.)
        core=biggest(c.morphologyEx((chroma>low+2).astype('uint8'),c.MORPH_CLOSE,c.getStructuringElement(c.MORPH_ELLIPSE,(9,9)))>0)
        if core.sum()<0.005*w*h: raise ValueError('未找到与背景有足够对比的折纸主体，请裁剪照片或使用对比更清楚的背景。')
        kernel=c.getStructuringElement(c.MORPH_ELLIPSE,(19,19))
        near=c.dilate(core.astype('uint8'),kernel)>0
        dm=c.distanceTransform(core.astype('uint8'),c.DIST_L2,5)
        seed=np.full((h,w),c.GC_BGD,np.uint8)
        seed[near]=c.GC_PR_BGD
        seed[core]=c.GC_PR_FGD
        seed[(dm>3)&(chroma>low+4)]=c.GC_FGD
        if not has_grabcut_samples(seed):
            raise ValueError('主体或背景的可用像素太少，请保留折纸四周的背景。')
        c.grabCut(src,seed,None,np.zeros((1,65)),np.zeros((1,65)),2,c.GC_INIT_WITH_MASK)
        fg=biggest((seed==c.GC_FGD)|(seed==c.GC_PR_FGD))
        fg=c.morphologyEx(fg.astype('uint8'),c.MORPH_CLOSE,np.ones((5,5),np.uint8))>0
    if structure:
        studio = studio_mask(src, lab, fg)
        if studio is not None:
            fg, method = studio, 'studio'
            recovered = recover(src, fg)
            if recovered is not None:
                fg = recovered
    else:
        # Keep the evidence for an adjoining black/white face at a consistent
        # optical scale. The user's resolution still controls polygon extraction,
        # palette clustering, and the resulting drawing's level of detail.
        evidence_scale=min(1.,800/max(h0,w0))
        evidence_size=(max(1,round(w0*evidence_scale)),max(1,round(h0*evidence_scale)))
        if evidence_size==(w,h):
            fg=restore_neutral_panels(src,lab,fg)
        else:
            evidence=c.resize(photo,evidence_size,interpolation=c.INTER_AREA)
            coarse=c.resize(fg.astype('uint8'),evidence_size,interpolation=c.INTER_NEAREST)>0
            restored=restore_neutral_panels(evidence,c.cvtColor(evidence,c.COLOR_BGR2LAB),coarse)
            if restored is not coarse:
                additions=(restored&~coarse).astype('uint8')
                fg|=c.resize(additions,(w,h),interpolation=c.INTER_NEAREST)>0
    base=contours(fg,max(1.7,w*.0028),4)
    if not base: raise ValueError('未能识别完整的折纸轮廓，请保留主体四周的背景。')
    # Inpaint a narrow band outside the object so smoothing does not drag table tones onto paper.
    outside=(~fg)&(c.dilate(fg.astype('uint8'),np.ones((19,19),np.uint8))>0)
    work=c.inpaint(src,outside.astype('uint8'),4,c.INPAINT_TELEA)
    work=c.medianBlur(work,7)
    work=c.bilateralFilter(work,31,28,18)
    worklab=c.cvtColor(work,c.COLOR_BGR2LAB)
    feat=worklab[fg].astype('float32')
    feat[:,0]*=.67
    _,ll,cent=c.kmeans(feat,min(max_colors,len(feat)),None,(c.TERM_CRITERIA_EPS|c.TERM_CRITERIA_MAX_ITER,32,.075),2,c.KMEANS_PP_CENTERS)
    labels=np.zeros((h,w),np.uint8); labels[fg]=ll[:,0]+1
    # Drop tiny components by assigning their pixels to the nearest surviving region.
    keep=np.zeros_like(labels)
    for k in range(1,max_colors+1):
        zone=(labels==k).astype('uint8')
        n,cc,stats,_=c.connectedComponentsWithStats(zone,8)
        valid=np.flatnonzero(stats[1:,4]>=max(95,int(fg.sum()*.008)))+1
        keep[np.isin(cc,valid)]=k
    if np.any(keep):
        _,nearest=c.distanceTransformWithLabels((keep==0).astype('uint8'),c.DIST_L2,5,labelType=c.DIST_LABEL_PIXEL)
        lut=np.zeros(int(nearest.max())+1,np.uint8); lut[nearest[keep>0]]=keep[keep>0]
        labels=np.where(fg,lut[nearest],0).astype('uint8')
    colors={}
    for k in np.unique(labels[fg]):
        colors[int(k)]='#'+''.join(f'{j:02x}' for j in np.median(work[labels==k],axis=0).astype('uint8')[::-1])
    dominant=int(np.bincount(labels[fg]).argmax())
    head=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w0}" height="{h0}" viewBox="0 0 {w} {h}"><title>{html.escape(title)}</title>'
    faces=[f'<defs><clipPath id="body-mask"><path clip-rule="evenodd" d="{base}"/></clipPath></defs><g id="paper-faces" clip-path="url(#body-mask)" fill-rule="evenodd"><path fill="{colors[dominant]}" d="{base}"/>']
    for k in sorted(colors, key=lambda i:np.count_nonzero(labels==i),reverse=True):
        if k==dominant: continue
        path=contours(labels==k,max(2.5,w*.006),85)
        if path: faces.append(f'<path fill="{colors[k]}" stroke="{colors[k]}" stroke-width="2.6" stroke-linejoin="round" d="{path}"/>')
    if method=='studio':
        # Preserve small dark details bordered by strongly colored paper.
        # A short window tests the surround so an entire cast shadow does
        # not become line art.
        lf=lab[:,:,0].astype(np.float32)
        ab=lab[:,:,1:].astype(np.float32)-128
        chroma=np.linalg.norm(ab,axis=2)
        window=max(7,(int(max(h,w)*.027)|1))
        sat=((chroma>37)&(lf>125)&fg).astype(np.float32)
        around=c.blur(sat,(window,window))
        local=c.dilate(lf,grid_kernel(window))
        detail=fg&(lf<102)&(local-lf>88)&(around>.42)&(chroma<49)
        detail=c.morphologyEx(detail.astype(np.uint8),c.MORPH_CLOSE,grid_kernel(max(h,w)*.003))
        path=contours(detail,.85,10)
        if path: faces.append(f'<path id="dark-paper-detail" fill="#29231e" d="{path}"/>')
    split=ridge_split(src,lab,fg,method)
    if split: faces.append(split)
    faces.append('</g>')
    faces.append(f'<path id="silhouette" d="{base}" fill="none" stroke="#201b20" stroke-opacity=".58" stroke-width="{max(w,h)*.0024:.2f}" stroke-linejoin="round"/>')
    svg=head+chr(10)+chr(10).join(faces)+chr(10)+'</svg>'+chr(10)
    return svg
