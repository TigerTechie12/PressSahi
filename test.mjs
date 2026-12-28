import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { audit, checkTranscript, examples, routes } from './public/menu.mjs';
import { buildServer } from './server.mjs';

test('seeded Hindi mismatch and clean English baseline', () => {
  const hi = audit('hi',examples.hi);
  assert.equal(hi.passed,2);
  assert.equal(hi.checks[0].destination,'Sales');
  assert.match(hi.prompt,/रिफ़ंड के लिए तीन/);
  assert.equal(audit('en',examples.en).passed,3);
});

test('routes every supported transcript using only its words', () => {
  for (const lang of ['en', 'hi']) for (let n = 0; n < 27; n++) {
    const keys = [1, 3, 9].map(d => Math.floor(n / d) % 3 + 1);
    const menu = audit(lang, keys);
    const heard = checkTranscript(lang, menu.prompt);
    assert.deepEqual(heard.map(row => row.key), keys);
    assert.deepEqual(heard.map(row => row.status), menu.checks.map(row => row.pass ? 'correct' : 'misrouted'));
  }
  const heard = checkTranscript('hi', 'बिक्री के लिए ३ दबाएँ। रिफंड के लिए 3 दबाएं।');
  assert.deepEqual(heard.map(row => row.status), ['misrouted', 'review', 'correct']);
});

test('unclear and contradictory instructions require listening', () => {
  for (const line of ['', 'For refunds, press 1 or 3.', 'For refunds, do not press one.',
    'For refunds, press one. For refunds, press two.', 'For refunds, press 12.']) {
    const [refund] = checkTranscript('en', line);
    assert.equal(refund.status, 'review');
    assert.equal(refund.key, null);
  }
});

test('all 54 script combinations route and repair correctly', () => {
  for (const lang of ['en','hi']) for (let n=0;n<27;n++) {
    const keys = [1,3,9].map(d => Math.floor(n/d)%3+1);
    const result = audit(lang,keys);
    assert.equal(result.passed,keys.filter((k,i) => k===i+1).length);
    result.checks.forEach((c,i) => assert.equal(c.destination,routes[keys[i]-1]));
    assert.equal(audit(lang,result.checks.map(c => c.expectedKey)).passed,3);
  }
});

async function start(t, request, key='test-only') {
  const server=buildServer({getKey:()=>key,request});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  const post=(keys=[3,2,3],headers={})=>fetch(url+'/api/voice',{
    method:'POST',headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify({lang:'hi',keys})
  });
  return {url,post};
}

test('rejects invalid keys, cross-site requests and private file access', async t=>{
  const {post,url}=await start(t,()=>assert.fail());
  for(const keys of [[0,2,3],[2],['1',2,3]]) assert.equal((await post(keys)).status,400);
  assert.equal((await post(undefined,{Origin:'https://example.com'})).status,403);
  assert.equal((await fetch(url+'/.env')).status,404);
  assert.equal((await fetch(url+'/server.mjs')).status,404);
  assert.equal((await fetch(url+'/')).status,200);
});

test('missing key blocks synthesis',async t=>{
  const {post}=await start(t,()=>assert.fail(),'');
  assert.equal((await post()).status,503);
});

test('transcribes the exact WAV, retries errors, and reuses the transcript', async t => {
  const wav = Buffer.alloc(64, 7);
  wav.write('RIFF'); wav.write('WAVE', 8);
  let attempts = 0;
  const { url, post } = await start(t, async (endpoint, init) => {
    if (endpoint.endsWith('/text-to-speech')) return Response.json({ audios: [wav.toString('base64')] });
    assert.equal(endpoint, 'https://api.sarvam.ai/speech-to-text');
    assert.equal(init.headers['api-subscription-key'], 'test-only');
    assert.equal(init.body.get('model'), 'saaras:v4');
    assert.equal(init.body.get('mode'), 'transcribe');
    assert.equal(init.body.get('language_code'), 'hi-IN');
    assert.deepEqual(Buffer.from(await init.body.get('file').arrayBuffer()), wav);
    attempts++;
    if (attempts === 1) return new Response(null, { status: 429 });
    if (attempts === 2) return Response.json({ transcript: ' ' });
    return Response.json({ transcript: 'तीन दबाएँ।' });
  });
  const clip = await (await post()).json();
  const transcribe = (clipId, keys = [3,2,3]) => fetch(url + '/api/transcript', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clipId, lang: 'hi', keys })
  });
  assert.equal((await transcribe('expired')).status, 409);
  assert.equal((await transcribe(clip.id, [1,2,3])).status, 409);
  assert.equal((await transcribe(clip.id)).status, 502);
  assert.equal((await transcribe(clip.id)).status, 502);
  const expected = { clipId: clip.id, model: 'saaras:v4', text: 'तीन दबाएँ।' };
  for (const response of await Promise.all([transcribe(clip.id), transcribe(clip.id)])) {
    assert.deepEqual(await response.json(), expected);
  }
  assert.equal(attempts, 3);
});

test('mock Bulbul request, WAV handling, replay cache and edits',async t=>{
  const seen=[];
  const wav=Buffer.alloc(52);
  wav.write('RIFF'); wav.write('WAVE',8);
  const {post}=await start(t,(url,init)=>{
    seen.push([url,JSON.parse(init.body),init.headers['api-subscription-key']]);
    return Response.json({audios:[wav.toString('base64')]});
  });
  const first=await (await post()).json();
  assert.equal(first.cached,false);
  assert.equal(first.wav,wav.toString('base64'));
  assert.equal((await (await post()).json()).cached,true);
  assert.equal((await post([1,2,3])).status,200);
  assert.equal(seen.length,2);
  assert.equal(seen[0][0],'https://api.sarvam.ai/text-to-speech');
  assert.equal(seen[0][1].model,'bulbul:v4-flash');
  assert.equal(seen[0][1].language_code,'hi-IN');
  assert.equal(seen[0][2],'test-only');
  assert.notEqual(seen[0][1].text,seen[1][1].text);
});

test('sanitizes provider errors and rejects bad audio',async t=>{
  const {post}=await start(t,()=>new Response('private details',{status:401}));
  const r=await post();
  assert.equal(r.status,502);
  assert.doesNotMatch(await r.text(),/private details|test-only/);
  const bad=await start(t,()=>Response.json({audios:['dGVzdA==']}));
  assert.equal((await bad.post()).status,502);
});
