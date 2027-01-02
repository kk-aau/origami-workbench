import {useRef,useState} from 'react';

const projectUrl='https://github.com/kk-aau/origami-workbench';

export default function GuideProjectLink({desktop}:{desktop:boolean}){
  const field=useRef<HTMLInputElement>(null);
  const [feedback,setFeedback]=useState('');
  async function copy(){
    try{
      await navigator.clipboard.writeText(projectUrl);
      setFeedback('已复制');
    }catch{
      field.current?.focus();
      field.current?.select();
      setFeedback('按 Ctrl+C 复制');
    }
  }
  if(!desktop)return <p className="note">项目地址（GitHub） <a href={projectUrl} target="_blank" rel="noopener noreferrer">{projectUrl}</a></p>;
  return <p className="note" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
    <label style={{display:'flex',alignItems:'center',gap:8,flex:'1 1 340px',minWidth:0}}>
      项目地址（GitHub）
      <input readOnly value={projectUrl} ref={field} title={projectUrl} onFocus={event=>event.target.select()} style={{flex:1,minWidth:0}}/>
    </label>
    <button type="button" className="outline" onClick={copy} aria-label="复制项目地址"><span aria-live="polite">{feedback||'复制链接'}</span></button>
  </p>;
}
