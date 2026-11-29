import React, {useEffect, useRef, useState} from 'react';
import { X, Play, Pause, SkipBack, SkipForward, Music2, ListMusic, ChevronDown } from 'lucide-react';
import { usePlayer } from '../audio/player';
import { formatTime } from '../lib/utils';

/** View of the persistent player: it never creates or remounts audio. */
export function NowPlaying({onClose}:{onClose:()=>void}) {
 const s=usePlayer(); const track=s.queue[s.index]?.track;
 const active=track?.lyrics?.reduce((last,line,i)=>s.time>=line.time?i:last,-1) ?? -1;
 const activeRef=useRef<HTMLButtonElement>(null); const [follow,setFollow]=useState(true);
 useEffect(()=>{setFollow(true)},[track?.id]);
 useEffect(()=>{if(follow && active>=0)activeRef.current?.scrollIntoView({block:'center',behavior:'smooth'})},[active,follow]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[onClose]);
 if(!track)return null;
 return <div className="now-overlay" role="dialog" aria-modal="true" aria-label="Now playing and lyrics" style={{'--cover':track.albumAccent||track.artistAccent||'#6d5a91'} as React.CSSProperties}>
  <header className="now-overlay-head"><div><span className="eyebrow">NOW PLAYING</span><strong>{track.source==='audius'?'AUDIUS':'SONORA'}</strong></div><button aria-label="Close now playing" onClick={onClose}><ChevronDown size={23}/></button></header>
  <div className="now-overlay-body"><div className="now-overlay-track"><div className="now-overlay-art">{track.artworkUrl?<img src={track.artworkUrl} alt=""/>:<Music2 size={70} strokeWidth={1}/>}</div><div className="now-track-meta"><div><h2>{track.title}</h2><p>{track.artist}{track.album?` · ${track.album}`:''}</p></div></div><div className="overlay-progress"><span>{formatTime(s.time*1000)}</span><input type="range" aria-label="Seek in now playing" min="0" max={s.duration||track.durationMs/1000||1} step="0.1" value={Math.min(s.time,s.duration||track.durationMs/1000||1)} onChange={e=>s.seek(Number(e.target.value))}/><span>{formatTime((s.duration||track.durationMs/1000)*1000)}</span></div><div className="overlay-controls"><button aria-label="Previous track" onClick={s.previous}><SkipBack fill="currentColor"/></button><button className="overlay-play" aria-label={s.playing?'Pause track':'Play track'} onClick={s.toggle}>{s.playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button><button aria-label="Next track" onClick={()=>s.next()}><SkipForward fill="currentColor"/></button></div></div>
  <div className="lyrics-card"><div className="lyrics-card-head"><div><span className="eyebrow">FOLLOW ALONG</span><h3>Lyrics</h3></div><div>{!follow&&track.lyrics?.length?<button className="follow-btn" onClick={()=>setFollow(true)}>Follow lyrics</button>:null}</div></div>{track.lyrics?.length?<><p className="lyrics-note">Timed accompanying text · tap a line to seek</p><div className="lyrics-scroll" onWheel={()=>setFollow(false)} onTouchMove={()=>setFollow(false)}>{track.lyrics.map((line,i)=><button key={`${i}-${line.time}`} ref={i===active?activeRef:null} className={`lyric-line ${i===active?'lit':''}`} onClick={()=>{s.seek(line.time);setFollow(true)}}>{line.text}</button>)}</div></>:<div className="lyrics-empty"><ListMusic size={30}/><h4>No lyrics available</h4><p>We don’t have authorized lyrics for this track. You can keep listening while you explore.</p></div>}</div></div><button className="overlay-close-mobile" onClick={onClose}><X size={16}/> Close</button>
 </div>;
}
