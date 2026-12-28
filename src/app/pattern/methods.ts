import type {Method,PatternDocument,Scalar} from './model';

export const methodLabels:Record<Method,string>={
  uniform:'统一扭转',local:'局部扭转',weave:'母网编织',tile:'逐块扭转',dual:'原始—对偶',flagstone:'铺石',woven:'盒褶编织',pleat:'刚性折面阵列',tiling:'母网排布',
};
export const independent=(method:Method)=>method==='woven'||method==='pleat';
export const isRadialSource=(doc:PatternDocument)=>doc.source==='spiral'||(doc.array.kind==='single'&&!!doc.detachedSpiral);
/** Undirected identity, including vertex IDs containing punctuation. */
export const designEdgeKey=(a:string,b:string)=>JSON.stringify([a,b].sort());
const defaults={angle:36,scale:.3,width:.2,rows:2,columns:2};
const weaveDefaults={...defaults,angle:69.95,scale:.5421316843774445,width:.4};
type Field=keyof typeof defaults;
const fields=Object.keys(defaults) as Field[];
const labels:Record<Field,string>={angle:'角度',scale:'缩放',width:'宽度',rows:'行数',columns:'列数'};

// A slot has exactly one current owner. For instance, the minimum edge of
// a rigid quadrilateral is not a pleat width, even though both use "width"
// on the legacy compiler input. The unversioned previous fields remain valid.
function owner(method:Method,key:Field):Method|'grid'{
  if(key==='angle'||key==='scale'){
    if(method==='local'||method==='weave')return method;
  }
  switch(key){
    case 'angle':return method==='dual'||method==='pleat'?method:'uniform';
    case 'scale':return method==='dual'?method:'uniform';
    case 'width':return method==='flagstone'||method==='weave'||independent(method)?method:'tile';
    case 'columns':case 'rows':return independent(method)?method:'grid';
  }
}
const slots=new Map<string,{key:Field;label:string}>();
for(const method of Object.keys(methodLabels) as Method[])for(const key of fields){
  const name=owner(method,key);
  slots.set(name+'.'+key,{key,label:(name==='grid'?'周期格阵':methodLabels[name])+' · '+labels[key]});
}
export function inactiveField(method:Method,id:string){
  const slot=slots.get(id);
  return slot&&owner(method,slot.key)+'.'+slot.key!==id?slot:undefined;
}

/** Move only colliding fields. References remain editable and participate in
 * rename/delete validation across methods, without a second copy of a recipe. */
export function changeMethod(doc:PatternDocument,method:Method):PatternDocument{
  const from=doc.fold.method;
  if(from===method)return doc;
  const array={...doc.array},fold={...doc.fold,method};
  const remembered:Record<string,Scalar>={...fold.remembered};
  for(const key of fields){
    const a=owner(from,key)+'.'+key,b=owner(method,key)+'.'+key;
    if(a===b)continue;
    const restored=remembered[b]??(method==='weave'?weaveDefaults:defaults)[key];
    delete remembered[b];
    if(key==='columns'||key==='rows'){
      remembered[a]=array[key];array[key]=restored;
    }else{
      remembered[a]=fold[key];fold[key]=restored;
    }
  }
  if(Object.keys(remembered).length)fold.remembered=remembered;
  else delete fold.remembered;
  return {...doc,fold,array};
}

export function sketchArrangement({array,fold}:PatternDocument){
  if(!independent(fold.method))return array;
  // Old single-method sources did not have a separate grid. Preserve exactly
  // what their sketch showed, until the user edits a separate mode.
  return {...array,columns:fold.remembered?.['grid.columns']??array.columns,rows:fold.remembered?.['grid.rows']??array.rows};
}
