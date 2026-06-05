const assert = require('node:assert/strict');
const Footnotes = require('./app.js');

const renderScenarios = [
  ['render no footnotes', 'Plain text without markers.', 'Plain text without markers.'],
  ['render one source footnote', 'Wikipediaƒ(https://wikipedia.org) is mentioned.', 'Wikipedia¹ is mentioned.\n\n---\n1) https://wikipedia.org'],
  ['render multiple source footnotes in encounter order', 'Aƒ(first) Bƒ(second) Cƒ(third)', 'A¹ B² C³\n\n---\n1) first\n2) second\n3) third'],
  ['render preserves surrounding whitespace', 'word ƒ(note) end', 'word ¹ end\n\n---\n1) note'],
  ['render trims footnote text in the block', 'wordƒ(  note with spaces  )', 'word¹\n\n---\n1) note with spaces'],
  ['render supports balanced parentheses inside footnote text', 'See thisƒ(RFC 3986 (URLs)).', 'See this¹.\n\n---\n1) RFC 3986 (URLs)'],
  ['render superscript references above 9', 'ƒ(n1) ƒ(n2) ƒ(n3) ƒ(n4) ƒ(n5) ƒ(n6) ƒ(n7) ƒ(n8) ƒ(n9) ƒ(n10)', '¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ¹⁰\n\n---\n1) n1\n2) n2\n3) n3\n4) n4\n5) n5\n6) n6\n7) n7\n8) n8\n9) n9\n10) n10'],
  ['render trims transformed body trailing whitespace before block', 'wordƒ(note)   ', 'word¹\n\n---\n1) note'],
  ['render mixed input normalizes to one block', 'A¹ and Bƒ(new source note).\n\n---\n1) old rendered note', 'A¹ and B².\n\n---\n1) old rendered note\n2) new source note'],
];

for (const [name, input, expected] of renderScenarios) {
  assert.equal(Footnotes.render(input), expected, name);
}

const reverseScenarios = [
  ['reverse rendered footnotes', 'When I was a child¹, I loved sci-fi and the first tv-show, that I remember, is Space: 1999², that aired on the Danish National Broadcast Service³.\n\n---\n1) born in 1968\n2) https://en.wikipedia.org/wiki/Space:_1999\n3) DR, https://dr.dk, and https://lex.dk/DR', 'When I was a childƒ(born in 1968), I loved sci-fi and the first tv-show, that I remember, is Space: 1999ƒ(https://en.wikipedia.org/wiki/Space:_1999), that aired on the Danish National Broadcast Serviceƒ(DR, https://dr.dk, and https://lex.dk/DR).'],
  ['reverse ignores existing source annotations', 'A¹ and Bƒ(new source note).\n\n---\n1) old rendered note', 'Aƒ(old rendered note) and Bƒ(new source note).'],
  ['reverse without rendered footnote block is unchanged', 'Aƒ(source note) and plain text.', 'Aƒ(source note) and plain text.'],
  ['unrelated superscript ignored', 'E = mc² and A¹.\n\n---\n1) note', 'E = mc² and Aƒ(note).'],
  ['superscript inside source annotation ignored', 'A¹ and Bƒ(x²).\n\n---\n1) note', 'Aƒ(note) and Bƒ(x²).'],
  ['block entry horizontal whitespace', 'A¹ and B².\n\n---\n1)\tnote one\n2)   note two', 'Aƒ(note one) and Bƒ(note two).'],
];

for (const [name, input, expected] of reverseScenarios) {
  assert.equal(Footnotes.reverse(input), expected, name);
}

const malformedScenarios = [
  ['render unclosed source marker fails', Footnotes.render, 'wordƒ(note', Footnotes.ErrorKind.UnclosedSourceMarker],
  ['render source marker interrupted by newline fails', Footnotes.render, 'wordƒ(note\nstill note)', Footnotes.ErrorKind.NewlineInSourceNote],
  ['render empty source footnote fails', Footnotes.render, 'wordƒ()', Footnotes.ErrorKind.EmptySourceNote],
  ['render whitespace-only source footnote fails', Footnotes.render, 'wordƒ(   )', Footnotes.ErrorKind.EmptySourceNote],
  ['reverse malformed rendered block fails', Footnotes.reverse, 'A¹.\n\n---\n2) starts at two', Footnotes.ErrorKind.MalformedRenderedBlock],
  ['render errors on non-footnote after final separator', Footnotes.render, 'Aƒ(note)\n\n---\nnot a footnote block', Footnotes.ErrorKind.MalformedRenderedBlock],
  ['reverse errors on bare final separator', Footnotes.reverse, 'A¹\n\n---', Footnotes.ErrorKind.MalformedRenderedBlock],
  ['duplicate reference fails', Footnotes.reverse, 'A¹ and again¹.\n\n---\n1) note', Footnotes.ErrorKind.MalformedRenderedBlock],
  ['out of order references fail', Footnotes.reverse, 'A² then B¹.\n\n---\n1) first\n2) second', Footnotes.ErrorKind.MalformedRenderedBlock],
];

for (const [name, fn, input, kind] of malformedScenarios) {
  assert.throws(() => fn(input), (error) => error instanceof Footnotes.TransformError && error.kind === kind, name);
}

console.log('All tests passed.');
