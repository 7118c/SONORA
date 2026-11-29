/** Audius public API. Provider IDs are validated; gated streams are never bypassed. */
const BASE = 'https://api.audius.co/v1';
const cache = new Map();
const inFlight = new Map();
let requestChain = Promise.resolve();
let nextRequestAt = 0;
let blockedUntil = 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const validId = id => typeof id === 'string' && /^[a-zA-Z0-9]{1,40}$/.test(id);

// Space requests from this server instance so a federated search does not
// burst three Audius endpoints at once. A 429 also pauses the shared queue.
async function waitForRequestSlot() {
 const slot = requestChain.then(async () => {
  const wait = Math.max(blockedUntil, nextRequestAt) - Date.now();
  if (wait > 0) await sleep(wait);
  nextRequestAt = Date.now() + 160;
 });
 requestChain = slot.catch(() => {});
 await slot;
}
function retryDelay(response, attempt) {
 const header = response.headers?.get?.('retry-after');
 if (header) {
  const seconds = Number(header);
  const parsed = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
  if (Number.isFinite(parsed)) return Math.max(0, Math.min(8000, parsed));
 }
 return 800 * (attempt + 1);
}
async function get(path, params = {}) {
 const url = new URL(BASE + path); url.searchParams.set('app_name','SONORA');
 for(const [key,value] of Object.entries(params)) if(value!==undefined&&value!==null)url.searchParams.set(key,String(value));
 const key=url.toString(), hit=cache.get(key);if(hit&&hit.until>Date.now())return hit.data;
 if(inFlight.has(key)) return inFlight.get(key);
 const pending=(async()=>{
  const headers=process.env.AUDIUS_API_KEY?{'x-api-key':process.env.AUDIUS_API_KEY}:{};
  let response;
  for(let attempt=0;attempt<3;attempt++) {
   await waitForRequestSlot();
   response=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
   if(response.status===429) {
    const delay=retryDelay(response,attempt);
    blockedUntil=Math.max(blockedUntil,Date.now()+delay);
    if(attempt<2) continue;
    throw new Error('Audius returned 429 (rate limited after retries; try again shortly)');
   }
   if(!response.ok) throw new Error(`Audius returned ${response.status}`);
   break;
  }
  const length=Number(response.headers?.get?.('content-length')||0);if(length>12_000_000)throw new Error('Audius response too large');
  let json;
  if(response.body && typeof response.body.getReader==='function') {
   const reader=response.body.getReader(),chunks=[];let size=0;
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12_000_000){await reader.cancel();throw new Error('Audius response too large');}chunks.push(value);}
   json=JSON.parse(Buffer.concat(chunks.map(c=>Buffer.from(c)),size).toString('utf8'));
  } else json=await response.json();
  if(!json||!('data' in json))throw new Error('Unexpected Audius response');
  if(cache.size>=200)cache.delete(cache.keys().next().value);cache.set(key,{data:json.data,until:Date.now()+120000});return json.data;
 })();
 inFlight.set(key,pending);
 try{return await pending;}finally{inFlight.delete(key);}
}
export function mapAudius(t) {
 const playable=t.is_available!==false&&t.is_streamable===true&&t.is_stream_gated!==true&&t.access?.stream!==false;
 return {provider:'audius',providerId:String(t.id),id:`audius_${t.id}`,title:String(t.title||'Untitled'),artist:String(t.user?.name||'Unknown artist'),artistId:String(t.user?.id||''),artistVerified:!!t.user?.is_verified,album:t.album_backlink?.playlist_name||null,durationMs:Math.max(1,Number(t.duration||0)*1000),genre:String(t.genre||''),releaseDate:t.release_date||null,artworkUrl:t.artwork?.['480x480']||t.artwork?.['150x150']||null,playbackType:playable?'full':'unavailable',playable,providerUrl:t.permalink?`https://audius.co${t.permalink}`:null};
}
export function mapArtist(u){return {provider:'audius',id:String(u.id),name:String(u.name||''),handle:String(u.handle||''),bio:String(u.bio||''),verified:!!u.is_verified,artworkUrl:u.profile_picture?.['480x480']||null,providerUrl:u.handle?`https://audius.co/${encodeURIComponent(u.handle)}`:null};}
export function mapRelease(p){return {provider:'audius',id:String(p.id),title:String(p.playlist_name||'Untitled'),artist:String(p.user?.name||''),artistId:String(p.user?.id||p.user_id||''),artworkUrl:p.artwork?.['480x480']||null,providerUrl:p.permalink?`https://audius.co${p.permalink}`:null,isAlbum:!!p.is_album,releaseDate:p.release_date||null,trackCount:p.track_count??null};}
const normalize=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function relevance(q,...fields) {
 const needle=normalize(q); if(!needle)return 0; const compact=s=>s.replace(/\s+/g,'');
 const normalized=fields.map(normalize); if(normalized.some(field=>field===needle))return 5;
 if(normalized.some(field=>field.includes(needle)))return 3;
 if(compact(needle).length>=4 && normalized.some(field=>compact(field).includes(compact(needle))))return 2;
 return 0;
}
const ranked=(q,items,fields)=>items.map((item,i)=>({item,i,score:relevance(q,...fields(item))})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.item);
const checked=id=>{if(!validId(id))throw new Error('Invalid provider ID');return id};
export const audius={
 search:async q=>(await get('/tracks/search',{query:q,limit:20})).map(mapAudius),
 artists:async q=>(await get('/users/search',{query:q,limit:8})).map(mapArtist),
 async searchPage(q,{type='all',limit=20,offset=0}={}) {
  const jobs=[];
  if(type==='all'||type==='tracks')jobs.push(['tracks',()=>get('/tracks/search',{query:q,limit,offset})]);
  if(type==='all'||type==='artists')jobs.push(['artists',()=>get('/users/search',{query:q,limit,offset})]);
  if(type==='all'||type==='albums'||type==='playlists')jobs.push(['releases',()=>get('/playlists/search',{query:q,limit,offset})]);
  const settled=await Promise.allSettled(jobs.map(([,fn])=>fn()));
  const out={provider:'audius',tracks:[],artists:[],albums:[],playlists:[],errors:[],hasMore:false,offset,limit};
  settled.forEach((res,i)=>{const kind=jobs[i][0];if(res.status==='rejected'){out.errors.push(`${kind}: ${res.reason?.message||'Unavailable'}`);return;}const raw=Array.isArray(res.value)?res.value:[];if(raw.length>=limit)out.hasMore=true;
   if(kind==='tracks')out.tracks=ranked(q,raw.map(mapAudius),x=>[x.title,x.artist]);
   if(kind==='artists')out.artists=ranked(q,raw.map(mapArtist),x=>[x.name,x.handle]);
   if(kind==='releases'){const items=ranked(q,raw.map(mapRelease),x=>[x.title,x.artist]);out.albums=items.filter(x=>x.isAlbum);out.playlists=items.filter(x=>!x.isAlbum);}
  });
  return out;
 },
 trending:async(genre)=>(await get('/tracks/trending',{limit:12,genre})).map(mapAudius),
 track:async id=>mapAudius(await get(`/tracks/${checked(id)}`)),
 artist:async id=>mapArtist(await get(`/users/${checked(id)}`)),
 artistTracks:async(id,offset=0,limit=20)=>(await get(`/users/${checked(id)}/tracks`,{limit,offset})).map(mapAudius),
 artistAlbums:async(id,offset=0,limit=20)=>(await get(`/users/${checked(id)}/albums`,{limit,offset})).map(mapRelease),
 related:async id=>(await get(`/users/${checked(id)}/related`,{limit:8,offset:0})).map(mapArtist),
 release:async id=>{let d=await get(`/playlists/${checked(id)}`);return mapRelease(Array.isArray(d)?d[0]:d)},
 releaseTracks:async id=>(await get(`/playlists/${checked(id)}/tracks`)).map(mapAudius),
};
