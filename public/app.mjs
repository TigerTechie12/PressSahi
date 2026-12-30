import { audit, checkTranscript, examples, routes } from './menu.mjs';
import { addReplay, phraseRange } from './evidence.mjs';

const $ = id => document.getElementById(id);
const menus = structuredClone(examples);
let lang = 'hi';
const audio = $('audio');
const clips = new Map();
const corrections = [];
const visibleCorrection = new Map();
let pending;
let audioURL;
let configured = false;
const message = text => { $('message').textContent = text; };
const current = () => audit(lang, menus[lang]);

for (let i = 0; i < 48; i++) {
  const bar = document.createElement('i');
  bar.style.height = 5 + Math.abs(Math.sin(i * .81) * Math.cos(i * .16)) * 28 + 'px';
  $('wave').append(bar);
}

routes.forEach((intent, i) => {
  const label = document.createElement('label');
  label.textContent = intent;
  const select = document.createElement('select');
  for (const key of [1, 2, 3]) select.add(new Option('Key ' + key, key));
  select.onchange = () => {
    visibleCorrection.delete(lang);
    menus[lang][i] = Number(select.value);
    render();
  };
  label.append(select);
  $('fields').append(label);
});

function resetAudio() {
  $('transcribe').hidden = true;
  $('transcript').hidden = true;
  pending?.abort();
  pending = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (audioURL) URL.revokeObjectURL(audioURL);
  audioURL = null;
  $('clip').textContent = '';
  $('save').hidden = true;
  $('save').removeAttribute('href');
  $('play').disabled = false;
  $('play').innerHTML = '<span>▶</span> Generate voice';
  for (const bar of $('wave').children) bar.className = '';
  message(configured ? 'Ready to synthesize · uses Sarvam credits' : 'Add SARVAM_API_KEY to .env to enable speech.');
}

function loadClip(clip) {
  const bytes = Uint8Array.from(atob(clip.wav), c => c.charCodeAt(0));
  audioURL = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  audio.src = audioURL;
  $('save').href = audioURL;
  $('save').download = 'presssahi-' + lang + '.wav';
  $('save').hidden = false;
  $('clip').textContent = clip.cached ? 'Cached WAV' : 'Generated WAV';
  $('play').textContent = '▶ Play voice';
  message('Synthesized by ' + clip.model + ' · ' + new Date(clip.createdAt).toLocaleTimeString());
  showTranscript(clip);
}

function showTranscript(clip) {
  $('transcribe').hidden = Boolean(clip.transcript);
  $('transcribe').disabled = Boolean(clip.transcribing);
  const status = $('transcript');
  status.hidden = false;
  status.textContent = clip.transcript ? 'Saaras transcript · ' + clip.transcript.text :
    clip.transcribing ? 'Transcribing recording…' : clip.transcriptionError || 'Transcription uses Sarvam credits.';
  if (clip.transcript) {
    const heading = document.createElement('strong');
    heading.textContent = 'Routes heard by Saaras';
    status.append(document.createElement('br'), heading);
    for (const check of clip.transcript.routes) {
      const row = document.createElement('div');
      row.textContent = check.status === 'review'
        ? check.intent + ' · Unclear instruction. Listen to verify.'
        : check.intent + ' · Key ' + check.key + ' → ' + check.destination +
          (check.status === 'correct' ? ' (correct)' : ' (misrouted)');
      status.append(row);
      addReplay(row, audio, phraseRange(check.phrase, clip.transcript.words));
    }
  }
}

$('transcribe').onclick = async () => {
  const clip = clips.get(current().prompt);
  if (!clip || clip.transcribing || clip.transcript) return;
  clip.transcribing = true;
  showTranscript(clip);
  try {
    const response = await fetch('/api/transcript', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang, keys: menus[lang], clipId: clip.id })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Transcription failed.');
    if (result.clipId !== clip.id) throw new Error('Recording changed. Retry transcription.');
    clip.transcript = { ...result, routes: checkTranscript(clip.lang, result.text) };
  } catch (error) {
    clip.transcriptionError = error.message;
  } finally {
    clip.transcribing = false;
    if (clips.get(current().prompt) === clip) showTranscript(clip);
  }
};

