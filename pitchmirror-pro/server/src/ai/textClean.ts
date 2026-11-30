const SIMPLE_FILLERS = /\b(?:um+|uh+|erm+|hmm+|yeah)\b/gi;
const PHRASE_FILLERS = /\b(?:you know|i mean|sort of|kind of|basically|literally|actually)\b/gi;
const BANGLISH_FILLERS = /\b(?:mane|ashole|aita)\b/gi;
const BENGALI_FILLERS = /(?:মানে|আসলে|এইটা|এটা|ঐটা)/g;
const ER_FILLER = /\ber\b/g;

export function cleanPolishedText(value: string): string {
  let output = value
    .replace(SIMPLE_FILLERS, " ")
    .replace(PHRASE_FILLERS, " ")
    .replace(BANGLISH_FILLERS, " ")
    .replace(/\bashol\s+e\b/gi, " ")
    .replace(/\basol\s+e\b/gi, " ")
    .replace(BENGALI_FILLERS, " ")
    .replace(ER_FILLER, " ")
    .replace(/(^|[.!?]\s+)like\b[,\s]*/gi, "$1")
    .replace(/,\s*like\s*,/gi, ", ")
    .replace(/\s*,\s*,/g, ",")
    .replace(/([.!?])\s*,/g, "$1")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/,\s*$/, ".")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/([.,!?])\1+/g, "$1")
    .replace(/^[,\s]+/, "")
    .trim();
  if (!output) return "";
  output = output.charAt(0).toUpperCase() + output.slice(1);
  return output.replace(/([.!?]\s+)([a-z])/g, (_match, punctuation, letter) => punctuation + letter.toUpperCase());
}
