import {preferenceStorage} from './preferenceStorage';
import {readTheme,THEME_KEY,type Theme} from './theme';
import {workspaceStyleKey,type WorkspaceStyleScope} from './workspaceStyle';

type Listener=(scope:WorkspaceStyleScope,theme:Theme)=>void;
interface ReadJob {
  listeners:Set<Listener>;
  changed:boolean;
}

/** The first completed preference read advances the cache revision. A concurrent
 * read could therefore receive that older cache entry instead of its own result.
 * Share one read per workspace, including across subscriber replacements. */
export function createWorkspaceThemeSync(storage:Pick<typeof preferenceStorage,'getItem'|'getItemAsync'>){
  const jobs=new Map<WorkspaceStyleScope,ReadJob>();
  async function read(scope:WorkspaceStyleScope,job:ReadJob){
    const key=workspaceStyleKey(THEME_KEY,scope);
    while(job.listeners.size){
      job.changed=false;
      try{await storage.getItemAsync(key);}
      catch{
        if(job.changed)continue;
        jobs.delete(scope);
        return; // A temporary disconnection must not reset the current theme.
      }
      if(!job.changed)break;
    }
    jobs.delete(scope);
    if(!job.listeners.size)return;
    const theme=readTheme(storage,scope);
    for(const listener of job.listeners)listener(scope,theme);
  }
  function subscribe(apply:Listener){
    let live=true;
    const listener:Listener=(scope,theme)=>{if(live)apply(scope,theme);};
    function refresh(scope:WorkspaceStyleScope){
      if(!live)return;
      const job=jobs.get(scope);
      if(job){
        job.listeners.add(listener);
        job.changed=true;
        return;
      }
      const first={listeners:new Set([listener]),changed:false};
      jobs.set(scope,first);
      void read(scope,first);
    }
    function invalidate(scope:WorkspaceStyleScope){jobs.get(scope)?.listeners.delete(listener);}
    function dispose(){
      live=false;
      for(const job of jobs.values())job.listeners.delete(listener);
    }
    return {refresh,invalidate,dispose};
  }
  return {subscribe};
}

export const workspaceThemeSync=createWorkspaceThemeSync(preferenceStorage);
