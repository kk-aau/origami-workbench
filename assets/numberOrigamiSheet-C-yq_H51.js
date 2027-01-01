import{a as e}from"./App-BBQumA7P.js";import{_ as t,g as n,y as r}from"./numberOrigamiWorkspace-BGmBPeoO.js";var i=900,a=`#243b35`,o=`#52665f`,s=`#7544b7`,c=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`),l=e=>c(e.id+` `+e.formula+`　`+e.how);function u(e){let t=``,n=``;for(let r=0;r<=e;r++){let a=i*r/e;r&&r<e&&(t+=`M${a} 0V${i}M0 ${a}H${i}`),n+=`<text x="${a}" y="-14">${r}</text><text x="${a}" y="927">${r}</text>
      <text x="-24" y="${a+6}">${r}</text><text x="924" y="${a+6}">${r}</text>`}return`<path d="${t}" stroke="#ced9d4" stroke-width="1"/>
    <g fill="${o}" font-family="Arial, sans-serif" font-size="17" text-anchor="middle">${n}</g>`}function d(e,t){let n=[],r=``;for(let a of e){let e=a.point[0]*t,o=a.point[1]*t,c=e>=i/2;r+=`<circle cx="${e}" cy="${o}" r="6" fill="none" stroke="${s}" stroke-width="2"><title>${l(a)}</title></circle>`;let u=n.find(e=>e.right===c&&Math.abs(o-e.y)<18);u?u.marks.push(a):n.push({right:c,y:o,marks:[a]})}return r+n.map(({right:e,y:t,marks:n})=>{let r=n.sort((e,t)=>e.point[0]-t.point[0]).map(e=>e.id).join(``);return`<text x="${e?937:-37}" y="${t+5}" text-anchor="${e?`start`:`end`}"
      fill="${s}" font-weight="bold" font-size="${Math.min(16,28/r.length)}">${c(r)}</text>`}).join(``)}function f({doc:t,divisions:n},r,o){let s={B:``,M:``,V:``};for(let{a:[e,n],b:[r,i],assignment:a}of t.segments)if(a===`M`||a===`V`||a===`B`){if(![e,n,r,i].every(Number.isFinite))throw Error(`打线图的折痕坐标无效。`);s[a]+=`M${e},${n}L${r},${i}`}let c=i/t.paper.width,l=t.paper.width/n,f=i/n,p=o.map(([e,t,n,r])=>`M${e*f} ${t*f}L${n*f} ${r*f}`).join(``);return`<g id="cp" transform="translate(75 75)">
    ${u(n)}
    ${p?`<path id="subdivisions" d="${p}" fill="none" stroke="#ab92ca" stroke-width="1.2" stroke-dasharray="3 3"/>`:``}
    ${d(r,f)}
    <g transform="scale(${c})" fill="none" stroke-width="${2/c}">
      <path id="mountain" stroke="${e.mountain}" d="${s.M}"/>
      <path id="valley" stroke="${e.valley}" stroke-dasharray="${l*.19} ${l*.09}" d="${s.V}"/>
      <path id="boundary" stroke="${a}" stroke-width="${2.5/c}" d="${s.B}"/>
    </g>
  </g>`}function p({width:t,height:n,triangles:r}){let i=[0,1,1,0],a=[0,0,1,1],o=``,s=``;for(let{x:e,y:t,d:n,dark:c}of r){let r=(n+1)%4,l=`M${e+i[n]} ${t+a[n]}L${e+i[r]} ${t+a[r]}L${e+.5} ${t+.5}Z`;c?o+=l:s+=l}let c=Math.min(390/t,130/n);return`<g id="folded" transform="translate(${(390-c*t)/2} 96) scale(${c})">
    <path fill="${e.background}" d="${s}"/>
    <path fill="${e.ink}" d="${o}"/>
    <rect width="${t}" height="${n}" fill="none" stroke="#8ba099" stroke-width=".05"/>
  </g>`}function m(t,n){let{ink:r,background:i,face:a,opposite:o}=e,[s,c,l,u,d]=n>4?[218,t?247:282,.5,41,21]:n?[t?0:209,302,1,68,35]:[t?0:220,326,3,84,205];return`<g transform="translate(${s} ${c})">
    <path transform="scale(${l})" d="M0 0H56V42L42 56H0Z" fill="${t?r:i}" stroke="#8ba099" stroke-width="${1.5/l}"/>
    <path transform="scale(${l})" d="M42 56V42H56Z" fill="${t?i:r}"/>
    <text x="${u}" y="${d}" text-anchor="${n?`start`:`middle`}" font-size="19">${t?`正面 · `+a:`反面 · `+o}</text>
  </g>`}function h({point:e,guides:t},n){let r=[e[0]],i=[e[1]];for(let[e,n,a,o]of t)r.push(e,a),i.push(n,o);let a=Math.floor(Math.min(...r)),o=Math.floor(Math.min(...i)),c=Math.ceil(Math.max(...r)),l=Math.ceil(Math.max(...i)),u=n/Math.max(1,c-a,l-o),d=e=>n/2+(e-(a+c)/2)*u,f=e=>n/2+(e-(o+l)/2)*u,p=``;for(let e=0;e<=c-a;e++)p+=`M${d(a+e)} ${f(o)}V${f(l)}`;for(let e=0;e<=l-o;e++)p+=`M${d(a)} ${f(o+e)}H${d(c)}`;let m=t.map(([e,t,n,r])=>`M${d(e)} ${f(t)}L${d(n)} ${f(r)}`).join(``);return`<path d="${p}" fill="none" stroke="#a9bab4" stroke-width="1.5"/>
    <path d="${m}" fill="none" stroke="${s}" stroke-width="1.8" stroke-dasharray="5 3"/>
    <circle cx="${d(e[0])}" cy="${f(e[1])}" r="4" fill="${s}"/>`}function g(e,t){let n=[],r=``,i=0;for(let a of e.match(/\([^)]*\)|[0-9.×°/]+|./gu)??[]){let e=Array.from(a).reduce((e,t)=>e+(/[ (),.]/.test(t)?.35:/[0-9]/.test(t)?.61:1),0);r&&(i+e>t||r.endsWith(`，`)&&i>t*.7)&&(n.push(r.trim()),r=``,i=0),r+=a,i+=e}return r.trim()&&n.push(r.trim()),n}function _(e,t){let n=e.length;if(!n)return``;let r=n>4?61:n>2?75:87,i=n>4?15:16,a=e.map(e=>({p:e,rows:g(e.how,(384-r)/i)})),o=a.reduce((e,{rows:t})=>e+1+t.length,0),l=848-t,u=Math.min(i+7,(l-5*n)/o),d=(l-o*u)/n,f=Math.min(i,u-1),p=t+d/2;return a.map(({p:e,rows:t})=>{let n=u*(1+t.length),i=Math.min(r-19,n-9),a=e.id+`  `+e.formula,o=`<g transform="translate(0 ${p})">
      <g transform="translate(5 ${(n-i)/2})">${h(e,i)}</g>
      <text x="${r}" y="${f}" fill="${s}" font-weight="bold" font-size="${Math.min(f+1,(384-r)/(.67*a.length))}">${c(a)}</text>
      ${t.map((e,t)=>`<text x="${r}" y="${f+(t+1)*u}" font-size="${f}">${c(e)}</text>`).join(``)}
    </g>`;return p+=n+d,o}).join(``)}function v(e,t){let n=845-t,r=e.length<=9?3:e.length<=24?4:5,i=Math.ceil(e.length/r),a=390/r,c=Math.min(34,(n-31)/i),l=Math.min(r===5?15:18,c-1),u=Math.min(15,l-2),d=(a-u-4-l*4)/2;return`<g id="local-cells" transform="translate(0 ${t})">
    <text y="19" font-size="18" font-weight="bold">格子左上角坐标</text>
    <text x="390" y="19" font-size="16" text-anchor="end" fill="${o}">按小图取横、竖中线</text>
    ${e.map(({x:e,y:t,horizontal:n,vertical:i},o)=>{let f=o%r,p=Math.floor(o/r),m=u/2,h=(n?`M0 ${m}H${u}`:``)+(i?`M${m} 0V${u}`:``);return`<g transform="translate(${f*a+d} ${29+p*c+(c-u)/2})">
        <rect width="${u}" height="${u}" fill="none" stroke="#9aaca6"/>
        <path d="${h}" stroke="${s}" stroke-width="1.65" fill="none"/>
        <text x="${u+3}" y="${m+l*.33}" font-family="Consolas, monospace" font-size="${l}">(${e},${t})</text>
      </g>`}).join(``)}
  </g>`}function y(u){let{text:d,divisions:h,maxDepth:g,doc:y}=u,{ink:b,mountain:x,valley:S,instruction:C}=e,w=r(u),{integer:T,points:E,summary:D,subdividedCells:O,cells:k}=n(u),A=u.markingDivisions===2*h,j=A?t(u):[],M=E.filter(e=>!e.straight),N=M.find(e=>e.kind===`center`),P=M.find(e=>e.kind===`half`),F=M.filter(e=>e.kind===`bisector`||e.kind===`other`),I=F.length?F.slice(0,6):[P,N].filter(e=>!!e),L=I.length>4,R=L?330:I.length?390:582,z=R+94,B=[N&&(A?`格心取横竖中线交点`:`格心取两条对角线的交点`),P&&`半格取格边中点`].filter(Boolean).join(`，`),V=T?`按网格交点连接山谷线。`:I.length?j.length?`浅紫虚线只定位，不打线。紫圈为示例。`:(F.length?`紫圈标出特殊点`:`紫圈标出取点示例`)+`，辅助标记不打线。`:`共线处连续打线，无需另取点。`,H=[...w?[w.slants,w.points]:[],...T||!w?[D]:[],...j.length?[`原 `+h+` 格 · 仅标记处对半（`+O+` 格）`]:[],...B?[B+`。`]:[],...F.length>I.length?[`其余特殊点详见 SVG 中的折点说明。`]:[]],U=L?24:27,W=i/5,G=W/h,K=Number(G.toFixed(3))===G?String(G):`约 `+G.toFixed(3);return`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1485 1050"
    xml:lang="zh-CN" font-family="Microsoft YaHei, sans-serif" font-size="22" fill="${a}">
  <title>数字折纸 ${c(d)} · 折痕图</title>
  <desc>${c(D)}。以方纸左上角为原点，向右、向下数格。${V}
