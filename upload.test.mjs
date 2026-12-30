import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { buildServer } from './server.mjs';
import { wavDuration } from './wav.mjs';
import { phraseRange } from './public/evidence.mjs';
import { checkTranscript } from './public/menu.mjs';

function pcm(seconds) {
  const size = seconds * 16000;
  const bytes = Buffer.alloc(44 + size);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16,16); bytes.writeUInt16LE(1,20); bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(8000,24); bytes.writeUInt32LE(16000,28);
  bytes.writeUInt16LE(2,32); bytes.writeUInt16LE(16,34);
  bytes.write('data',36); bytes.writeUInt32LE(size,40);
  return bytes;
}

test('WAV validation uses sample frames and rejects inconsistent byte counts', () => {
  assert.equal(wavDuration(pcm(30)), 30);
  assert.equal(wavDuration(pcm(1).subarray(0,48)), 0);
  const corrupt = pcm(1);
  corrupt.writeUInt32LE(999, 28);
  assert.equal(wavDuration(corrupt), 0);
});

test('phrase replay needs one matching group of timed words', () => {
  const words = ['बिक्री','के','लिए','३','दबाएँ।'].map((text,i) => ({text,start:i/3,end:(i+1)/3}));
  assert.deepEqual(phraseRange('बिक्री के लिए तीन दबाएँ', words), {start:0,end:5/3});
  assert.equal(phraseRange('बिक्री के लिए दो दबाएँ', words), null);
  assert.equal(phraseRange('बिक्री', [...words,...words]), null);
  assert.equal(phraseRange(undefined, words), null);
});

test('custom switchboard evaluates keys heard from independent English audio', () => {
  const [refund,support,sales] = checkTranscript('en','For refunds, press three. For technical support, press two.',
    ['Sales','Technical support','Refunds']);
  assert.equal(refund.status,'correct');
  assert.equal(refund.phrase,'For refunds, press three');
  assert.equal(support.status,'correct');
  assert.equal(sales.status,'review');
});

test('upload enforces file limits and sends the original audio for timestamped transcription', async t => {
  const good = pcm(1);
  let calls = 0;
  const app = buildServer({getKey:()=> 'test', request:async (url,{body}) => {
    calls++;
    assert.equal(url,'https://api.sarvam.ai/speech-to-text');
    assert.equal(body.get('timestamp_granularity'),'word');
    assert.equal(body.get('language_code'),'en-IN');
    assert.deepEqual(Buffer.from(await body.get('file').arrayBuffer()),good);
    return Response.json({ transcript:'For sales, press one.', words:[{text:'For',start:0,end:0.2}] });
  }});
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>app.close());
  const post = (body,lang='en',type='audio/wav') => fetch('http://127.0.0.1:'+app.address().port+'/api/upload',{
    method:'POST', headers:{'Content-Type':type,'X-Menu-Language':lang}, body
  });
  assert.equal((await post(good,'xx')).status,400);
  assert.equal((await post(good,'en','text/plain')).status,415);
  assert.equal((await post(pcm(31))).status,400);
  assert.equal((await post(Buffer.alloc(8*1024*1024+1))).status,413);
  const result = await (await post(good)).json();
  assert.equal(result.words[0].end,0.2);
  assert.equal(calls,1);
});
