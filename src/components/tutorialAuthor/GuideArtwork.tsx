const ink = '#263b31', green = '#1e6550', paper = '#fffefb';
const valley = '#366fc4';
const mint = '#b8dcca';

function sheet(d: string, fill = paper) {
  return <>
    <path d={d} transform="translate(2 3)" fill={ink} opacity=".1" />
    <path d={d} fill={fill} stroke={ink} strokeWidth="1.1" />
  </>;
}

function point(cx: number, cy: number, color = green) {
  return <circle cx={cx} cy={cy} r="3" stroke={color} strokeWidth="2" fill={paper} />;
}

function illustration(id: string) {
  if(id==='software.multilayer-valley')return <>
    {sheet('M13 66 60 19 107 66Z','#f4e6ca')}
    <path d="M60 19V66H107Z" fill={mint} stroke={ink} />
    <path d="M60 19V66" stroke={valley} strokeDasharray="4 3" strokeWidth="1.9" />
    <path d="M83 48Q60 26 37 48M37 39V48H46" fill="none" stroke={green} strokeWidth="2.1" strokeLinecap="round"/>
  </>;
  if(id==='software.layer-order')return <>
    {sheet('M23 48 68 6H95V32L54 74H23Z',mint)}
    <path d="M50 74V32H95Z" fill="#f3e5ca" stroke={ink} />
    <path d="M23 48 68 6V48Z" fill="#f3e5ca" stroke={ink} />
    {point(41,42)}{point(59,42)}{point(76,42)}
  </>;
  if(id==='software.stacked-corner')return <>
    {sheet('M43 70 105 8V70Z',mint)}
    {sheet('M22 70 94 8V49L72 70Z','#f4e6ca')}
    <path d="M72 70V49H94Z" fill="#dfcdac" stroke={ink} strokeWidth="1.2" />
    <path d="M72 70 94 49" fill="none" stroke={valley} strokeDasharray="4 3" strokeWidth="1.7" />
    <path d="M94 66Q98 49 80 44M87 41 80 44 83 51" stroke={green} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>;
  if(id==='software.fold-effects')return <>
    {sheet('M30 10H90V70H30Z')}
    <path d="M30 10H90L60 40Z" fill={mint} />
    <path d="M30 10 90 70M90 10 30 70" stroke={valley} strokeWidth="1.7" strokeDasharray="5 4" />
    {point(60,22)}
  </>;
  return <>
    {sheet('M23 16H77L96 35V66H23Z')}
    <path d="M77 16V35H96Z" fill={mint} stroke={ink} />
  </>;
}

export function GuideArtwork({id, area, topic}: {id: string; area: string; topic: string}) {
  const background = area === 'edit' ? '#e1ede2'
    : topic === '折线绘制' || topic === '视图与画布' ? '#e5eff6'
    : topic === '步骤与符号' ? '#f8efd9' : '#e8f1e9';
  return <svg aria-hidden="true" viewBox="0 0 120 80" width="100%" height="100%"
    preserveAspectRatio="xMidYMid meet" style={{display:'block', background}}
    fill="none" strokeLinejoin="round" strokeLinecap="round">
    {illustration(id)}
  </svg>;
}
