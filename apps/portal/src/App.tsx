import React, {Suspense,useEffect,useRef,useState} from 'react';
import {Canvas,useFrame,extend} from '@react-three/fiber';
import * as THREE from 'three/webgpu';
import day from './scene/index';
import {SettingsProvider,SettingsStore} from './engine/settings';
import {QualityProvider,scenePhase} from './engine/quality';
import {Post} from './engine/Post';
import {DEFAULT_LOOK} from './engine/types';
import {usePromptDone} from './engine/prompt';
import {sound,useSoundOn} from './engine/sound';
import './style.css';
extend(THREE as any);
const kami=(window as any).kami;
const zh=(kami?.environment.language??navigator.language).startsWith('zh');
const T=(en:string,cn:string)=>zh?cn:en;
document.documentElement.lang=zh?'zh-CN':'en';document.title=T('Portal','传送门');kami?.ui.setTitle(document.title);
const names:Record<string,string>={Hall:'大厅',Gallery:'画廊',Night:'夜晚',Courtyard:'庭院',Ember:'余烬',Plasma:'等离子',Pixels:'像素',Mercury:'水银',Singularity:'奇点'};
const look={...DEFAULT_LOOK,...day.look};
class Boundary extends React.Component<any,any>{state={error:null};static getDerivedStateFromError(error:any){return {error};}componentDidCatch(error:any){kami?.reportError(error);}render(){return this.state.error?<div className="fault" style={{zIndex:38}}><h2>{T('The scene could not start','场景未能启动')}</h2><p>{T('It needs WebGL 2. Try again, or open it on another device.','请使用支持 WebGL 2 的浏览器打开，或重新载入场景。')}</p><button onClick={()=>this.props.retry()}>{T('Retry','重试')}</button><details><summary>{T('Details','错误详情')}</summary>{String(this.state.error)}</details></div>:this.props.children;}}
function World({ready}:{ready:()=>void}){const once=useRef(false);useFrame(()=>{if(!once.current){once.current=true;ready();}});const Scene=day.Scene;return <><Scene/><Post look={look} quality="low" hasHaze={false} {...day.passes} phase={scenePhase} toneMapping={THREE.ACESFilmicToneMapping}/></>;}
export default function App(){
 const [store]=useState(()=>new SettingsStore(day.settings!));
 const [panel,setPanel]=useState(false),[help,setHelp]=useState(false),[ready,setReady]=useState(false),[key,setKey]=useState(0);
 const [room,setRoom]=useState('hall'),[edge,setEdge]=useState('ember');
 const done=usePromptDone();const on=useSoundOn(); const Overlay=day.Overlay!;
 useEffect(()=>{scenePhase.current='live';return ()=>{sound.setMuted(true);};},[]);
 useEffect(()=>{if(panel||help)return kami?.ui.onBack(()=>{setPanel(false);setHelp(false);return true;});},[panel||help]);
 const choice=(k:string,v:string)=>{store.set(k,v);k==='room'?setRoom(v):setEdge(v);};
 return <SettingsProvider value={store}><main className="portal-app cv-hud">
 <Boundary key={key} retry={()=>{setKey(key+1);setReady(false);}}><div className="cv-canvas"><Canvas shadows dpr={[1,1.25]} camera={{position:[0,1.62,6.5],fov:70,near:.03,far:300}} gl={async (props:any)=>{const renderer=new THREE.WebGPURenderer({...props,antialias:false,forceWebGL:true});renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;await renderer.init();return renderer as any;}}><QualityProvider value={{tier:'low',isWebGPU:false}}><Suspense fallback={null}><World ready={()=>setReady(true)}/></Suspense></QualityProvider></Canvas></div></Boundary>
 <header className="top"><nav aria-label={T('Scene controls','场景控制')}><button aria-label={on?T('Turn sound off','关闭声音'):T('Turn sound on','打开声音')} onClick={()=>sound.toggle()}>{on?'♫':'♪'}</button><button aria-label={T('How to play','操作说明')} onClick={()=>{setHelp(!help);setPanel(false);}}>?</button><button aria-label={T('Scene settings','场景设置')} aria-expanded={panel} onClick={()=>{setPanel(!panel);setHelp(false);}}>⋯</button></nav></header>
 {!ready&&<div className="loading" role="status"><span className="spinner"/><h2>{T('Opening a portal','正在打开传送门')}</h2><p>{T('Building the rooms and their light…','正在构建房间与光影…')}</p></div>}
 {ready&&<Overlay/>}
 {ready&&!done&&!help&&!panel&&<section className="prompt"><h2>{T('Throw two portals to start','先投出两扇传送门')}</h2><p className="desktop-note">{T('Press Q for a portal, aim at a wall and click to throw it','按 Q 召唤传送门，瞄准墙面后点击投掷')}<br/>{T('Press Q again for its twin','再次按 Q 召唤另一扇门')}</p><p className="phone-note">{T('Tap Portal, drag to aim, tap Throw','点「Portal」召唤 · 拖动屏幕瞄准 · 点「Throw」投掷')}<br/>{T('Call up its twin and walk through','再次召唤另一扇门，即可穿越')}</p></section>}
 {panel&&<aside className="settings"><div className="panel-heading"><h2>{T('Settings','设置')}</h2><button aria-label={T('Close settings','关闭设置')} onClick={()=>setPanel(false)}>×</button></div>{([['room',room,T('Room','房间')],['edge',edge,T('Edge','边缘')]] as const).map(([k,now,name])=><div className="pick" role="group" aria-label={name} key={k}><span>{name}</span><div>{(day.settings![k] as any).options.map((o:any)=><button key={o.value} aria-pressed={o.value===now} onClick={()=>choice(k,o.value)}>{T(o.label,names[o.label]??o.label)}</button>)}</div></div>)}<button className="wide" onClick={()=>{store.trigger('new');setPanel(false);}}>{T('New portal','召唤传送门')}</button><button className="wide" onClick={()=>{store.trigger('clear');setPanel(false);}}>{T('Close them all','全部关闭')}</button></aside>}
 {help&&<aside className="help settings"><div className="panel-heading"><h2>{T('How to play','操作说明')}</h2><button aria-label={T('Close','关闭说明')} onClick={()=>setHelp(false)}>×</button></div><p>{T('Throw two portals at walls, the floor or the ceiling. Walk into one and you come out of the other, with your speed turned to match.','召唤两扇门，分别投向墙面、地板或天花板。走进一扇门，就会从另一扇门出来，速度和方向随之转换。')}</p><p><b>{T('Phone','手机')}</b><br/>{T('Move with the stick on the left and drag on the right to look. Portal calls one up, Throw throws it, Jump jumps. − and + change its size, Peel takes it back, Shut closes it.','左侧摇杆移动，右侧空白区域拖动视角。Portal 召唤，Throw 投掷，Jump 跳跃；− / + 调整大小，Peel 收回，Shut 关闭。')}</p><p><b>{T('Computer','电脑')}</b><br/>{T('WASD to walk · drag to look · Space to jump','WASD 移动 · 拖动观察 · 空格跳跃')}<br/>{T('Q calls one up · click throws · right click lets go','Q 召唤 · 点击投掷 · 右键放开')}<br/>{T('Scroll or ↑↓ for size · E takes back · X closes · C closes all','滚轮 / ↑↓ 调整 · E 收回 · X 关闭 · C 清空')}</p><small>{T('Original by acher249 / Codevember 2026 · MIT','原作 acher249 / Codevember 2026 · MIT')}<br/>{T('Scanned textures: Poly Haven / ambientCG, CC0. The recordings of the original site are not included; the sounds here are synthesized.','房间扫描贴图：Poly Haven / ambientCG，CC0。原站专用录音不包含在本移植中，使用开源合成音效。')}</small></aside>}
 <footer><span className="desktop-note">{T('Drag to look · WASD to walk · Q new portal · click to throw','拖动观察 · WASD 移动 · Q 召唤 · 点击投掷')}</span><span className="phone-note">{T('Stick to walk · drag to look · Portal calls one up','左摇杆移动 · 拖动观察 · Portal 召唤')}</span></footer>
 </main></SettingsProvider>;
}
