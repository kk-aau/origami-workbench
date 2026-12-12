import cv2 as c
import numpy as n
def detect(src,mask):
    g=c.cvtColor(src,c.COLOR_BGR2LAB)[:,:,0].astype('float32')
    g=c.GaussianBlur(g,(0,0),1.6)
    d=c.distanceTransform(mask.astype('uint8'),c.DIST_L2,5)
    strikes=[]
    for ang in n.arange(0,180,10):
        t=n.deg2rad(ang)
        # box integration along ridge direction, cross-band narrow vs wider, signed polarity retained
        def kline(shift=0):
            k=n.zeros((27,27),n.float32)
            def p(v):return tuple(n.rint([13+v*n.cos(t)-shift*n.sin(t),13+v*n.sin(t)+shift*n.cos(t)]).astype(int))
            c.line(k,p(-7),p(7),1,1); return k/k.sum()
        mid=c.filter2D(g,-1,kline()); left=c.filter2D(g,-1,kline(5)); right=c.filter2D(g,-1,kline(-5))
        r=n.where(mid>.5*(left+right),n.maximum(0,n.minimum(mid-left,mid-right)),n.minimum(0,n.maximum(mid-left,mid-right)))
        r[d<8]=0
        for sign in (-1,1):
            band=(r*sign>2.5).astype('uint8')*255
            lines=c.HoughLinesP(band,1,n.pi/180,30,minLineLength=54,maxLineGap=12)
            if lines is None: continue
            for x,y,u,v in lines.reshape(-1,4):
                L=n.hypot(u-x,v-y)
                if abs(((n.rad2deg(n.arctan2(v-y,u-x))-ang+90)%180)-90)>12: continue
                ix=n.rint(n.linspace(x,u,36)).astype(int);iy=n.rint(n.linspace(y,v,36)).astype(int)
                rr=r[iy,ix]*sign
                support=(rr>1.8).mean()
                if support<.77:continue
                strikes.append((L*support*float(n.median(rr)),x,y,u,v,ang,round(support,2)))
    return sorted(strikes,reverse=True)
