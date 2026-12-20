/** Word matching for the search box, with room for spelling mistakes ("chemestry" finds "Chemistry"). */

// how many wrong letters are forgiven: none in short words and numbers
const allowed = (w) => (w.length < 4 || /\d/.test(w) ? 0 : w.length < 7 ? 1 : 2);

// number of letters to add, remove, change or swap to turn a into b
function distance(a, b) {
  let before = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

// is the word close to this one (or to its beginning, while the student is still typing)?
function close(word, token) {
  const max = allowed(word);
  if (!max || token.length < word.length - max) return false;
  if (distance(word, token) <= max) return true;
  for (let n = word.length - 1; n <= word.length + 1 && n < token.length; n++) {
    // the first letter has to be right here, or too many words would match
    if (word[0] === token[0] && distance(word, token.slice(0, n)) <= max) return true;
  }
  return false;
}

/** Is every typed word (lower case) in the text? With fuzzy = true small spelling mistakes are accepted. */
export function matches(text, words, fuzzy = false) {
  const t = String(text || '').toLowerCase();
  let tokens = null;
  return words.every((w) => {
    if (t.includes(w)) return true;
    if (!fuzzy) return false;
    tokens = tokens || t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return tokens.some((token) => close(w, token));
  });
}
