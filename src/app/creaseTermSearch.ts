// Search suggestions only. Keep the command registry, user aliases, IDs
// and shortcuts untouched. A bare line name must never suggest a symbol.
const mountain=['山折','峰折','山线','峰线','山折线','峰折线'];
const valley=['谷折','谷线','谷折线'];
const assignment=(terms:string[])=>new Set(terms.flatMap(t=>[t,'改为'+t,'赋'+t]));
const preset=(terms:string[])=>new Set(terms.flatMap(t=>[t,'新线:'+t]));
const arrows=(terms:string[],prefix='')=>new Set(terms.flatMap(t=>[
 ...(t.endsWith('折')?[t,prefix+t]:[]),t+'箭头',prefix+t+'箭头',
]));
const terms=new Map<string,Set<string>>([
 ['makemountain',assignment(mountain)],['makevalley',assignment(valley)],
 ['preset:M',preset(mountain)],['preset:V',preset(valley)],
 ['line:mountain',new Set(mountain)],['line:valley',new Set(valley)],
 ['symbol:mountainFold',arrows(mountain)],['symbol:fold',arrows(valley)],['symbol:foldSmall',arrows(valley,'简式')],
]);

export function matchesCreaseTerm(id:string,query:string):boolean{
 const choices=terms.get(id.startsWith('tool:')?id.slice(5):id);
 return choices?.has(query.trim().replace('：',':'))??false;
}
