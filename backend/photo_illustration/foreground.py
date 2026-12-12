"""Supplemental border-trained foreground cues in front of the V3 fallback."""
import numpy as np
import cv2 as cv

def biggest(a):
    a=a.astype(np.uint8)
    n,labels,stats,_=cv.connectedComponentsWithStats(a)
    return labels==(1+np.argmax(stats[1:,cv.CC_STAT_AREA])) if n>1 else np.zeros_like(a,dtype=bool)

def grid_kernel(n):
    n=max(3,int(n)|1)
    return cv.getStructuringElement(cv.MORPH_ELLIPSE,(n,n))

def has_grabcut_samples(seed):
    # OpenCV initializes each colour model by clustering at least five pixels.
    foreground = np.count_nonzero((seed == cv.GC_FGD) | (seed == cv.GC_PR_FGD))
    return min(foreground, seed.size - foreground) >= 5

def experimental_mask(src,lab):
    h,w=src.shape[:2]; D=max(h,w); pad=max(4,min(h,w)//26)
    border=np.ones((h,w),bool);border[pad:-pad,pad:-pad]=0
    flab=lab.astype(np.float32); ab=flab[:,:,1:]-128; L=flab[:,:,0]
    C=np.linalg.norm(ab,axis=2)
    lq=np.percentile(L[border],[5,50,95,99])
    cq=np.percentile(C[border],[10,50,90])
    if cq[0]>12:
        # A cast shadow on a chromatic background is normally a darker point
        # on the same color ray. Model rays using normalized camera color.
        rgb=src.astype(np.float32)+1
        u=rgb/rgb.sum(axis=2,keepdims=True)
        proto=np.median(u[border],axis=0)
        diss=np.linalg.norm(u-proto,axis=2)
        aq=np.percentile(diss[border],[85,95,99])
        if aq[1]>.115: return None,None
        hue=np.median(ab[border],axis=0)
        dist_ab=np.linalg.norm(ab-hue,axis=2)
        direction=(ab@hue)/np.maximum(C*np.linalg.norm(hue),1)
        same_hue_dark=(direction>.91)&(C>cq[1]*.60)&(L<lq[1]+1)
        weak=np.maximum(.071,aq[1]+.014)
        strong=np.maximum(.104,aq[2]+.013)
        hard=(diss>strong)&((L>lq[0]-9)|(C<cq[1]*.75))
        allowed=(diss>weak)&((L>lq[0]-11)|(L>lq[0]-20)&(dist_ab>16))
        hard &= ~same_hue_dark
        allowed &= ~same_hue_dark
        name='chromatic-border'
    elif cq[2]<9 and lq[2]<130 and lq[3]<lq[2]+24:
        # A light object and its background need not differ in color at all.
        # Dark shadows cannot become detections in this one-sided mode.
        hard=L>max(lq[3]+30,lq[2]+38)
        allowed=L>max(lq[2]+12,lq[3]+7)
        name='lightness-border'
    else:
        return None,None
    hard[border]=False; allowed[border]=False
    if np.mean(hard)<.035:
        return None,None
    high=biggest(cv.morphologyEx(hard.astype('uint8'),cv.MORPH_CLOSE,grid_kernel(D*.010)))
    if np.mean(high)<.032:return None,None
    grown=biggest(allowed | high)
    if np.count_nonzero(high&grown)<np.count_nonzero(high)*.89:return None,None
    # Use threshold mask as an editable foreground proposal, not a guarantee.
    # A two-pixel local expansion is available to GrabCut but distant background
    # (and attached conservative shadow candidates) is hard excluded.
    g=cv.morphologyEx(grown.astype('uint8'),cv.MORPH_CLOSE,grid_kernel(D*.006))>0
    near=cv.dilate(g.astype('uint8'),grid_kernel(D*.008))>0
    if name=='chromatic-border': near&=~same_hue_dark
    sure=cv.erode(high.astype('uint8'),grid_kernel(D*.012))>0
    seed=np.full((h,w),cv.GC_BGD,np.uint8)
    seed[near]=cv.GC_PR_BGD;seed[g]=cv.GC_PR_FGD;seed[sure]=cv.GC_FGD
    if np.count_nonzero(sure)>.018*h*w and has_grabcut_samples(seed):
        cv.grabCut(src,seed,None,np.zeros((1,65)),np.zeros((1,65)),2,cv.GC_INIT_WITH_MASK)
        new=biggest((seed==cv.GC_FGD)|(seed==cv.GC_PR_FGD))
        if np.sum(new)>=.8*np.sum(g):g=new
    g=cv.morphologyEx(g.astype('uint8'),cv.MORPH_CLOSE,grid_kernel(D*.006))>0
    if name=='lightness-border':
        _,bg_labels,stat,_=cv.connectedComponentsWithStats((~g).astype(np.uint8))
        # Fill tiny holes only when they are wholly enclosed by light paper.
        for ix in range(1,len(stat)):
            if stat[ix,4] < .004*g.sum() and not np.any(bg_labels[border]==ix):
                g[bg_labels==ix]=True
    return g,name


def restore_neutral_panels(src, lab, original):
    """Recover black or white paper joined to the chromatic subject on a neutral backdrop."""
    h, w = original.shape
    band = max(2, w // 24)
    left = np.median(lab[:, :band], axis=1).astype(np.float32)
    right = np.median(lab[:, -band:], axis=1).astype(np.float32)
    samples = np.concatenate((left, right))
    if np.percentile(np.linalg.norm(samples[:, 1:] - 128, axis=1), 90) > 16:
        return original
    # The background may brighten down the page and may also vary from left to right.
    x = np.linspace(0, 1, w, dtype=np.float32)[None, :, None]
    difference = lab.astype(np.float32) - ((1-x)*left[:, None] + x*right[:, None])
    chroma = np.linalg.norm(difference[:, :, 1:], axis=2)
    light = difference[:, :, 0]
    original_area = int(original.sum())
    if not original_area or np.mean(chroma[original] > 14) < .35:
        return original

    # Only propose faces bounded by observed edges touching the original subject.
    scale = max(h, w) / 800
    smooth = cv.GaussianBlur(lab, (0, 0), max(.7, 1.25*scale))
    edges = cv.Canny(smooth, 16, 40, L2gradient=True)
    kernel = grid_kernel(2 * max(1, round(2*scale)) + 1)
    closed = cv.morphologyEx(edges, cv.MORPH_CLOSE, kernel)
    outlines = cv.findContours(closed, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)[0]
    near_subject = cv.dilate(original.astype(np.uint8), kernel) > 0
    proposal = original.copy()
    for outline in outlines:
        area = cv.contourArea(outline)
        if area < .002*h*w:
            continue
        bx, by, bw, bh = cv.boundingRect(outline)
        if bx == 0 or by == 0 or bx+bw == w or by+bh == h:
            continue
        # Limit per-contour work to its own bounding rectangle.
        shape = np.zeros((bh, bw), np.uint8)
        cv.drawContours(shape, [outline], 0, 1, -1, offset=(-bx, -by))
        region = np.s_[by:by+bh, bx:bx+bw]
        if np.count_nonzero(shape & near_subject[region]) > min(.04*area, .02*original_area):
            proposal[region] |= shape.astype(bool)
    addition = proposal & ~original
    count = int(addition.sum())
    if count < max(.006*h*w, .08*original_area):
        return original
    neutral = addition & (chroma < 22)
    bright = neutral & (light > 10)
    dark = neutral & (light < -24)
    if max(bright.sum(), dark.sum()) < .4*count:
        return original

    # In a light-paper region, very dark substrate-coloured pixels along its
    # exterior are often cast shadows. The measured distribution separates
    # ordinary shaded white faces from that deeper shadow. For dark paper,
    # discard only the weaker, background-like penumbra.
    if bright.sum() > dark.sum():
        cutoff = 255.
        if dark.sum() > .03*count:
            drops = np.clip(-light[dark], 0, 255).astype(np.uint8)
            cutoff = max(35., cv.threshold(drops, 0, 255, cv.THRESH_BINARY+cv.THRESH_OTSU)[0])
        shadow = (light < -cutoff) & (chroma < 9)
    else:
        cutoff = np.percentile(light[dark], 70) * .87
        shadow = (light < 0) & (light > cutoff) & (chroma < 14)
    # Flood from a synthetic border so internal dark/white markings are kept.
    reachable = np.pad((~proposal | (addition & shadow)).astype(np.uint8), 1, constant_values=1)
    cv.floodFill(reachable, None, (0, 0), 2)
    trimmed = proposal & (reachable[1:-1, 1:-1] != 2)
    trim = trimmed.astype(np.uint8)
    seed = np.full((h, w), cv.GC_BGD, np.uint8)
    seed[cv.dilate(trim, kernel) > 0] = cv.GC_PR_BGD
    seed[trimmed] = cv.GC_PR_FGD
    seed[cv.erode(trim, kernel) > 0] = cv.GC_FGD
    if not has_grabcut_samples(seed):
        return original
    cv.grabCut(src, seed, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv.GC_INIT_WITH_MASK)
    return original | (seed == cv.GC_FGD) | (seed == cv.GC_PR_FGD)

def studio_mask(src,lab,base):
    """Recover low-chroma panels and separate subjects on smooth studio backgrounds."""
    h,w=src.shape[:2]; D=max(h,w); p=max(8,min(h,w)//22)
    f=lab.astype(np.float32)
    # Estimate the light field from both side strips without sampling the subject.
    left=np.median(f[:,:p],axis=1)
    right=np.median(f[:,-p:],axis=1)
    s=max(2,D*.019)
    left=cv.GaussianBlur(left[:,None,:],(1,0),sigmaX=s,sigmaY=s).reshape(h,3)
    right=cv.GaussianBlur(right[:,None,:],(1,0),sigmaX=s,sigmaY=s).reshape(h,3)
    t=np.linspace(0,1,w,dtype=np.float32)[None,:,None]
    bg=left[:,None,:]*(1-t)+right[:,None,:]*t
    de=f-bg
    C=np.linalg.norm(de[:,:,1:],axis=2); L=de[:,:,0]
    rim=np.ones((h,w),bool); rim[p:-p,p:-p]=False
    if np.percentile(C[rim],96)>8 or np.percentile(np.abs(L[rim]),96)>19:
        return None
    cc=max(10,np.percentile(C[rim],98)+5)
    ll=max(20,np.percentile(np.abs(L[rim]),98)+12)
    color=(C>cc)&((L>-48)|(C>cc*2.7))
    bright=L>ll
    dark=(L<-76)
    hard=(color | bright | dark)&~rim
    if np.count_nonzero(color&~rim)<.025*h*w:
        return None
    heavy=cv.morphologyEx(hard.astype(np.uint8),cv.MORPH_CLOSE,grid_kernel(D*.009))
    n,labels,stats,_=cv.connectedComponentsWithStats(heavy)
    support=np.zeros((h,w),bool)
    colwide=cv.dilate(color.astype(np.uint8),grid_kernel(D*.045))>0
    for i in range(1,n):
        if stats[i,4]<.0025*h*w: continue
        z=labels==i
        if np.count_nonzero(z&colwide)>.004*h*w:
            support|=z
    if support.sum()<.04*h*w: return None
    # Smooth shadows only enter the uncertain belt. Hard foreground uses the
    # interiors of evidence-backed components; background remains outside.
    near=cv.dilate(support.astype(np.uint8),grid_kernel(D*.043))>0
    seed=np.full((h,w),cv.GC_BGD,np.uint8)
    seed[near&~rim]=cv.GC_PR_BGD
    seed[support]=cv.GC_PR_FGD
    sure=(cv.erode(support.astype(np.uint8),grid_kernel(D*.010))>0)&hard
    seed[sure]=cv.GC_FGD
    if not has_grabcut_samples(seed):
        return None
    cv.grabCut(src,seed,None,np.zeros((1,65)),np.zeros((1,65)),3,cv.GC_INIT_WITH_MASK)
    fg=(seed==cv.GC_FGD)|(seed==cv.GC_PR_FGD)
    fg=cv.morphologyEx(fg.astype(np.uint8),cv.MORPH_CLOSE,grid_kernel(D*.009))
    n,labels,stats,_=cv.connectedComponentsWithStats(fg)
    good=[i for i in range(1,n) if stats[i,4]>.0025*h*w and np.any(sure&(labels==i))]
    if not good: return None
    g=np.isin(labels,good)
    # Neutral interior panels can resemble the gray backdrop. Only restore
    # bounded holes; do not bridge distinct objects across the table.
    n,holes,hs,_=cv.connectedComponentsWithStats((~g).astype(np.uint8))
    for i in range(1,n):
        x,y,ww,hh,a=hs[i]
        if x==0 or y==0 or x+ww==w or y+hh==h or a>g.sum()*.13: continue
        z=holes==i
        shoulder=(cv.dilate(z.astype(np.uint8),grid_kernel(D*.023))>0)&g
        if shoulder.any() and (a < .002*g.sum() or np.mean(bright[shoulder])>.37):
            g[z]=True
    # Use closed, locally sharp contours to recover neutral areas that
    # a background color comparison cannot distinguish. Demand evidence
    # from the existing mask, so a disconnected background contour is ignored.
    ell=cv.GaussianBlur(lab[:,:,0],(5,5),.95*D/800)
    edge=cv.Canny(ell,22,55)
    walls=cv.morphologyEx(edge,cv.MORPH_CLOSE,grid_kernel(D*.014))
    walls=cv.dilate(walls,grid_kernel(3))
    n,cells,cs,_=cv.connectedComponentsWithStats((walls==0).astype(np.uint8))
    anchor=cv.dilate(g.astype(np.uint8),grid_kernel(D*.035))>0
    bounded=np.zeros((h,w),bool)
    for i in range(1,n):
        x,y,ww,hh,a=cs[i]
        if x==0 or y==0 or x+ww==w or y+hh==h or a<.00026*h*w or a>.26*h*w: continue
        if ww<6 or hh<6: continue
        z=cells==i
        if np.mean(anchor[z])>=.18 and (np.any(g&z) or np.mean((L[z]>-30)&(C[z]<cc*1.5))>.77):
            bounded|=z
    if bounded.any():
        add=cv.dilate(bounded.astype(np.uint8),grid_kernel(D*.006))>0
        g|=add
        g=cv.morphologyEx(g.astype(np.uint8),cv.MORPH_CLOSE,grid_kernel(D*.010))>0
    # A real opening has a visible rim. Remove internal alpha holes
    # caused by thresholding only when that rim is not backed by edges.
    edge_near=cv.dilate(edge,grid_kernel(D*.010))>0
    n,holes,hs,_=cv.connectedComponentsWithStats((~g).astype(np.uint8))
    for i in range(1,n):
        x,y,ww,hh,a=hs[i]
        if x==0 or y==0 or x+ww==w or y+hh==h or a>.16*g.sum(): continue
        z=holes==i
        boundary=z&~(cv.erode(z.astype(np.uint8),grid_kernel(3))>0)
        if boundary.any() and (np.mean(edge_near[boundary])<.76 or (np.median(np.linalg.norm(de[z],axis=1))>16 and np.median(f[:,:,0][z])>125)):
            g[z]=True
    if base is not None:
        gain=g&~base
        if np.sum(g&base)<.92*base.sum() or np.sum(gain&(bright|dark))<.063*base.sum():
            return None
        # Studio recovery is only for scenes with a sizable near-neutral
        # area outside the old foreground, not a fully colored object.
        if np.sum(gain&(C<cc*1.45)&(bright|dark))<.043*base.sum():
            return None
    return g
