import type {GenerationToolId} from '../app/generationTools';

const digitPaths={
  0:'M0 0H12V20H0ZM4 4V16H8V4Z',
  2:'M0 0H12V12H4V16H12V20H0V8H8V4H0Z',
  6:'M0 0H12V4H4V8H12V20H0ZM4 12V16H8V12Z',
};

function Ribbon(){
  return <g transform="rotate(-7 48 48)">
    <path fill="#223977" d="M5 24H89V68L74 81H20L5 68Z"/>
    <path fill="#456cd3" d="M5 23L20 11H76L89 23V68H5Z"/>
    <path fill="#7f9ff4" d="M5 23L20 11H76L89 23Z"/>
    <path fill="#3052aa" d="M5 23L26 23L5 44ZM89 47V68H68Z"/>
    <path fill="#7397f4" d="M5 68L20 81V68ZM89 68L74 81V68Z"/>
    <path stroke="#b3c8ff" strokeWidth="1.2" opacity=".7" d="M5 23H89M5 68H89"/>
    <g fill="#fff" fillRule="evenodd" transform="translate(11.7 32.5) scale(1.3)">
      {([2,0,2,6] as const).map((n,i)=><path key={i} transform={'translate('+i*14+' 0)'} d={digitPaths[n]}/>)}
    </g>
  </g>;
}
function Glyph(){
  return <g>
    <path fill="#9f391f" d="M12 12H81V85H12Z"/>
    <path fill="#e46036" d="M8 8H66L85 27V81H8Z"/>
    <path fill="#c94a29" d="M8 8H66V27L8 81Z"/>
    <path stroke="#ffb184" opacity=".55" strokeWidth=".9" d="M8 27H85M8 45H85M8 63H85M27 8V81M46 8V81M65 8V81"/>
    <path fill="#ff975b" d="M66 27H85L66 45Z"/>
    <path fill="#ffe6bd" d="M66 8L85 27H66Z"/>
    <path fill="#fffaf0" fillRule="evenodd" d="M17 26H39V64H17ZM23 32V42H33V32ZM23 48V58H33V48ZM46 22H65V28H73V67L67 73H59L55 66H66V56H51L49 64L43 73L37 69L43 59L46 45ZM53 29V36H66V29ZM53 42L52 50H66V42Z"/>
  </g>;
}
function Flaps(){
  return <g>
    <path d="M29 5H67L91 29V67L67 91H29L5 67V29Z" fill="#137666"/>
    {Array.from({length:4},(_,i)=><g key={i} transform={'rotate('+i*90+' 48 48)'}>
      <path fill="#56c6aa" d="M29 5H67L48 28L25 25Z"/>
      <path fill="#26957d" d="M29 5L25 25L5 29Z"/>
      <path fill="#075548" d="M67 5L71 25L48 28Z"/>
      <path d="M29 5L48 28L67 5" fill="none" stroke="#b6ebd9" strokeWidth="1.1"/>
    </g>)}
    <path d="M24 24H72V72H24Z" fill="#fffdf5"/>
    <path fill="#104e44" d="M24 24H36V36H24ZM48 24H60V36H48ZM36 36H48V48H36ZM60 36H72V48H60ZM24 48H36V60H24ZM48 48H60V60H48ZM36 60H48V72H36ZM60 60H72V72H60Z"/>
    <path d="M24 24H72V72H24Z" stroke="#075548" strokeWidth="1.8" fill="none"/>
  </g>;
}
function Maze(){
  return <g strokeLinejoin="round">
    <path fill="#473779" d="M4 60 49 34 92 60V68L48 93 4 68Z"/>
    <path fill="#ddd6f3" d="M4 60 48 85 92 60 48 35Z"/>
    <path fill="#55418d" d="M48 10 86 32V58L48 36Z M23 24 37 32V58L23 50Z M36 46 48 53V79L36 72Z M60 32 73 39V65L60 58Z"/>
    <path fill="#8d71d5" d="M10 32 48 10V36L10 58Z M23 39 48 25V51L23 65Z M48 53 86 32V58L48 79Z"/>
    <path fill="none" stroke="#b9a5f2" strokeWidth="4" d="M10 32 48 10 86 32 48 53 36 46 60 32 M23 39 48 25"/>
  </g>;
}
function Steps(){
  return <g strokeLinejoin="round" strokeWidth=".85" stroke="#fff5d6">
    <path fill="#8d471b" d="M4 62 48 39 92 62V68L48 91 4 68Z"/>
    <path fill="#ffe2a2" d="M4 62 48 39 92 62 48 85Z"/>
    {[0,1,2].map(i=><g key={i} transform={'translate('+(29+i*15)+' '+(57-i*25)+')'}>
      <path fill="#ffca62" d="M-15 0 0-8 15 0 0 8Z"/>
      {Array.from({length:i+1},(_,layer)=><g key={layer} transform={'translate(0 '+layer*17+')'}>
        <path fill="#e99a36" d="M-15 0 0 8V25L-15 17Z"/>
        <path fill="#b86420" d="M0 8 15 0V17L0 25Z"/>
      </g>)}
    </g>)}
  </g>;
}
function Tree(){
  return <g strokeLinejoin="round">
    <path fill="#164e68" d="M9 14H64L87 37V88H9Z"/>
    <path fill="#197ca0" d="M9 9H64L87 32V83H9Z"/>
    <path fill="#369ab8" d="M9 9H64L32 41Z"/>
    <path fill="#126889" d="M9 83 50 42 87 83Z"/>
    <path fill="#48abc3" d="M87 32V83L50 42Z"/>
    <path fill="#b7ecf2" d="M64 9V32H87Z"/>
    <path fill="none" stroke="#fffdf5" strokeWidth="4" d="M21 22 36 37 22 54M36 37 54 55 38 71M54 55 73 47M54 55 71 72"/>
    <g fill="#fffdf5">
      {[[21,22],[36,37],[22,54],[54,55],[38,71],[73,47],[71,72]].map(([x,y])=><circle key={x} cx={x} cy={y} r="5"/>)}
    </g>
  </g>;
}
const marks={digits:Ribbon,'hanzi-grid':Glyph,'pixel-board':Flaps,maze:Maze,relief:Steps,explori:Tree};
export default function GenerationToolIcon({id}:{id:GenerationToolId}){
  const Mark=marks[id];
  return <svg className="gen-tool-mark" aria-hidden="true" viewBox="0 0 96 96" focusable="false" width="96" height="96"><Mark/></svg>;
}