function render() {
  resetAudio();
  const { prompt, checks, passed } = current();
  if (clips.has(prompt)) loadClip(clips.get(prompt));
  for (const code of Object.keys(menus)) $(code).setAttribute('aria-pressed', code === lang);
  $('prompt').lang = lang;
  $('prompt').textContent = prompt;
  document.querySelectorAll('select').forEach((el, i) => { el.value = menus[lang][i]; });
  $('score').textContent = passed + ' / 3';
  $('segments').innerHTML = checks.map(c => '<i class="' + (c.pass ? '' : 'bad') + '"></i>').join('');
  $('checks').innerHTML = checks.map(c => `<div class="path ${c.pass ? '' : 'bad'}"><span>${c.intent}</span><span><b>${c.key}</b></span><span>${c.destination}</span><em aria-label="${c.pass ? 'Match' : 'Mismatch'}">${c.pass ? '✓' : '×'}</em></div>`).join('');
  const failures = checks.filter(c => !c.pass);
  $('finding').className = failures.length ? 'bad' : '';
  $('title').textContent = failures.length ? failures.length === 1 ? '1 misrouted call' : failures.length + ' misrouted calls' : 'All three routes match';
  $('detail').textContent = failures.length ? failures.map(c => c.intent + ' callers reach ' + c.destination + ' on ' + c.key + '. Use ' + c.expectedKey + ' instead.').join(' ') : 'Every announced key leads to the intended department.';
  const correction = visibleCorrection.get(lang);
  if (correction) {
    const { before, after } = correction;
    $('title').textContent = `Correct routes improved from ${before.passed}/${checks.length} to ${after.passed}/${checks.length}`;
    $('detail').replaceChildren();
    before.checks.forEach((previous, index) => {
      if (previous.pass) return;
      const updated = after.checks[index];
      const line = document.createElement('span');
      line.textContent = `${previous.intent} callers previously reached ${previous.destination} on key ${previous.key}. Now key ${updated.key} takes them to ${updated.destination}.`;
      $('detail').append(line, document.createElement('br'));
    });
  }
  $('fix').disabled = !failures.length;
  $('fix').textContent = failures.length ? 'Correct script & retest →' : '✓ Script verified';
}

for (const code of Object.keys(menus)) $(code).onclick = () => {
  if (lang !== code) { lang = code; render(); }
};
$('reset').onclick = () => {
  visibleCorrection.delete(lang);
  menus[lang] = [...examples[lang]];
  render();
};
$('fix').onclick = () => {
  const before = current();
  if (before.passed === before.checks.length) return;
  menus[lang] = before.checks.map(check => check.expectedKey);
  const correction = { timestamp: new Date().toISOString(), before, after: current() };
  corrections.push(correction);
  visibleCorrection.set(lang, correction);
  render();
};
$('how').onclick = () => $('guide').showModal();

$('play').onclick = async () => {
  if (!audio.paused) { audio.pause(); return; }
  const action = new AbortController();
  pending = action;
  $('play').disabled = true;
  try {
    if (!audioURL) {
      message('Generating speech with Sarvam…');
      const res = await fetch('/api/voice', { method: 'POST', signal: action.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, keys: menus[lang] }) });
      const data = await res.json();
      if (action.signal.aborted) return;
      if (!res.ok) { message(data.error); return; }
      if (data.prompt !== current().prompt) return;
      configured = true;
      clips.set(data.prompt, data);
      loadClip(data);
    }
    await audio.play();
  } catch {
    if (!action.signal.aborted) message(audioURL ? 'Could not autoplay. Try Play voice or download the WAV.' : 'Cannot reach the local server. Check that it is running.');
  } finally {
    if (pending === action) { pending = null; $('play').disabled = false; }
  }
};
audio.onplay = () => { $('play').textContent = 'Ⅱ Pause'; };
audio.onpause = () => { if (audioURL && audio.paused) $('play').textContent = '▶ Play voice'; };
audio.ontimeupdate = () => {
  const bars = $('wave').children;
  for (let i = 0; i < bars.length; i++) bars[i].classList.toggle('active', i < audio.currentTime / audio.duration * bars.length);
};
$('report').onclick = () => {
  const results = Object.entries(menus).map(([code, keys]) => {
    const test = audit(code, keys);
    const clip = clips.get(test.prompt);
    return { ...test, synthesis: clip ? { model: clip.model, createdAt: clip.createdAt, clipId: clip.id } : null,
      transcription: clip?.transcript || null };
  });
  const report = { project: 'PressSahi', timestamp: new Date().toISOString(),
    scope: 'Simulated routing from scripted keys. Hindi starts with a seeded error. Audio quality is not verified.',
    results, corrections };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  link.download = 'presssahi-report.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
render();
fetch('/api/status').then(res => res.json()).then(data => {
  configured = data.configured;
  if (configured && !audioURL && !pending) message('Ready to synthesize · uses Sarvam credits');
}).catch(() => message('Start the local server to use voice.'));
