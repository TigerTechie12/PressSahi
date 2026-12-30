// Keys are the phone system's actual configuration. Prompts are independent.
export const routes = ['Refunds', 'Technical support', 'Sales'];
export const examples = { hi: [3, 2, 3], en: [1, 2, 3] };
export const languages = { hi: 'hi-IN', en: 'en-IN' };
const terms = {
  hi: ['रिफ़ंड', 'तकनीकी सहायता', 'बिक्री'],
  en: ['refunds', 'technical support', 'sales']
};
const digits = { hi: ['एक', 'दो', 'तीन'], en: ['one', 'two', 'three'] };

export function script(lang, keys) {
  if (!Object.hasOwn(languages, lang) || !Array.isArray(keys) ||
      keys.length !== routes.length || !keys.every(k => [1, 2, 3].includes(k))) {
    throw new RangeError('Choose a valid language and three keypad numbers.');
  }
  return terms[lang].map((term, i) => {
    const number = digits[lang][keys[i] - 1];
    return lang === 'hi' ? term + ' के लिए ' + number + ' दबाएँ।' :
      'For ' + term + ', press ' + number + '.';
  }).join(' ');
}

export function audit(lang, keys) {
  const prompt = script(lang, keys);
  const checks = routes.map((intent, i) => {
    const key = keys[i];
    const destination = routes[key - 1];
    return { intent, key, destination, expectedKey: i + 1, pass: intent === destination };
  });
  return { lang, prompt, checks, passed: checks.filter(c => c.pass).length };
}

// Recognize the short menu templates this app generates. An incomplete or
// conflicting instruction needs a listener, even when the script looks right.
export function checkTranscript(lang, transcript, switchboard = routes) {
  const normalize = text => text.normalize('NFD').replaceAll('\u093c', '')
    .toLowerCase().replace(/[०-९]/g, n => String(n.charCodeAt(0) - 0x966))
    .replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim();
  const clauses = transcript.split(/[.!?।;\n]+/u).map(line => line.trim()).filter(Boolean);
  return routes.map((intent, index) => {
    const term = normalize(terms[lang][index]);
    const mentioned = clauses.filter(line => (' ' + normalize(line) + ' ').includes(' ' + term + ' '));
    const keyAliases = digits[lang].concat(['1', '2', '3']);
    const pattern = keyAliases.join('|');
    const instruction = lang === 'hi'
      ? new RegExp('^' + term + ' के लिए (' + pattern + ') दबा(?:एँ|एं|ए)$')
      : new RegExp('^for ' + term + ' press (' + pattern + ')$');
    const match = mentioned.length === 1 && normalize(mentioned[0]).match(instruction);
    if (!match) return { intent, key: null, destination: null, status: 'review' };
    const key = keyAliases.indexOf(match[1]) % 3 + 1;
    const destination = switchboard[key - 1];
    return { intent, key, destination, phrase: mentioned[0], status: destination === intent ? 'correct' : 'misrouted' };
  });
}
