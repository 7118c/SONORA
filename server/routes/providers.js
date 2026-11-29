import { Router } from 'express';
import { audius, validId } from '../providers/audius.js';
import { apple } from '../providers/apple.js';
import { searchLocal } from './search.js';
import { db, getTrackById, nowIso } from '../db/index.js';
import { asyncHandler, badRequest, ApiError } from '../http.js';
const router=Router();
router.get('/status',(_req,res)=>res.json({providers:[{id:'local',available:true},{id:'audius',available:true,note:'Public API; individual tracks may be gated'},{id:'apple',available:apple.configured,note:apple.configured?'Catalog only; subscriber playback not implemented':'Developer token required'},{id:'spotify',available:false,note:'Not connected'}]}));
const options=req=>{const offset=Number(req.query.offset??0), limit=Number(req.query.limit??20);if(!Number.isInteger(offset)||offset<0||offset>1000||!Number.isInteger(limit)||limit<1||limit>25)throw badRequest('Invalid pagination');const type=String(req.query.type||'all');if(!['all','tracks','artists','albums','playlists'].includes(type))throw badRequest('Invalid type');const storefront=String(req.query.storefront||process.env.APPLE_MUSIC_STOREFRONT||'ph').toLowerCase();if(!/^[a-z]{2}$/.test(storefront))throw badRequest('Invalid storefront');return {offset,limit,type,storefront}};
router.get('/search',asyncHandler(async(req,res)=>{
 const q=String(req.query.q||'').trim(), provider=String(req.query.provider||'audius');if(q.length<2||q.length>100)throw badRequest('Search must be 2–100 characters');const o=options(req);
 try {if(provider==='audius')return res.json(await audius.searchPage(q,o));if(provider==='apple')return res.json(await apple.searchPage(q,o));throw badRequest('Unknown provider');}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(502,e.message||'Provider unavailable');}
}));
// Provider failures are isolated. A missing token or rate limit never hides other results.
router.get('/federated',asyncHandler(async(req,res)=>{
 const q=String(req.query.q||'').trim();if(q.length<2||q.length>100)throw badRequest('Search must be 2–100 characters');const o=options(req);
 const requested=String(req.query.provider||'all');if(!['all','local','audius','apple'].includes(requested))throw badRequest('Unknown provider');
 const names=requested==='all'?['local','audius','apple']:[requested];const settled=await Promise.allSettled(names.map(name=>Promise.resolve().then(()=>name==='local'?searchLocal(q,o.type,o.limit,o.offset,req.user?.id||null):name==='audius'?audius.searchPage(q,o):apple.searchPage(q,o))));
 res.json({query:q,offset:o.offset,limit:o.limit,providers:names.map((name,i)=>settled[i].status==='fulfilled'?{id:name,status:'ok',...settled[i].value}:{id:name,status:name==='apple'&&!apple.configured?'disconnected':'error',error:settled[i].reason?.message||'Provider unavailable'})});
}));
router.get('/audius/trending',asyncHandler(async(req,res)=>{try{const genre=String(req.query.genre||'');if(genre.length>40)throw badRequest('Invalid genre');res.json({provider:'audius',tracks:await audius.trending(genre||undefined)})}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(502,e.message||'Audius unavailable')}}));
router.get('/:provider/artists/:id',asyncHandler(async(req,res)=>{
 const {provider,id}=req.params,o=options(req);try{
 if(provider==='audius'){if(!validId(id))throw badRequest('Invalid ID');const parts=await Promise.allSettled([audius.artist(id),audius.artistTracks(id,o.offset,o.limit),audius.artistAlbums(id,o.offset,o.limit),audius.related(id)]);if(parts[0].status==='rejected')throw parts[0].reason;const val=i=>parts[i].status==='fulfilled'?parts[i].value:[];return res.json({artist:val(0),tracks:val(1),albums:val(2),related:val(3),hasMore:val(1).length===o.limit||val(2).length===o.limit,errors:parts.slice(1).filter(x=>x.status==='rejected').map(x=>x.reason?.message||'Unavailable')})}
 if(provider==='apple'){const parts=await Promise.allSettled([apple.artist(id,o.storefront),apple.artistTopSongs(id,o.storefront),apple.artistAlbums(id,o.offset,o.limit,o.storefront)]);if(parts[0].status==='rejected')throw parts[0].reason;return res.json({artist:parts[0].value,tracks:parts[1].status==='fulfilled'&&o.offset===0?parts[1].value:[],albums:parts[2].status==='fulfilled'?parts[2].value.items:[],related:[],hasMore:parts[2].status==='fulfilled'&&parts[2].value.hasMore,errors:parts.slice(1).filter(x=>x.status==='rejected').map(x=>x.reason?.message||'Unavailable')})}
 throw badRequest('Unknown provider');}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(502,e.message||'Provider unavailable')}
}));
router.get('/:provider/:kind/:id',asyncHandler(async(req,res)=>{
 const {provider,kind,id}=req.params,o=options(req);if(!['albums','playlists'].includes(kind))throw badRequest('Unknown resource');try{
 if(provider==='audius'){if(!validId(id))throw badRequest('Invalid ID');const [release,tracks]=await Promise.all([audius.release(id),audius.releaseTracks(id)]);return res.json({release,tracks:tracks.slice(o.offset,o.offset+o.limit),hasMore:o.offset+o.limit<tracks.length})}
 if(provider==='apple'){const [release,page]=await Promise.all([apple.release(id,kind,o.storefront),apple.releaseTracks(id,kind,o.offset,o.limit,o.storefront)]);return res.json({release,tracks:page.items,hasMore:page.hasMore})}throw badRequest('Unknown provider');
 }catch(e){if(e instanceof ApiError)throw e;throw new ApiError(502,e.message||'Provider unavailable')}
}));
router.post('/audius/:id/resolve',asyncHandler(async(req,res)=>{
 const id=req.params.id;if(!validId(id))throw badRequest('Invalid Audius ID');let t;try{t=await audius.track(id)}catch(e){throw new ApiError(502,e.message||'Audius unavailable')};
 if(!t.playable)throw new ApiError(403,'This Audius track is gated or unavailable.');
 const artistId=t.artistId ? `audius_${t.artistId}` : `audius_artist_${id}`, now=nowIso();
 db.transaction(()=>{
 db.prepare(`INSERT INTO artists (id,name,bio,genres,accent,created_at) VALUES (?,?,?, ?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name`).run(artistId,t.artist,'Audius artist','[]','#B69CFF',now);
 db.prepare(`INSERT INTO tracks (id,title,artist_id,duration_ms,genre,release_date,audio_url,artwork_url,source,created_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,duration_ms=excluded.duration_ms,artwork_url=excluded.artwork_url`).run(t.id,t.title,artistId,t.durationMs,t.genre,t.releaseDate,`https://api.audius.co/v1/tracks/${id}/stream?app_name=SONORA`,t.artworkUrl,'audius',now);
 })();res.json({track:getTrackById(t.id)});
}));
export default router;
