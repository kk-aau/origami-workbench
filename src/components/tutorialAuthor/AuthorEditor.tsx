import {useCallback,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {GuideDirectory} from './GuideDirectory';
import {GuidedLesson} from './GuidedLesson';
import {FormalLesson} from './FormalLesson';
import {ComposerLauncher} from './ComposerLauncher';
import type {OwnerProps} from './WorkbenchAuthorService';
import type {DiagramGuideTarget} from '../../app/diagramLearning';
import './author.css';

export default function AuthorEditor({onOpenDiagramGuide,...props}:OwnerProps&{onOpenDiagramGuide:(target:DiagramGuideTarget,stillCurrent:()=>boolean)=>void|Promise<void>}){
  const [directory,setDirectory]=useState<{repo:Repository;current:boolean;request:number}>(),[error,setError]=useState('');
  const [formal,setFormal]=useState<{repo:Repository;e:Entry;r:Release;resume:boolean}>();
  const generation=useRef(0);
  useLayoutEffect(()=>()=>{generation.current++;},[]);
  const [authorBusy,setAuthorBusy]=useState(false);
  const dismissDirectory=useCallback(()=>{
    generation.current++;
    setDirectory(undefined);
  },[]);
  const authorActivity=useCallback((busy:boolean)=>{
    if(busy)dismissDirectory();
    setAuthorBusy(busy);
  },[dismissDirectory]);
  async function open(current:boolean){
    if(formal||authorBusy)return;
    const request=++generation.current;
    try{
      const repo=await Repository.open();
      if(request!==generation.current)return;
      setDirectory({repo,current,request});
      setError('');
    }catch(e){if(request===generation.current)setError(String(e));}
  }
  function learn(e:Entry,r:Release,resume:boolean){
    // A directory can be dismissed, replaced or handed to the author while
    // GuideDirectory is still verifying an asynchronous built-in asset.
    if(!directory||directory.request!==generation.current)return;
    setDirectory({...directory,request:++generation.current});
    setFormal({repo:directory.repo,e,r,resume});
  }
  async function openGuide(target:DiagramGuideTarget){
    if(!directory||directory.request!==generation.current)return;
    await onOpenDiagramGuide(target,()=>generation.current===directory.request);
    if(directory.request===generation.current)dismissDirectory();
  }
  return <><button className="workspace-tab" disabled={authorBusy||!!formal} onClick={()=>void open(false)}>使用教程</button><button className="workspace-tab" disabled={authorBusy||!!formal} onClick={()=>void open(true)}>本工作区教程</button>
    {directory&&!formal&&!authorBusy&&createPortal(<GuideDirectory key={directory.request} repo={directory.repo} current={directory.current} workspace={props.workspace} close={dismissDirectory} learn={learn} openGuide={openGuide}/>,document.body)}
    {formal&&createPortal(formal.r.sources||(!formal.r.contentRevision&&formal.e.workspaces.length>1)?<GuidedLesson {...formal} close={()=>setFormal(undefined)}/>:<FormalLesson {...formal} workspace={formal.r.contentRevision?formal.e.workspaces[0]:props.workspace} captureEdit={props.captureEdit} close={()=>setFormal(undefined)}/>,document.body)}
    <ComposerLauncher {...props} learning={!!formal} onLaunch={dismissDirectory} onActivity={authorActivity}/>{error&&<output>{error}</output>}</>;
}
