import type {NativeSaveReceipt} from '../app/nativeSaveReceipt';
import './SaveReceipt.css';

/** Mount only inside the owning editor's workspace options. */
export default function SaveReceipt({receipt}:{receipt:NativeSaveReceipt|undefined}){
  if(!receipt)return null;
  const date=new Date(receipt.savedAt);
  return <div className="workspace-save-receipt">
    <span>上次保存 <time dateTime={date.toISOString()}>{date.toLocaleString('zh-CN',{hour12:false})}</time></span>
    {receipt.path&&<bdi dir="ltr">{receipt.path}</bdi>}
  </div>;
}
