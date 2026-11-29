import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const temp = mkdtempSync(path.join(tmpdir(), 'sonora-test-'));
const port = 18000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;
let server;
async function start() {
  server = spawn(process.execPath, ['server/index.js'], { env: {...process.env, PORT:String(port), HOST:'127.0.0.1', SONORA_DATA_DIR:temp, SONORA_UPLOAD_DIR:path.join(temp,'uploads')}, stdio:['ignore','pipe','pipe'] });
  let logs=''; server.stdout.on('data', d=>logs+=d); server.stderr.on('data',d=>logs+=d);
  for(let i=0;i<100;i++) { try { if((await fetch(base+'/api/health')).ok) return; } catch {} await new Promise(r=>setTimeout(r,50)); }
  throw new Error('Server failed to start: '+logs);
}
async function stop(){ if(!server || server.exitCode!==null) return; const done=new Promise(r=>server.once('exit',r));server.kill('SIGTERM');await done; }
async function call(endpoint, options={}) {
  const headers = {...options.headers};
  if(options.token) headers.Authorization = `Bearer ${options.token}`;
  if(options.body && !(options.body instanceof FormData)) headers['Content-Type']='application/json';
  const res=await fetch(base+'/api'+endpoint,{method:options.method||'GET',headers,body:options.body instanceof FormData?options.body:options.body?JSON.stringify(options.body):undefined});
  return {status:res.status, data:await res.json()};
}

