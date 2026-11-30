const STOPWORDS = new Set([
  "the","a","an","to","of","and","or","but","is","are","was","were","be","been","being",
  "i","you","he","she","it","we","they","me","him","her","us","them","my","your","his",
  "our","their","this","that","these","those","what","which","who","whom","whose","when",
  "where","why","how","about","for","in","on","at","by","with","from","as","so","if",
  "then","than","not","no","yes","do","does","did","have","has","had","will","would",
  "can","could","should","may","might","must","just","very","really","also","there",
  "here","hello","hi","okay","ok","um","uh","erm","like","actually","basically",
]);

function stem(word: string): string {
  return word
    .replace(/(ing|ed|es|s)$/i, "")
    .replace(/(.)\1$/i, "$1");
}

export function contentTokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z']+/g) ?? [])
    .filter((word) => word.length > 2 && !STOPWORDS.has(word))
    .map(stem);
}

/** True when the speaker used first person, i.e. gave an answer rather than echoing the question. */
export function looksLikeAnswer(text: string): boolean {
  return /\b(i|i'm|i've|i'd|i'll|my|we|we're|we've|our)\b/i.test(text);
}

/**
 * Reject rewrites that introduce too much unsupported content.
 * This catches the common failure where the model invents a whole story.
 */
export function isFaithful(source: string, polished: string): boolean {
  const sourceTokens = new Set(contentTokens(source));
  const polishedTokens = contentTokens(polished);
  if (sourceTokens.size === 0 || polishedTokens.length < 3) return false;
  const supported = polishedTokens.filter((token) => sourceTokens.has(token)).length;
  return supported / polishedTokens.length >= 0.5;
}
