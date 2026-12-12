// An unsaved diagram may acquire a library ID while its author is picking a target.
// Keep that open instance addressable after the library acknowledges the first save.
const unsaved=new Map<string,string|null>();
export function diagramTutorialIdentity(firstState:string,libraryId:string|null){
 const key=JSON.stringify([window.desktop?.documentId??'web',firstState]);
 if(!unsaved.has(key)&&!libraryId)unsaved.set(key,null);
 if(unsaved.has(key)){
   const firstLibrary=unsaved.get(key);
   if(!firstLibrary&&libraryId)unsaved.set(key,libraryId);
   if(!libraryId||!firstLibrary||firstLibrary===libraryId)return firstState;
 }
 return libraryId??firstState;
}
