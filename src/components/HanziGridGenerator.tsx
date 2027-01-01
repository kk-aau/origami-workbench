import {forwardRef} from 'react';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {selectProjectFile} from '../app/selectProjectFile';
import {confirmWorkbench} from '../ui/decisions';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';
import HanziGridEditor from './HanziGridEditor';
import {readNativeLibrary,writeNativeLibrary,useNativeGlyphStorage} from '../app/hanziGlyphNative';

const nativeLibrary={read:readNativeLibrary,write:writeNativeLibrary};

const HanziGridGenerator=forwardRef<GenerationHandle,GenerationProps>(function HanziGridGenerator({active,onStatus,onSaveGridFile,glyphTransfer},ref){
  return <HanziGridEditor ref={ref} active={active} onStatus={onStatus} glyphTransfer={glyphTransfer}
    storage={useNativeGlyphStorage()?nativeLibrary:undefined}
    pick={input=>selectProjectFile(input,'project')}
    saveFile={async(file,owner,design)=>{
      const result=await onSaveGridFile(file,design);
      if(design&&result.status==='saved')rememberNativeSave(result,'generate-file',owner);
      return result.status;
    }}
    confirmReplace={()=>confirmWorkbench('当前汉字网格尚未保存，继续会丢失修改。',{
      title:'替换汉字网格？',accept:'放弃修改并继续',cancel:'返回编辑',danger:true,
    })}/>;
});
export default HanziGridGenerator;
