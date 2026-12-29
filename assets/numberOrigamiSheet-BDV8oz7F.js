import{n as e}from"./App-C1uYCiHv.js";import{l as t}from"./NumberOrigamiViews-D7AXoewk.js";var n=900,r=`#243b35`,i=`#52665f`;function a(e){let t=``,r=``;for(let i=0;i<=e;i++){let a=n*i/e;i&&i<e&&(t+=`M${a} 0V${n}M0 ${a}H${n}`),r+=`<text x="${a}" y="-14">${i}</text><text x="${a}" y="927">${i}</text>
      <text x="-24" y="${a+6}">${i}</text><text x="924" y="${a+6}">${i}</text>`}return`<path d="${t}" stroke="#ced9d4" stroke-width="1"/>
    <g fill="${i}" font-family="Arial, sans-serif" font-size="17" text-anchor="middle">${r}</g>`}function o({doc:t,divisions:i}){let o={B:``,M:``,V:``};for(let{a:e,b:n,assignment:r}of t.segments)(r===`M`||r===`V`||r===`B`)&&(o[r]+=`M${e}L${n}`);let s=n/t.paper.width,c=t.paper.width/i;return`<g id="cp" transform="translate(75 75)">
    ${a(i)}
    <g transform="scale(${s})" fill="none" stroke-width="${2/s}">
      <path id="mountain" stroke="${e.mountain}" d="${o.M}"/>
      <path id="valley" stroke="${e.valley}" stroke-dasharray="${c*.19} ${c*.09}" d="${o.V}"/>
      <path id="boundary" stroke="${r}" stroke-width="${2.5/s}" d="${o.B}"/>
    </g>
  </g>`}function s({width:t,height:n,triangles:r}){let i=[0,1,1,0],a=[0,0,1,1],o=``,s=``;for(let{x:e,y:t,d:n,dark:c}of r){let r=(n+1)%4,l=`M${e+i[n]} ${t+a[n]}L${e+i[r]} ${t+a[r]}L${e+.5} ${t+.5}Z`;c?o+=l:s+=l}return`<g id="folded" transform="translate(0 120) scale(${390/t})">
    <path fill="${e.background}" d="${s}"/>
    <path fill="${e.ink}" d="${o}"/>
    <rect width="${t}" height="${n}" fill="none" stroke="#8ba099" stroke-width=".05"/>
  </g>`}function c(t,n){let{ink:r,background:i,face:a,opposite:o}=e;return`<g transform="translate(${t} 380)">
    <path d="M0 0H170V130L130 170H0Z" fill="${n?r:i}" stroke="#8ba099" stroke-width="1.5"/>
    <path d="M130 170V130H170Z" fill="${n?i:r}"/>
    <text x="85" y="208" text-anchor="middle">${n?`正面 · `+a:`反面 · `+o}</text>
  </g>`}function l(a){let{text:l,divisions:u,maxDepth:d,doc:f}=a,{ink:p,mountain:m,valley:h,instruction:g}=e,_=t(a),[v,y,b]=_?[820,855,890]:[837,884,931],x=n/5,S=x/u,C=Number(S.toFixed(3))===S?String(S):`约 `+S.toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1485 1050"
    xml:lang="zh-CN" font-family="Microsoft YaHei, sans-serif" font-size="22" fill="${r}">
  <title>数字折纸 ${l} · 折痕图</title>
  <style>@page { size: A4 landscape; margin: 0 }</style>
  <rect width="1485" height="1050" fill="#fff"/>
  ${o(a)}
  <g transform="translate(1045 0)">
    <text y="83" font-size="34" font-weight="bold">数字折纸 ${l}</text>
    <text x="390" y="82" text-anchor="end" fill="${i}">折后显色</text>
    ${s(a.surface)}
    <path d="M0 290H390M0 630H390M0 784H390" stroke="#b5c7c0" stroke-width="1.5"/>
    <text y="343" font-size="34" font-weight="bold" fill="${p}">${g}</text>
    <text x="390" y="341" text-anchor="end" fill="${i}">双色方纸</text>
    ${c(0,!0)}
    ${c(220,!1)}
    <path d="M0 677H64" stroke="${m}" stroke-width="3"/>
    <text x="82" y="685">山折</text>
    <path d="M220 677H284" stroke="${h}" stroke-width="3" stroke-dasharray="9 5"/>
    <text x="302" y="685">谷折</text>
    <path d="M0 733H64" stroke="${r}" stroke-width="3"/>
    <text x="82" y="741">纸边</text>
    <path d="M220 733H284" stroke="#b5c7c0" stroke-width="2"/>
    <text x="302" y="741">定位网格</text>
    <text y="${v}">设计边长 ${f.paper.width} mm</text><text x="390" y="${v}" text-anchor="end">每边 ${u} 等分</text>
    <text y="${y}">A4 横向 100% 打印</text><text x="390" y="${y}" text-anchor="end">边长 ${x} mm</text>
    <text y="${b}">每格 ${C} mm</text><text x="390" y="${b}" text-anchor="end">最厚处 ${d} 层</text>
    ${_?`<text y="925" font-size="${_.slants.length>24?16:20}">${_.slants}</text>
    <text y="957" font-size="${_.points.length>24?16:19}">${_.points}</text>`:``}
    <text y="990" fill="${i}" font-size="20">结果来自静态平折计算，未经实折验证。</text>
  </g>
</svg>`}export{l as numberOrigamiSheet};