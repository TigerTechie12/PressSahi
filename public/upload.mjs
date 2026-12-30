import { routes, checkTranscript } from './menu.mjs';
import { addReplay, phraseRange } from './evidence.mjs';

const $ = id => document.getElementById(id);
const player = $('preview');
const board = [...routes];
let sourceURL, pending, verified, report;

routes.forEach((initial, index) => {
  const label = document.createElement('label');
  label.textContent = 'Key ' + (index + 1);
  const select = document.createElement('select');
  for (const department of routes) select.add(new Option(department, department));
  select.value = initial;
  select.onchange = () => { board[index] = select.value; render(); };
  label.append(select);
  $('mapping').append(label);
});

function clearRun() {
  pending?.abort();
  pending = null;
  verified = null;
  player.pause();
  $('status').textContent = '';
}

function render() {
  const file = $('wav').files[0];
  const validBoard = new Set(board).size === routes.length;
  $('run').disabled = !file?.size || file.size > 8*1024*1024 || !validBoard || Boolean(pending || verified);
  $('results').replaceChildren();
  $('download').hidden = true;
  $('details').hidden = true;
  report = null;
  if (!validBoard || !verified) {
    $('summary').textContent = validBoard ? 'Select a recording and run a test.' : 'Assign each department to a different key.';
    return;
  }
  const findings = checkTranscript($('lang').value, verified.text, board).map(check => ({
    ...check, timeRange: phraseRange(check.phrase, verified.words)
  }));
  $('summary').textContent = ['correct','misrouted','review'].map(status =>
    findings.filter(f => f.status === status).length + ' ' + (status === 'review' ? 'need review' : status)
  ).join(' · ');
  for (const finding of findings) {
    const row = document.createElement('article');
    const title = document.createElement('strong');
    title.textContent = finding.intent;
    const detail = document.createElement('p');
    detail.textContent = finding.key ? 'Key ' + finding.key + ' → ' + finding.destination + ' (' + finding.status + ')' :
      'Needs review. Listen for the department and its key.';
    row.append(title, detail);
    if (finding.phrase) row.append(document.createTextNode('“' + finding.phrase + '”'));
    addReplay(row, player, finding.timeRange);
    $('results').append(row);
  }
  $('details').hidden = false;
  $('text').textContent = verified.text;
  report = { filename: file.name, language: $('lang').value, switchboard: [...board],
    clipId: verified.clipId, model: verified.model, transcript: verified.text, findings };
  $('download').hidden = false;
}

$('wav').onchange = () => {
  clearRun();
  const file = $('wav').files[0];
  player.removeAttribute('src');
  player.load();
  if (sourceURL) URL.revokeObjectURL(sourceURL);
  sourceURL = null;
  player.hidden = true;
  if (file && file.size > 0 && file.size <= 8*1024*1024) {
    sourceURL = URL.createObjectURL(file);
    player.src = sourceURL;
    player.hidden = false;
  } else if (file) $('status').textContent = 'Select a nonempty WAV file up to 8 MiB.';
  render();
};
$('lang').onchange = () => { clearRun(); render(); };
$('run').onclick = async () => {
  const controller = new AbortController();
  pending = controller;
  $('status').textContent = 'Transcribing with Saaras…';
  render();
  try {
    const response = await fetch('/api/upload', {
      method: 'POST', headers: { 'Content-Type': 'audio/wav', 'X-Menu-Language': $('lang').value },
      body: $('wav').files[0], signal: controller.signal
    });
    const result = await response.json();
    if (pending !== controller) return;
    if (!response.ok) throw new Error(result.error || 'Transcription failed. Try again.');
    verified = result;
    $('status').textContent = 'Transcribed. Mapping edits reuse this transcript.';
  } catch (error) {
    if (pending === controller) $('status').textContent = error.message;
  } finally {
    if (pending === controller) { pending = null; render(); }
  }
};
$('download').onclick = () => {
  if (!report) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  link.download = 'presssahi-recording.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
render();
