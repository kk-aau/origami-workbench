import {useState} from 'react';
import {createPortal} from 'react-dom';
import {Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {GuideDirectory} from './GuideDirectory';
import {GuidedLesson} from './GuidedLesson';
import {FormalLesson} from './FormalLesson';
import {ComposerLauncher} from './ComposerLauncher';
import type {OwnerProps} from './WorkbenchAuthorService';
import './author.css';

export default function AuthorEditor(props:OwnerProps){
  const [directory,setDirectory]=useState<{repo:Repository;current:boolean}>(),[error,setError]=useState('');
  const [formal,setFormal]=useState<{repo:Repository;e:Entry;r:Release;resume:boolean}>();
  async function open(current:boolean){try{setDirectory({repo:await Repository.open(),current});setError('');}catch(e){setError(String(e));}}
  return <><button className="workspace-tab" onClick={()=>void open(false)}>使用教程</button><button className="workspace-tab" onClick={()=>void open(true)}>本工作区教程</button>
    {directory&&!formal&&createPortal(<GuideDirectory {...directory} workspace={props.workspace} close={()=>setDirectory(undefined)} learn={(e,r,resume)=>setFormal({repo:directory.repo,e,r,resume})}/>,document.body)}
    {formal&&createPortal(formal.r.sources||(!formal.r.contentRevision&&formal.e.workspaces.length>1)?<GuidedLesson {...formal} close={()=>setFormal(undefined)}/>:<FormalLesson {...formal} workspace={formal.r.contentRevision?formal.e.workspaces[0]:props.workspace} captureEdit={props.captureEdit} close={()=>setFormal(undefined)}/>,document.body)}
    <ComposerLauncher {...props}/>{error&&<output>{error}</output>}</>;
}
