/** Preserve the existing JSON/CAS protocol without a second giant escaped
 * string or XHR's whole-string UTF-16 upload conversion. Blob fragments own
 * bounded UTF-8 pieces; the browser can send their immutable backing bytes. */
export function diagramPreferenceRequest(input:{key:string;value?:string;expectedValue?:string|null}):string|Blob {
  if((input.value?.length??0)+(input.expectedValue?.length??0)<1024*1024)return JSON.stringify(input);
  const parts:BlobPart[]=['{'];let first=true;
  for(const [key,value] of Object.entries(input)){
    if(value===undefined)continue;
    parts.push((first?'':',')+JSON.stringify(key)+':');first=false;
    if(value===null){parts.push('null');continue;}
    parts.push('"');
    for(let start=0;start<value.length;){
      let end=Math.min(start+65536,value.length);
      // JSON.stringify must see a surrogate pair together, including when a
      // symbol or imported image label falls exactly on a chunk boundary.
      const last=value.charCodeAt(end-1),next=value.charCodeAt(end);
      if(end<value.length&&last>=0xd800&&last<=0xdbff&&next>=0xdc00&&next<=0xdfff)end--;
      parts.push(new Blob([JSON.stringify(value.slice(start,end)).slice(1,-1)]));start=end;
    }
    parts.push('"');
  }
  parts.push('}');return new Blob(parts,{type:'application/json'});
}