${E.map(l).join(`
`)}</desc>
  <style>@page { size: A4 landscape; margin: 0 }</style>
  <rect width="1485" height="1050" fill="#fff"/>
  ${f(u,I,j)}
  <g transform="translate(1045 0)">
    <text y="70" font-size="33" font-weight="bold">数字折纸 ${c(d)}</text>
    <text x="390" y="69" text-anchor="end" fill="${o}">折后显色</text>
    ${p(u.surface)}
    <path d="M0 241H390M0 ${z-34}H390M0 850H390" stroke="#b5c7c0" stroke-width="1.5"/>
    <text y="281" font-size="${L?26:30}" font-weight="bold" fill="${b}">${C}</text>
    ${L?``:`<text x="390" y="280" text-anchor="end" fill="${o}">双色方纸</text>`}
    ${m(!0,I.length)}
    ${m(!1,I.length)}
    <g transform="translate(0 ${R})" font-size="20">
      <path d="M0 0H56" stroke="${x}" stroke-width="3"/>
      <text x="68" y="7">山折</text>
      <path d="M209 0H265" stroke="${S}" stroke-width="3" stroke-dasharray="9 5"/>
      <text x="277" y="7">谷折</text>
      <path d="M0 34H56" stroke="${a}" stroke-width="3"/>
      <text x="68" y="41">纸边</text>
      <path d="M209 34H265" stroke="#b5c7c0" stroke-width="2"/>
      <text x="277" y="41">定位网格</text>
    </g>
    <text y="${z}" font-size="24" font-weight="bold">折点定位</text>
    <text x="390" y="${z}" font-size="17" text-anchor="end" fill="${o}">左上起，向右、向下数格</text>
    ${H.map((e,t)=>`<text y="${z+U*(t+1)}" font-size="${e.length>26?16:18}">${c(e)}</text>`).join(``)}
    <text y="${z+U*(H.length+1)}" fill="${I.length?s:b}" font-size="18">${V}</text>
    ${O?v(k,z+U*(H.length+1)+8):_(I,z+U*(H.length+1)+8)}
    <text y="884">设计边长 ${y.paper.width} mm</text><text x="390" y="884" text-anchor="end">每边 ${h} 等分</text>
    <text y="919">A4 横向 100% 打印</text><text x="390" y="919" text-anchor="end">边长 ${W} mm</text>
    <text y="954">每格 ${K} mm</text><text x="390" y="954" text-anchor="end">最厚处 ${g} 层</text>
    <text y="991" fill="${o}" font-size="20">结果来自静态平折计算，未经实折验证。</text>
  </g>
</svg>`}export{y as numberOrigamiSheet};