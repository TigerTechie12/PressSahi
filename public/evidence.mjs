const tokens = text => text.normalize('NFD').replaceAll('\u093c', '').toLowerCase()
  .replace(/[०-९]/g, n => String(n.charCodeAt(0) - 0x966)).match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const numbers = new Map(Object.entries({ one: '1', two: '2', three: '3', एक: '1', दो: '2', तीन: '3' }));
const normalized = text => tokens(text).map(word => numbers.get(word) || word);

export function phraseRange(phrase, words = []) {
  if (!phrase) return null;
  const needle = normalized(phrase);
  if (!needle.length) return null;
  const stream = words.flatMap(word => normalized(word.text).map(token => ({ token, start: word.start, end: word.end })));
  const matches = stream.filter((_, index) => needle.every((token, j) => stream[index + j]?.token === token));
  if (matches.length !== 1) return null;
  const index = stream.indexOf(matches[0]);
  const span = stream.slice(index, index + needle.length);
  if (!span.every((w, i) => Number.isFinite(w.start) && Number.isFinite(w.end) &&
      w.start >= 0 && w.end > w.start && (!i || w.start >= span[i-1].start))) return null;
  return { start: span[0].start, end: span.at(-1).end };
}

const stops = new WeakMap();
export function addReplay(container, player, range) {
  if (!range) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary replay';
  button.textContent = 'Play phrase';
  button.onclick = async () => {
    stops.get(player)?.();
    const cleanup = () => {
      clearInterval(timer);
      player.removeEventListener('pause', cleanup);
      player.removeEventListener('emptied', cleanup);
      stops.delete(player);
    };
    const timer = setInterval(() => {
      if (player.currentTime >= range.end) player.pause();
    }, 30);
    stops.set(player, cleanup);
    player.addEventListener('pause', cleanup);
    player.addEventListener('emptied', cleanup);
    try {
      player.currentTime = range.start;
      await player.play();
    } catch {
      cleanup();
      button.textContent = 'Use the full recording';
    }
  };
  container.append(' ', button);
}
