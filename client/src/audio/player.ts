import { create } from 'zustand';
import type { Track, RepeatMode } from '../lib/types';
import { api } from '../lib/api';

const audio = new Audio();
audio.preload = 'metadata';
audio.crossOrigin = 'anonymous';
type Item = { key: string; track: Track };
type Saved = { queue: Item[]; index: number; volume: number; muted: boolean; shuffle: boolean; repeat: RepeatMode; time: number };
let saved: Partial<Saved> = {};
try { saved = JSON.parse(localStorage.getItem('sonora.player') || '{}'); } catch { /* defaults */ }
let played = 0;
let lastTime = 0;
let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let sleepTimeout: ReturnType<typeof setTimeout> | null = null;
const makeItem = (track: Track): Item => ({ key: `${track.id}-${Date.now()}-${Math.random()}`, track });
interface Player {
 queue: Item[]; index: number; playing: boolean; time: number; duration: number; volume: number; muted: boolean; shuffle: boolean; repeat: RepeatMode; error: string | null; sleepUntil: number | null;
 playTracks: (tracks: Track[], index?: number, shuffle?: boolean) => void; toggle: () => void; next: (automatic?: boolean) => void; previous: () => void; seek: (seconds: number) => void; setVolume: (v: number) => void; toggleMute: () => void; toggleShuffle: () => void; cycleRepeat: () => void; enqueue: (track: Track) => void; playNext: (track: Track) => void; clearUpcoming: () => void; remove: (key: string) => void; reorder: (from: number, to: number) => void; playIndex: (i: number) => void; setSleep: (minutes: number) => void;
}
export const usePlayer = create<Player>((set, get) => ({
 queue: Array.isArray(saved.queue) ? saved.queue : [], index: typeof saved.index === 'number' ? saved.index : -1, playing: false, time: saved.time || 0, duration: 0, volume: typeof saved.volume === 'number' ? saved.volume : .8, muted: !!saved.muted, shuffle: !!saved.shuffle, repeat: saved.repeat || 'off', error: null, sleepUntil: null,
 playTracks: (tracks, index = 0, shuffle = false) => { if (!tracks.length) return; const selected = tracks[index] || tracks[0]!; let rest = tracks.filter((_, i) => i !== index); if (shuffle) rest = rest.sort(() => Math.random() - .5); const ordered = shuffle ? [selected, ...rest] : tracks; set({queue: ordered.map(makeItem), index: shuffle ? 0 : index, shuffle, error: null}); load(true); },
 toggle: () => { if (!get().queue[get().index]) return; if (audio.paused) { audio.play().catch(e => set({error: `Playback failed: ${e.message}`})); } else audio.pause(); },
 next: (automatic = false) => { const s = get(); if (!s.queue.length) return; if (automatic && s.repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); return; } let n = s.index + 1; if (s.shuffle && s.queue.length > 1) { n = Math.floor(Math.random() * (s.queue.length - 1)); if (n >= s.index) n++; } if (n >= s.queue.length) { if (s.repeat === 'all') n = 0; else { audio.pause(); set({playing:false}); return; } } set({index:n}); load(true); },
 previous: () => { const s = get(); if (audio.currentTime > 3) { audio.currentTime = 0; return; } const n = Math.max(0, s.index - 1); set({index:n}); load(true); },
 seek: seconds => { audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || seconds)); lastTime = audio.currentTime; set({time: audio.currentTime}); },
 setVolume: volume => { const v = Math.max(0, Math.min(1, volume)); audio.volume = v; audio.muted = false; set({volume:v, muted:false}); },
 toggleMute: () => { audio.muted = !get().muted; set({muted:audio.muted}); },
 toggleShuffle: () => set({shuffle:!get().shuffle}),
 cycleRepeat: () => set({repeat:get().repeat === 'off' ? 'all' : get().repeat === 'all' ? 'one' : 'off'}),
 enqueue: track => set({queue:[...get().queue, makeItem(track)]}),
 playNext: track => { const s=get(); const q=[...s.queue];q.splice(Math.max(s.index+1,0),0,makeItem(track));set({queue:q}); },
 clearUpcoming: () => {const s=get(); if(s.index>=0)set({queue:s.queue.slice(0,s.index+1)});else set({queue:[],index:-1});},
 remove: key => { const s = get(); const at = s.queue.findIndex(x => x.key === key); if (at < 0) return; if (at === s.index) { if (s.queue.length === 1) { record(); audio.pause(); audio.removeAttribute('src'); set({queue:[],index:-1,time:0,duration:0}); return; } const q = s.queue.filter(x => x.key !== key); set({queue:q,index:Math.min(at,q.length-1)}); load(true); } else set({queue:s.queue.filter(x=>x.key!==key),index:at<s.index?s.index-1:s.index}); },
 reorder: (from,to) => { const s=get(); if (from===to || from<0 || to<0 || from>=s.queue.length || to>=s.queue.length) return; const current=s.queue[s.index]?.key; const q=[...s.queue]; const [x]=q.splice(from,1); if (!x) return; q.splice(to,0,x); set({queue:q,index:q.findIndex(i=>i.key===current)}); },
 playIndex: index => { if (!get().queue[index]) return; set({index}); load(true); },
 setSleep: minutes => { if (sleepTimeout) clearTimeout(sleepTimeout); if (minutes > 0) { const until=Date.now()+minutes*60000; sleepTimeout=setTimeout(()=>{audio.pause();set({sleepUntil:null});},minutes*60000); set({sleepUntil:until}); } else set({sleepUntil:null}); },
}));
function record() { const track = currentLoaded; if (track && played >= 1) { api.recordPlay({trackId:track.id,msPlayed:Math.round(played*1000),source:'player'}).catch(()=>{}); } played=0; }
let currentLoaded: Track | undefined;
function load(play: boolean) { record(); const s=usePlayer.getState(); const track=s.queue[s.index]?.track; if (!track) return; currentLoaded=track; lastTime=0; audio.src=track.audioUrl; audio.load(); usePlayer.setState({time:0,duration:track.durationMs/1000,error:null}); if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({title:track.title,artist:track.artist,album:track.album || 'SONORA'}); } if (play) audio.play().catch(e=>usePlayer.setState({error:`Playback failed: ${e.message}`})); }
audio.volume=usePlayer.getState().volume; audio.muted=usePlayer.getState().muted;
if (usePlayer.getState().queue[usePlayer.getState().index]) { const s=usePlayer.getState(); currentLoaded=s.queue[s.index]?.track; audio.src=currentLoaded!.audioUrl; audio.addEventListener('loadedmetadata',()=>{ if (saved.time) {audio.currentTime=Math.min(saved.time,audio.duration || saved.time); saved.time=0;} },{once:true}); }
audio.addEventListener('play',()=>usePlayer.setState({playing:true,error:null}));
audio.addEventListener('pause',()=>usePlayer.setState({playing:false}));
audio.addEventListener('durationchange',()=>usePlayer.setState({duration:Number.isFinite(audio.duration)?audio.duration:0}));
audio.addEventListener('timeupdate',()=>{ const t=audio.currentTime; const diff=t-lastTime; if (!audio.paused && diff>0 && diff<2) played+=diff; lastTime=t; usePlayer.setState({time:t}); });
audio.addEventListener('ended',()=>usePlayer.getState().next(true));
audio.addEventListener('error',()=>usePlayer.setState({playing:false,error:'This audio could not be loaded. Please try another track.'}));
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function savePlayer() { const s=usePlayer.getState(); try { localStorage.setItem('sonora.player',JSON.stringify({queue:s.queue,index:s.index,time:s.time,volume:s.volume,muted:s.muted,shuffle:s.shuffle,repeat:s.repeat})); } catch { /* storage may be unavailable */ } }
usePlayer.subscribe(()=>{ if (!saveTimer) saveTimer=setTimeout(()=>{saveTimer=null;savePlayer()},500); });
window.addEventListener('pagehide',()=>{savePlayer();record()});
if ('mediaSession' in navigator) { navigator.mediaSession.setActionHandler('play',()=>usePlayer.getState().toggle()); navigator.mediaSession.setActionHandler('pause',()=>usePlayer.getState().toggle()); navigator.mediaSession.setActionHandler('previoustrack',()=>usePlayer.getState().previous()); navigator.mediaSession.setActionHandler('nexttrack',()=>usePlayer.getState().next()); }
export function getAnalyser(): AnalyserNode | null { try { if (!context) { context=new AudioContext(); const source=context.createMediaElementSource(audio); analyser=context.createAnalyser(); analyser.fftSize=128; source.connect(analyser); analyser.connect(context.destination); } if (context.state==='suspended') void context.resume(); return analyser; } catch { return null; } }
