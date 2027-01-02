import{a as e,i as t,t as n}from"./numberOrigamiBack-Ch0tL4pY.js";import{_ as r,g as i,y as a}from"./numberOrigamiWorkspace-COnOUaT8.js";var o=900,s=`#243b35`,c=`#52665f`,l=`#7544b7`,u=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`),d=e=>u(e.id+` `+e.formula+`　`+e.how);function f(e){let t=``,n=``;for(let r=0;r<=e;r++){let i=o*r/e;r&&r<e&&(t+=`M${i} 0V${o}M0 ${i}H${o}`),n+=`<text x="${i}" y="-14">${r}</text><text x="${i}" y="927">${r}</text>
      <text x="-24" y="${i+6}">${r}</text><text x="924" y="${i+6}">${r}</text>`}return`<path d="${t}" stroke="#ced9d4" stroke-width="1"/>
    <g fill="${c}" font-family="Arial, sans-serif" font-size="17" text-anchor="middle">${n}</g>`}function p(e,t){let n=[],r=``;for(let i of e){let e=i.point[0]*t,a=i.point[1]*t,s=e>=o/2;r+=`<circle cx="${e}" cy="${a}" r="6" fill="none" stroke="${l}" stroke-width="2"><title>${d(i)}</title></circle>`;let c=n.find(e=>e.right===s&&Math.abs(a-e.y)<18);c?c.marks.push(i):n.push({right:s,y:a,marks:[i]})}return r+n.map(({right:e,y:t,marks:n})=>{let r=n.sort((e,t)=>e.point[0]-t.point[0]).map(e=>e.id).join(``);return`<text x="${e?937:-37}" y="${t+5}" text-anchor="${e?`start`:`end`}"
      fill="${l}" font-weight="bold" font-size="${Math.min(16,28/r.length)}">${u(r)}</text>`}).join(``)}function m({doc:t,divisions:n},r,i){let a={B:``,M:``,V:``};for(let{a:[e,n],b:[r,i],assignment:o}of t.segments)if(o===`M`||o===`V`||o===`B`){if(![e,n,r,i].every(Number.isFinite))throw Error(`打线图的折痕坐标无效。`);a[o]+=`M${e},${n}L${r},${i}`}let c=o/t.paper.width,l=t.paper.width/n,u=o/n,d=i.map(([e,t,n,r])=>`M${e*u} ${t*u}L${n*u} ${r*u}`).join(``);return`<g id="cp" transform="translate(75 75)">
    ${f(n)}
    ${d?`<path id="subdivisions" d="${d}" fill="none" stroke="#ab92ca" stroke-width="1.2" stroke-dasharray="3 3"/>`:``}
    ${p(r,u)}
    <g transform="scale(${c})" fill="none" stroke-width="${2/c}">
      <path id="mountain" stroke="${e.mountain}" d="${a.M}"/>
      <path id="valley" stroke="${e.valley}" stroke-dasharray="${l*.19} ${l*.09}" d="${a.V}"/>
      <path id="boundary" stroke="${s}" stroke-width="${2.5/c}" d="${a.B}"/>
    </g>
  </g>`}function h({width:t,height:n,triangles:r}){let i=[0,1,1,0],a=[0,0,1,1],o=``,s=``;for(let{x:e,y:t,d:n,dark:c}of r){let r=(n+1)%4,l=`M${e+i[n]} ${t+a[n]}L${e+i[r]} ${t+a[r]}L${e+.5} ${t+.5}Z`;c?o+=l:s+=l}let c=Math.min(390/t,130/n);return`<g id="folded" transform="translate(${(390-c*t)/2} 96) scale(${c})">
    <path fill="${e.background}" d="${s}"/>
    <path fill="${e.ink}" d="${o}"/>
    <rect width="${t}" height="${n}" fill="none" stroke="#8ba099" stroke-width=".05"/>
  </g>`}function g(t,n){let{ink:r,background:i,face:a,opposite:o}=e,[s,c,l,u,d]=n>4?[218,t?247:282,.5,41,21]:n?[t?0:209,302,1,68,35]:[t?0:220,326,3,84,205];return`<g transform="translate(${s} ${c})">
    <path transform="scale(${l})" d="M0 0H56V42L42 56H0Z" fill="${t?r:i}" stroke="#8ba099" stroke-width="${1.5/l}"/>
    <path transform="scale(${l})" d="M42 56V42H56Z" fill="${t?i:r}"/>
    <text x="${u}" y="${d}" text-anchor="${n?`start`:`middle`}" font-size="19">${t?`正面 · `+a:`反面 · `+o}</text>
  </g>`}function _({point:e,guides:t},n){let r=[e[0]],i=[e[1]];for(let[e,n,a,o]of t)r.push(e,a),i.push(n,o);let a=Math.floor(Math.min(...r)),o=Math.floor(Math.min(...i)),s=Math.ceil(Math.max(...r)),c=Math.ceil(Math.max(...i)),u=n/Math.max(1,s-a,c-o),d=e=>n/2+(e-(a+s)/2)*u,f=e=>n/2+(e-(o+c)/2)*u,p=``;for(let e=0;e<=s-a;e++)p+=`M${d(a+e)} ${f(o)}V${f(c)}`;for(let e=0;e<=c-o;e++)p+=`M${d(a)} ${f(o+e)}H${d(s)}`;let m=t.map(([e,t,n,r])=>`M${d(e)} ${f(t)}L${d(n)} ${f(r)}`).join(``);return`<path d="${p}" fill="none" stroke="#a9bab4" stroke-width="1.5"/>
    <path d="${m}" fill="none" stroke="${l}" stroke-width="1.8" stroke-dasharray="5 3"/>
    <circle cx="${d(e[0])}" cy="${f(e[1])}" r="4" fill="${l}"/>`}function v(e,t){let n=[],r=``,i=0;for(let a of e.match(/\([^)]*\)|[0-9.×°/]+|./gu)??[]){let e=Array.from(a).reduce((e,t)=>e+(/[ (),.]/.test(t)?.35:/[0-9]/.test(t)?.61:1),0);r&&(i+e>t||r.endsWith(`，`)&&i>t*.7)&&(n.push(r.trim()),r=``,i=0),r+=a,i+=e}return r.trim()&&n.push(r.trim()),n}function y(e,t){let n=e.length;if(!n)return``;let r=n>4?61:n>2?75:87,i=n>4?15:16,a=e.map(e=>({p:e,rows:v(e.how,(384-r)/i)})),o=a.reduce((e,{rows:t})=>e+1+t.length,0),s=848-t,c=Math.min(i+7,(s-5*n)/o),d=(s-o*c)/n,f=Math.min(i,c-1),p=t+d/2;return a.map(({p:e,rows:t})=>{let n=c*(1+t.length),i=Math.min(r-19,n-9),a=e.id+`  `+e.formula,o=`<g transform="translate(0 ${p})">
      <g transform="translate(5 ${(n-i)/2})">${_(e,i)}</g>
      <text x="${r}" y="${f}" fill="${l}" font-weight="bold" font-size="${Math.min(f+1,(384-r)/(.67*a.length))}">${u(a)}</text>
      ${t.map((e,t)=>`<text x="${r}" y="${f+(t+1)*c}" font-size="${f}">${u(e)}</text>`).join(``)}
    </g>`;return p+=n+d,o}).join(``)}function b(e,t){let n=845-t,r=e.length<=9?3:e.length<=24?4:5,i=Math.ceil(e.length/r),a=390/r,o=Math.min(34,(n-31)/i),s=Math.min(r===5?15:18,o-1),u=Math.min(15,s-2),d=(a-u-4-s*4)/2;return`<g id="local-cells" transform="translate(0 ${t})">
    <text y="19" font-size="18" font-weight="bold">格子左上角坐标</text>
    <text x="390" y="19" font-size="16" text-anchor="end" fill="${c}">按小图取横、竖中线</text>
    ${e.map(({x:e,y:t,horizontal:n,vertical:i},c)=>{let f=c%r,p=Math.floor(c/r),m=u/2,h=(n?`M0 ${m}H${u}`:``)+(i?`M${m} 0V${u}`:``);return`<g transform="translate(${f*a+d} ${29+p*o+(o-u)/2})">
        <rect width="${u}" height="${u}" fill="none" stroke="#9aaca6"/>
        <path d="${h}" stroke="${l}" stroke-width="1.65" fill="none"/>
        <text x="${u+3}" y="${m+s*.33}" font-family="Consolas, monospace" font-size="${s}">(${e},${t})</text>
      </g>`}).join(``)}
  </g>`}function x(f){let{text:p,divisions:_,maxDepth:v,doc:x}=f,{ink:S,mountain:C,valley:w,instruction:T}=e,E=a(f),{integer:D,points:O,summary:k,subdividedCells:A,cells:j}=i(f),M=f.markingDivisions===2*_,N=M?r(f):[],P=O.filter(e=>!e.straight),F=P.find(e=>e.kind===`center`),I=P.find(e=>e.kind===`half`),L=P.filter(e=>e.kind===`bisector`||e.kind===`other`),R=L.length?L.slice(0,6):[I,F].filter(e=>!!e),z=R.length>4,B=z?330:R.length?390:582,V=B+94,H=[F&&(M?`格心取横竖中线交点`:`格心取两条对角线的交点`),I&&`半格取格边中点`].filter(Boolean).join(`，`),U=D?`按网格交点连接山谷线。`:R.length?N.length?`浅紫虚线只定位，不打线。紫圈为示例。`:(L.length?`紫圈标出特殊点`:`紫圈标出取点示例`)+`，辅助标记不打线。`:`共线处连续打线，无需另取点。`,W=[...f.back?.panel?[t(f.back.panel)+`，内部留平`]:[],...E?[E.slants,E.points]:[],...D||!E?[k]:[],...N.length?[`原 `+_+` 格 · 仅标记处对半（`+A+` 格）`]:[],...H?[H+`。`]:[],...L.length>R.length?[`其余特殊点详见 SVG 中的折点说明。`]:[]],G=z?24:27,K=o/5,q=K/_,J=Number(q.toFixed(3))===q?String(q):`约 `+q.toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1485 1050"
    xml:lang="zh-CN" font-family="Microsoft YaHei, sans-serif" font-size="22" fill="${s}">
  <title>数字折纸 ${u(p)} · 折痕图</title>
  <desc>${u(k)}。以方纸左上角为原点，向右、向下数格。${U}
${O.map(d).join(`
`)}</desc>
  <style>@page { size: A4 landscape; margin: 0 }</style>
  <rect width="1485" height="1050" fill="#fff"/>
  ${m(f,R,N)}
  <g transform="translate(1045 0)">
    <text y="70" font-size="33" font-weight="bold">数字折纸 ${u(p)}</text>
    <text x="390" y="69" text-anchor="end" fill="${c}" font-size="20">${n(f.back)?`背面为整片底色`:`折后显色`}</text>
    ${h(f.surface)}
    <path d="M0 241H390M0 ${V-34}H390M0 850H390" stroke="#b5c7c0" stroke-width="1.5"/>
    <text y="281" font-size="${z?26:30}" font-weight="bold" fill="${S}">${T}</text>
    ${z?``:`<text x="390" y="280" text-anchor="end" fill="${c}">双色方纸</text>`}
    ${g(!0,R.length)}
    ${g(!1,R.length)}
    <g transform="translate(0 ${B})" font-size="20">
      <path d="M0 0H56" stroke="${C}" stroke-width="3"/>
      <text x="68" y="7">山折</text>
      <path d="M209 0H265" stroke="${w}" stroke-width="3" stroke-dasharray="9 5"/>
      <text x="277" y="7">谷折</text>
      <path d="M0 34H56" stroke="${s}" stroke-width="3"/>
      <text x="68" y="41">纸边</text>
      <path d="M209 34H265" stroke="#b5c7c0" stroke-width="2"/>
      <text x="277" y="41">定位网格</text>
    </g>
    <text y="${V}" font-size="24" font-weight="bold">折点定位</text>
    <text x="390" y="${V}" font-size="17" text-anchor="end" fill="${c}">左上起，向右、向下数格</text>
    ${W.map((e,t)=>`<text y="${V+G*(t+1)}" font-size="${e.length>26?16:18}">${u(e)}</text>`).join(``)}
    <text y="${V+G*(W.length+1)}" fill="${R.length?l:S}" font-size="18">${U}</text>
    ${A?b(j,V+G*(W.length+1)+8):y(R,V+G*(W.length+1)+8)}
    <text y="884">设计边长 ${x.paper.width} mm</text><text x="390" y="884" text-anchor="end">每边 ${_} 等分</text>
    <text y="919">A4 横向 100% 打印</text><text x="390" y="919" text-anchor="end">边长 ${K} mm</text>
    <text y="954">每格 ${J} mm</text><text x="390" y="954" text-anchor="end">最厚处 ${v} 层</text>
    <text y="991" fill="${c}" font-size="20">结果来自静态平折计算，未经实折验证。</text>
  </g>
</svg>`}export{x as numberOrigamiSheet};