import { mkdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { buildServer, localKey } from './server.mjs';
import { audit, examples } from './public/menu.mjs';

if (!localKey()) {
  console.error('Set SARVAM_API_KEY in .env first. No request made.');
  process.exit(1);
}

const server = buildServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const keys = examples.hi;
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/voice', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({lang: 'hi',keys})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  const { wav, ...synthesis } = result;
  const before = audit('hi', keys);
  const after = audit('hi', before.checks.map(c => c.expectedKey));
  const folder = 'recordings/' + Date.now();
  mkdirSync(folder, {recursive:true});
  writeFileSync(folder + '/hindi.wav', Buffer.from(wav,'base64'));
  writeFileSync(folder + '/checkpoint.json', JSON.stringify({
    scope: 'Live synthesis of original script only. Routing comparison uses seeded keys. Listen to confirm pronunciation.',
    synthesis, before, after
  }, null, 2));
  console.log('Received Sarvam WAV from ' + result.model + '. Listen to ' + folder + '/hindi.wav');
  console.log('Script checks: ' + before.passed + '/3 before, ' + after.passed + '/3 after. See ' + folder + '/checkpoint.json');
} catch (error) {
  console.error('Checkpoint failed. ' + error.message);
  process.exitCode = 1;
} finally {
  server.close();
}