test('catalog, authentication, playlists, privacy, uploads, and persistence', async t => {
  t.after(async()=>{await stop();rmSync(temp,{recursive:true,force:true})});
  await start();
  let r=await call('/tracks?limit=50'); assert.equal(r.status,200); assert.equal(r.data.tracks.length,39); const [a,b]=r.data.tracks; assert.ok(a.audioUrl.endsWith('.mp3'));
  const media=await fetch(base+a.audioUrl,{headers:{Range:'bytes=0-1023'}});assert.equal(media.status,206);assert.equal((await media.arrayBuffer()).byteLength,1024);
  r=await call('/search?q=rain');assert.equal(r.status,200);assert.ok(r.data.total>0);
  r=await call('/search/suggest?q=rain');assert.ok(r.data.suggestions.length>0);
  r=await call('/providers/status');assert.equal(r.status,200);assert.ok(r.data.providers.some(p=>p.id==='audius'));
  r=await call('/providers/federated?q=rain&provider=local&type=tracks&offset=0&limit=2');assert.equal(r.status,200);assert.ok(r.data.providers[0].tracks.length);
  r=await call('/providers/federated?q=rain&provider=apple');assert.equal(r.status,200);assert.equal(r.data.providers[0].status,'disconnected');
  r=await call('/providers/federated?q=rain&offset=-1');assert.equal(r.status,400);
  r=await call('/providers/audius/not-valid!/resolve',{method:'POST'});assert.equal(r.status,400);
  r=await call('/discover/home');assert.ok(r.data.editorialPlaylists.length>0);const editorial=r.data.editorialPlaylists[0].id;
  r=await call('/auth/signup',{method:'POST',body:{email:'test@example.com',password:'secure-password',displayName:'Test'}});assert.equal(r.status,201);const token=r.data.token;
  r=await call('/auth/login',{method:'POST',body:{email:'test@example.com',password:'bad-password'}});assert.equal(r.status,401);
  r=await call('/auth/login',{method:'POST',body:{email:'test@example.com',password:'secure-password'}});assert.equal(r.status,200);
  r=await call('/playlists/'+editorial+'/duplicate',{method:'POST',token});assert.equal(r.status,201);assert.ok(r.data.playlist.id);
  r=await call('/likes/'+a.id,{method:'PUT',token});assert.equal(r.status,200);
  r=await call('/likes',{token});assert.ok(r.data.tracks.some(x=>x.id===a.id));
  r=await call('/playlists',{method:'POST',token,body:{title:'Secret playlist unicorn',isPublic:false,accent:'#224466'}});assert.equal(r.status,201);const id=r.data.playlist.id;
  r=await call('/playlists/'+id+'/tracks',{method:'POST',token,body:{trackIds:[a.id,b.id]}});assert.equal(r.data.added,2);
  r=await call('/playlists/'+id+'/reorder',{method:'PUT',token,body:{trackIds:[b.id,a.id]}});assert.deepEqual(r.data.playlist.tracks.map(x=>x.id),[b.id,a.id]);
  r=await call('/playlists/'+id,{method:'PATCH',token,body:{description:'changed'}});assert.equal(r.data.playlist.description,'changed');
  r=await call('/search?q=unicorn',{token});assert.equal(r.data.playlists.length,1);
  r=await call('/search?q=unicorn');assert.equal(r.data.playlists.length,0);
  r=await call('/playlists/'+id);assert.equal(r.status,404);
  r=await call('/history',{method:'POST',token,body:{trackId:a.id,msPlayed:9000}});assert.equal(r.status,201);
  r=await call('/preferences',{method:'PUT',token,body:{accentColor:'#123456'}});assert.equal(r.data.preferences.accentColor,'#123456');
  const sample = new Uint8Array(44+32000);const view=new DataView(sample.buffer);const str=(o,s)=>[...s].forEach((c,i)=>sample[o+i]=c.charCodeAt(0));str(0,'RIFF');view.setUint32(4,36+32000,true);str(8,'WAVE');str(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,32000,true);
  const form=new FormData();form.append('audio',new Blob([sample],{type:'audio/wav'}),'test.wav');form.append('durationMs','1000');r=await call('/uploads',{method:'POST',token,body:form});assert.equal(r.status,201);const uploaded=r.data.track.id;const uploadUrl=r.data.track.audioUrl;
  assert.equal((await fetch(base+uploadUrl)).status,404);assert.equal((await fetch(base+uploadUrl,{headers:{Authorization:`Bearer ${token}`,Range:'bytes=0-10'}})).status,206);
  assert.equal((await call('/tracks/'+uploaded)).status,404);assert.equal((await call('/tracks/'+uploaded,{token})).status,200);
  assert.equal((await call('/search?q=test.wav')).data.tracks.length,0);
  assert.ok(!(await call('/tracks')).data.tracks.some(t=>t.id===uploaded));
  r=await call('/playlists',{method:'POST',token,body:{title:'Upload playlist',isPublic:true}});const uploadList=r.data.playlist.id;
  r=await call('/playlists/'+uploadList+'/tracks',{method:'POST',token,body:{trackIds:[uploaded]}});assert.equal(r.data.added,1);
  r=await call('/playlists/'+uploadList);assert.equal(r.data.tracks.length,0);
  r=await call('/playlists/'+uploadList,{token});assert.equal(r.data.tracks.length,1);
  const forged=new FormData();forged.append('audio',new Blob(['<html>evil</html>'],{type:'audio/wav'}),'fake.wav');assert.equal((await call('/uploads',{method:'POST',token,body:forged})).status,400);
  assert.equal((await fetch(base+uploadUrl.replace('/uploads/', '/%75ploads/'))).status,404);
  r=await call('/uploads/'+uploaded,{method:'PATCH',token,body:{isPublic:true}});assert.equal(r.status,200);assert.equal((await fetch(base+uploadUrl)).status,200);
  r=await call('/uploads/'+uploaded,{method:'PATCH',token,body:{isPublic:false}});assert.equal(r.status,200);assert.equal((await fetch(base+uploadUrl)).status,404);
  r=await call('/preferences',{method:'PUT',token,headers:{Origin:'https://evil.example'},body:{accentColor:'#222222'}});assert.equal(r.status,403);
  r=await call('/uploads',{token});assert.ok(r.data.tracks.some(x=>x.id===uploaded));
  r=await call('/uploads/'+uploaded,{method:'DELETE',token});assert.equal(r.status,200);
  await stop();await start();
  r=await call('/playlists/'+id,{token});assert.equal(r.status,200);assert.deepEqual(r.data.tracks.map(x=>x.id),[b.id,a.id]);
  r=await call('/likes',{token});assert.ok(r.data.tracks.some(x=>x.id===a.id));
  r=await call('/preferences',{token});assert.equal(r.data.preferences.accentColor,'#123456');
  r=await call('/playlists/'+id+'/tracks/'+b.id,{method:'DELETE',token});assert.equal(r.status,200);
  r=await call('/playlists/'+id,{method:'DELETE',token});assert.equal(r.status,200);
  r=await call('/likes/'+a.id,{method:'DELETE',token});assert.equal(r.status,200);
  r=await call('/auth/password',{method:'POST',token,body:{currentPassword:'secure-password',newPassword:'new-password'}});assert.equal(r.status,200);
  r=await call('/auth/login',{method:'POST',body:{email:'test@example.com',password:'new-password'}});assert.equal(r.status,200);
});
