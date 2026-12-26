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
