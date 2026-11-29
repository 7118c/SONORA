/** Apple Music catalog only. Subscriber playback requires MusicKit and user consent. */
const art=a=>a?.url?.replace('{w}','480').replace('{h}','480')||null;
const store=s=>/^[a-z]{2}$/i.test(s||'')?s.toLowerCase():(/^[a-z]{2}$/i.test(process.env.APPLE_MUSIC_STOREFRONT||'')?process.env.APPLE_MUSIC_STOREFRONT.toLowerCase():'ph');
const safeId=id=>{if(!/^[A-Za-z0-9.-]{1,80}$/.test(id))throw new Error('Invalid Apple Music ID');return id};
async function get(path,params={}){
 if(!process.env.APPLE_MUSIC_DEVELOPER_TOKEN)throw new Error('Apple Music developer token not configured');
 const u=new URL(`https://api.music.apple.com/v1/catalog/${path}`);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
 const res=await fetch(u,{headers:{Authorization:`Bearer ${process.env.APPLE_MUSIC_DEVELOPER_TOKEN}`},signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw new Error(`Apple Music returned ${res.status}${res.status===401?' (invalid or expired developer token)':''}`);return res.json();
}
const track=t=>({provider:'apple',providerId:t.id,id:`apple_${t.id}`,title:t.attributes?.name||'Untitled',artist:t.attributes?.artistName||'Unknown artist',artistId:t.relationships?.artists?.data?.[0]?.id||'',album:t.attributes?.albumName||null,durationMs:t.attributes?.durationInMillis||0,genre:t.attributes?.genreNames?.[0]||'',releaseDate:t.attributes?.releaseDate||null,artworkUrl:art(t.attributes?.artwork),playbackType:'subscriber',playable:false,providerUrl:t.attributes?.url||null});
const artist=a=>({provider:'apple',id:a.id,name:a.attributes?.name||'',artworkUrl:art(a.attributes?.artwork),providerUrl:a.attributes?.url||null,bio:''});
const release=a=>({provider:'apple',id:a.id,title:a.attributes?.name||'Untitled',artist:a.attributes?.artistName||a.attributes?.curatorName||'',artworkUrl:art(a.attributes?.artwork),providerUrl:a.attributes?.url||null,isAlbum:a.type==='albums',releaseDate:a.attributes?.releaseDate||null,trackCount:a.attributes?.trackCount||null});
export const apple={
 get configured(){return Boolean(process.env.APPLE_MUSIC_DEVELOPER_TOKEN)},
 async search(q){return this.searchPage(q)},
 async searchPage(q,{type='all',limit=20,offset=0,storefront}={}){
  const typeMap={tracks:'songs',artists:'artists',albums:'albums',playlists:'playlists'};
  const types=type==='all'?'songs,artists,albums,playlists':typeMap[type];if(!types)return {provider:'apple',tracks:[],artists:[],albums:[],playlists:[],hasMore:false,errors:[]};
  const data=await get(`${store(storefront)}/search`,{term:q,types,limit,offset}), r=data.results||{};
  return {provider:'apple',tracks:(r.songs?.data||[]).map(track),artists:(r.artists?.data||[]).map(artist),albums:(r.albums?.data||[]).map(release),playlists:(r.playlists?.data||[]).map(release),hasMore:Object.values(r).some(x=>!!x?.next),errors:[],offset,limit};
 },
 async artist(id,storefront){const d=await get(`${store(storefront)}/artists/${safeId(id)}`);if(!d.data?.[0])throw new Error('Artist not found');return artist(d.data[0])},
 async artistAlbums(id,offset=0,limit=20,storefront){const d=await get(`${store(storefront)}/artists/${safeId(id)}/albums`,{limit,offset});return {items:(d.data||[]).map(release),hasMore:!!d.next}},
 async artistTopSongs(id,storefront){const d=await get(`${store(storefront)}/artists/${safeId(id)}/view/top-songs`,{limit:20});return (d.data||[]).map(track)},
 async release(id,kind,storefront){const resource=kind==='playlists'?'playlists':'albums';const d=await get(`${store(storefront)}/${resource}/${safeId(id)}`);if(!d.data?.[0])throw new Error('Release not found');return release(d.data[0])},
 async releaseTracks(id,kind,offset=0,limit=20,storefront){const resource=kind==='playlists'?'playlists':'albums';const d=await get(`${store(storefront)}/${resource}/${safeId(id)}/tracks`,{limit,offset});return {items:(d.data||[]).filter(x=>x.type==='songs').map(track),hasMore:!!d.next}},
};
