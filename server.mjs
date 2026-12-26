import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { audit, languages } from './public/menu.mjs';

const assets = new Map([
  ['/', 'index.html'], ['/style.css', 'style.css'], ['/app.mjs', 'app.mjs'], ['/menu.mjs', 'menu.mjs']
]);
const model = 'bulbul:v4-flash';
const endpoint = 'https://api.sarvam.ai/text-to-speech';

export function localKey() {
  if (process.env.SARVAM_API_KEY?.trim()) return process.env.SARVAM_API_KEY.trim();
  try {
    const config = readFileSync(new URL('.env', import.meta.url), 'utf8');
    return parseEnv(config).SARVAM_API_KEY?.trim() || '';
  } catch { return ''; }
}

export function buildServer({ getKey = localKey, request = fetch } = {}) {
  // There are only 54 possible scripts. Replays of the same script cost no credits.
  const audio = new Map();
  return createServer(async (req, res) => {
    const send = (code, body, type = 'application/json') => {
      res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'" });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    const fail = (code, error) => send(code, { error });
    const host = req.headers.host;
    if (!['127.0.0.1','localhost'].some(h => host === h + ':' + req.socket.localPort) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return fail(403, 'Local requests only.');
    }
    try {
      if (req.method === 'GET' && assets.has(req.url)) {
        const name = assets.get(req.url);
        const file = readFileSync(new URL('./public/' + name, import.meta.url));
        const type = name.endsWith('css') ? 'text/css' : name.endsWith('html') ? 'text/html' : 'text/javascript';
        return send(200, file, type + '; charset=utf-8');
      }
      if (req.method === 'GET' && req.url === '/api/status') {
        return send(200, { configured: Boolean(getKey()), model });
      }
      if (req.method !== 'POST' || req.url !== '/api/voice') return fail(404, 'Not found.');
      if (req.headers['content-type'] !== 'application/json') return fail(415, 'Expected JSON.');
      let raw = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        raw += part;
        if (raw.length > 512) return fail(413, 'Request too large.');
      }
      let menu;
      try {
        const { lang, keys } = JSON.parse(raw);
        menu = audit(lang, keys);
      } catch { return fail(400, 'Invalid menu.'); }
      const key = getKey();
      if (!key) return fail(503, 'Add SARVAM_API_KEY to .env, then press Generate voice again.');
      const { lang, prompt } = menu;
      if (audio.has(prompt)) return send(200, { ...audio.get(prompt), cached: true });
      const result = await request(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25000),
        headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: prompt, language_code: languages[lang],
          model, speaker: 'shubh_enhi_ads', output_audio_codec: 'wav' })
      });
      if (!result.ok) {
        const message = { 401: 'Check the API key.', 403: 'Check key permissions.',
          402: 'Check your credit balance.', 429: 'Rate limited. Try again later.' };
        return fail(502, 'Sarvam HTTP ' + result.status + '. ' + (message[result.status] || 'Check model access and retry.'));
      }
      const data = await result.json();
      const wav = Buffer.from(data.audios?.[0] || '', 'base64');
      if (wav.length <= 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
        return fail(502, 'The response did not contain WAV audio.');
      }
      const clip = { model, lang, prompt, wav: wav.toString('base64'), createdAt: new Date().toISOString() };
      audio.set(prompt, clip);
      return send(200, { ...clip, cached: false });
    } catch (err) {
      return fail(502, err.name === 'TimeoutError' ? 'Sarvam timed out. Please retry.' : 'Request failed. Check the network and retry.');
    }
  });
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 4173);
  buildServer().listen(port, '127.0.0.1', () => {
    console.log('PressSahi  http://127.0.0.1:' + port);
    console.log(localKey() ? 'Sarvam key configured. Generate a voice to test it.' : 'Local routing works. Add SARVAM_API_KEY to .env for speech.');
  });
}
