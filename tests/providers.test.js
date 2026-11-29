import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapAudius, validId, audius} from '../server/providers/audius.js';
import {apple} from '../server/providers/apple.js';

test('Audius normalization requires explicit streamability and never unlocks gated tracks',()=>{
 const raw={id:'abc123',title:'A song',duration:75,user:{id:'user7',name:'An artist'},is_available:true,is_streamable:true,is_stream_gated:false,artwork:{'480x480':'https://example.test/cover.jpg'}};
 const open=mapAudius(raw);assert.equal(open.playable,true);assert.equal(open.id,'audius_abc123');assert.equal(open.artist,'An artist');assert.equal(open.artistVerified,false);assert.equal(open.durationMs,75000);
 assert.equal(mapAudius({...raw,is_stream_gated:true}).playable,false);
 assert.equal(mapAudius({...raw,access:{stream:false}}).playable,false);
 assert.equal(mapAudius({...raw,is_streamable:undefined}).playable,false);
 assert.equal(validId('../private'),false);
});
test('provider requests use the official API and handle errors',async()=>{
 const original=globalThis.fetch;
 try {let called='';globalThis.fetch=async(url)=>{called=String(url);return {ok:true,json:async()=>({data:{id:'testABC123',title:'Test',duration:2,is_streamable:false,user:{id:'artist',name:'Test'}}})}};
 const result=await audius.track('testABC123');assert.equal(result.playable,false);assert.match(called,/^https:\/\/api\.audius\.co\/v1\/tracks\/testABC123/);
 globalThis.fetch=async()=>({ok:false,status:503});await assert.rejects(()=>audius.track('otherId123'),/503/);
 }finally{globalThis.fetch=original}
});
test('Apple is explicitly disconnected without a developer token',async()=>{const token=process.env.APPLE_MUSIC_DEVELOPER_TOKEN;try{delete process.env.APPLE_MUSIC_DEVELOPER_TOKEN;assert.equal(apple.configured,false);await assert.rejects(()=>apple.search('artist'),/not configured/)}finally{if(token)process.env.APPLE_MUSIC_DEVELOPER_TOKEN=token}});

test('Audius paging filters irrelevant fuzzy matches and keeps partial successes',async()=>{
 const original=globalThis.fetch;
 try {
  globalThis.fetch=async url=>{const u=new URL(url);if(u.pathname.endsWith('/users/search'))return {ok:false,status:503};
   if(u.pathname.endsWith('/tracks/search'))return {ok:true,json:async()=>({data:[{id:'AAA1',title:'Hev Abi - Headshot',duration:80,user:{name:'Uploader'},is_streamable:true,is_stream_gated:false},{id:'BBB2',title:'Unrelated cabin fever',duration:80,user:{name:'Someone'},is_streamable:true}]})};
   return {ok:true,json:async()=>({data:[]})};};
  const d=await audius.searchPage('Hev Abi',{type:'all',limit:2,offset:20});assert.equal(d.tracks.length,1);assert.equal(d.tracks[0].artist,'Uploader');assert.equal(d.hasMore,true);assert.match(d.errors.join(' '),/503/);
  const {relevance}=await import('../server/providers/audius.js');assert.equal(relevance('Al James','Corey James Ft. HENKO','Al Sharif'),0);assert.ok(relevance('Hev Abi','HEVABI - Headshot')>0);
 } finally {globalThis.fetch=original}
});
test('Apple search passes storefront and offset and respects provider next links',async()=>{
 const original=globalThis.fetch,token=process.env.APPLE_MUSIC_DEVELOPER_TOKEN;
 try {process.env.APPLE_MUSIC_DEVELOPER_TOKEN='unit-test-token';let called='';globalThis.fetch=async url=>{called=String(url);return {ok:true,json:async()=>({results:{songs:{data:[{id:'123',attributes:{name:'A',artistName:'B',durationInMillis:30000}}],next:'/next'}}})}};
 const page=await apple.searchPage('A',{type:'tracks',limit:20,offset:20,storefront:'ph'});assert.match(called,/catalog\/ph\/search/);assert.match(called,/offset=20/);assert.equal(page.hasMore,true);assert.equal(page.tracks[0].playable,false);assert.equal(page.tracks[0].playbackType,'subscriber');
 }finally{globalThis.fetch=original;if(token===undefined)delete process.env.APPLE_MUSIC_DEVELOPER_TOKEN;else process.env.APPLE_MUSIC_DEVELOPER_TOKEN=token}
});


test('Audius retries rate-limited requests using Retry-After instead of failing immediately',async()=>{
 const original=globalThis.fetch;let attempts=0;
 try {
  globalThis.fetch=async()=>{attempts++;if(attempts===1)return {ok:false,status:429,headers:{get:()=> '0'}};return {ok:true,headers:{get:()=>null},json:async()=>({data:[]})};};
  const result=await audius.trending('Nocturne Retry Test');
  assert.deepEqual(result,[]);assert.equal(attempts,2);
 } finally {globalThis.fetch=original;}
});
