import test from 'node:test';
import assert from 'node:assert/strict';
import {cancelGesture,captureGesture,hasGesture,installGestureTracking,startGesture} from '../../src/ui/gestures';
import {startInternalDrag} from '../../src/ui/internalDrag';

// Event plumbing only. WebView2 separately exercises native hit testing and capture.
class Owner {
  marks=new Map<string,string>();
  pointers=new Set<number>();
  isConnected=true;
  constructor(public ownerDocument:Document){}
  setAttribute(name:string,value:string){this.marks.set(name,value);}
  removeAttribute(name:string){this.marks.delete(name);}
  hasPointerCapture(id:number){return this.pointers.has(id);}
  setPointerCapture(id:number){this.pointers.add(id);}
  releasePointerCapture(id:number){assert.ok(this.pointers.delete(id));}
  matches(){return false;}
}
function surface(){
  const win=Object.assign(new EventTarget(),{AbortController,innerWidth:400,innerHeight:300});
  const doc=Object.assign(new EventTarget(),{defaultView:win,hidden:false,
    body:{appendChild:()=>{}},createElement:()=>({dataset:{},style:{},offsetWidth:24,offsetHeight:20,setAttribute(){},remove(){}}),
    elementFromPoint:(x:number)=>x>30?{}:null}) as unknown as Document;
  const root=new Owner(doc),owner=new Owner(doc);
  Object.assign(doc,{documentElement:root});
  const down={currentTarget:owner as unknown as HTMLElement,pointerId:8,clientX:10,clientY:10,button:0,isPrimary:true,pointerType:'mouse'};
  const fire=(type:string,extra:Record<string,unknown>={})=>{
    const event=Object.assign(new Event(type,{cancelable:true}),{pointerId:8,clientX:50,clientY:30,button:0,buttons:1,...extra});
    win.dispatchEvent(event);return event;
  };
  return {win,doc,owner,root,down,fire};
}
test('promoting a captured press retains the same capture, ignores late cleanup and isolates other windows',()=>{
  const a=surface(),b=surface();let cancels=0;
  const release=captureGesture(a.down,'precise',()=>cancels++);
  captureGesture(b.down,'rotate');
  startGesture(a.down,'pan',{cancel:()=>cancels++});release();
  assert.equal(a.root.marks.get('data-workbench-gesture'),'pan');
  assert.ok(a.owner.hasPointerCapture(8));
  a.fire('pointerup',{pointerId:9});assert.ok(hasGesture(a.doc));
  a.fire('pointerup');assert.equal(cancels,0);assert.equal(a.root.marks.size+a.owner.marks.size,0);
  assert.ok(hasGesture(b.doc));cancelGesture(b.doc);assert.equal(b.owner.pointers.size,0);
});
test('pointer interruption, hidden documents and Escape roll back once and release capture',()=>{
  for(const event of ['pointercancel','blur','pagehide','visibilitychange','lostpointercapture','keydown']){
    const {doc,down,fire,owner}=surface();let cancelled=0;
    const release=captureGesture(down,'move',()=>cancelled++);
    fire('keydown',{key:'Escape',isComposing:true});
    assert.equal(cancelled,0);
    if(event==='visibilitychange'){
      Object.assign(doc,{hidden:true});doc.dispatchEvent(new Event(event));
    }else{
      if(event==='lostpointercapture')owner.isConnected=false;
      const e=fire(event,{key:'Escape'});if(event==='keydown')assert.ok(e.defaultPrevented);
    }
    release();cancelGesture(doc);fire('pointerup');
    assert.equal(cancelled,1,event);assert.equal(owner.pointers.size,0,event);assert.equal(hasGesture(doc),false);
  }
});
test('drag commits at release, suppresses just its own click and preserves keyboard and next press',()=>{
  const {doc,down,fire}=surface(),drops:number[]=[],preview:(number|null)[]=[];
  const dispose=installGestureTracking(doc);
  const start=()=>startInternalDrag(down,{kind:'precise',label:'画布',hint:'移到画布',resolve:(node,e)=>node?e.clientX:null,preview:v=>preview.push(v),drop:v=>drops.push(v)});
  start();fire('pointermove',{clientX:12,clientY:10});fire('pointerup',{clientX:12});
  assert.equal(fire('click',{detail:1}).defaultPrevented,false);assert.deepEqual(drops,[]);
  start();fire('pointermove');fire('pointerup',{clientX:74});
  assert.deepEqual(drops,[74]);assert.deepEqual(preview,[50,null]);assert.equal(hasGesture(doc),false);
  assert.equal(fire('click',{detail:0}).defaultPrevented,false);
  assert.equal(fire('click',{detail:1}).defaultPrevented,true);
  start();fire('pointermove');fire('keydown',{key:'Escape'});fire('pointerup');
  assert.equal(fire('click',{detail:1}).defaultPrevented,true);
  start();fire('pointermove');fire('pointerup',{clientX:12});fire('pointerdown');
  assert.equal(fire('click',{detail:1}).defaultPrevented,false);assert.deepEqual(drops,[74]);
  assert.equal(hasGesture(doc),false);dispose();
});
test('Escape on a floating picker grip cannot click the underlying workspace on release',()=>{
  const {win,doc,down,fire}=surface(),dispose=installGestureTracking(doc);
  let picks=0;
  win.addEventListener('click',()=>picks++,true);
  captureGesture(down,'drag',()=>{});
  fire('keydown',{key:'Escape'});fire('pointerup');fire('click',{detail:1});
  assert.equal(picks,0);
  fire('pointerdown');fire('click',{detail:1});assert.equal(picks,1);
  dispose();
});
