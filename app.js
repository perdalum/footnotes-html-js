/*
 * Clear-Text Footnotes browser implementation.
 * Implements Clear-Text Footnotes spec 2.0.0 behavior.
 */
(function (global) {
  'use strict';

  const IMPLEMENTATION_VERSION = '2.0.0-js';
  const SPEC_VERSION = '2.0.0';

  const ErrorKind = Object.freeze({
    InvalidUTF8: 'invalid UTF-8 input',
    UnclosedSourceMarker: 'unclosed footnote marker',
    NewlineInSourceNote: 'newline in source footnote',
    EmptySourceNote: 'empty source footnote',
    MalformedRenderedBlock: 'malformed rendered footnote block',
  });

  class TransformError extends Error {
    constructor(kind, message, offset = 0, input = '') {
      super(message || kind);
      this.name = 'TransformError';
      this.kind = kind;
      this.offset = offset;
      const position = lineColumn(input, offset);
      this.line = position.line;
      this.column = position.column;
    }
  }

  const superByDigit = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
  const digitBySuper = new Map([
    ['⁰', 0], ['¹', 1], ['²', 2], ['³', 3], ['⁴', 4],
    ['⁵', 5], ['⁶', 6], ['⁷', 7], ['⁸', 8], ['⁹', 9],
  ]);

  function render(input) {
    const detected = detectRenderedBlock(input);
    if (detected.ok) {
      input = reverseWithBlock(detected.block);
    }
    return renderSource(input);
  }

  function reverse(input) {
    const detected = detectRenderedBlock(input);
    if (!detected.ok) {
      return input;
    }
    return reverseWithBlock(detected.block);
  }

  function renderSource(input) {
    let out = '';
    const footnotes = [];
    let line = 1;
    let column = 1;
    let hasBodyTextSinceLastAnnotationOnLine = false;

    for (let i = 0; i < input.length;) {
      if (input.startsWith('ƒ(', i)) {
        const parsed = parseSourceAnnotation(input, i, line, column);
        footnotes.push(parsed.text);
        if (hasBodyTextSinceLastAnnotationOnLine) {
          out = trimHorizontalWhitespaceRight(out);
        }
        out += superscript(footnotes.length);
        hasBodyTextSinceLastAnnotationOnLine = false;
        const advanced = advanceAcross(input, i, parsed.next, line, column);
        line = advanced.line;
        column = advanced.column;
        i = parsed.next;
        continue;
      }

      const char = charAt(input, i);
      out += char.value;
      if (isLineBreakChar(char.value)) {
        hasBodyTextSinceLastAnnotationOnLine = false;
      } else if (!isHorizontalWhitespace(char.value)) {
        hasBodyTextSinceLastAnnotationOnLine = true;
      }
      const advanced = advancePosition(char.value, line, column);
      line = advanced.line;
      column = advanced.column;
      i += char.size;
    }

    if (footnotes.length === 0) {
      return input;
    }

    let result = trimUnicodeRight(out) + '\n\n---\n';
    result += footnotes.map((note, index) => `${index + 1}) ${note}`).join('\n');
    return result;
  }

  function parseSourceAnnotation(input, start, markerLine, markerColumn) {
    const contentStart = start + 'ƒ('.length;
    let depth = 1;

    for (let i = contentStart; i < input.length;) {
      if (isLineBreakAt(input, i)) {
        throw sourceError(ErrorKind.NewlineInSourceNote, 'newline in source footnote', start, input, markerLine, markerColumn);
      }
      const char = charAt(input, i);
      if (char.value === '(') {
        depth++;
      } else if (char.value === ')') {
        depth--;
        if (depth === 0) {
          const raw = input.slice(contentStart, i);
          const trimmed = trimUnicode(raw);
          if (trimmed === '') {
            throw sourceError(ErrorKind.EmptySourceNote, 'empty source footnote', start, input, markerLine, markerColumn);
          }
          return { text: trimmed, next: i + char.size };
        }
      }
      i += char.size;
    }

    throw sourceError(ErrorKind.UnclosedSourceMarker, 'unclosed footnote marker', start, input, markerLine, markerColumn);
  }

  function sourceError(kind, message, offset, input, line, column) {
    const err = new TransformError(kind, message, offset, input);
    err.line = line;
    err.column = column;
    return err;
  }

  function detectRenderedBlock(input) {
    const lines = splitLines(input);
    let last = lines.length - 1;
    while (last >= 0 && trimUnicode(lines[last].text) === '') {
      last--;
    }
    if (last < 0) {
      return { ok: false, block: null };
    }

    let sep = -1;
    for (let i = last; i >= 0; i--) {
      if (trimUnicode(lines[i].text) === '---') {
        sep = i;
        break;
      }
    }
    if (sep === -1) {
      return { ok: false, block: null };
    }

    if (sep === last) {
      throw malformedBlock(lines[sep].start, input, 'rendered footnote block has no entries');
    }

    const entries = [];
    for (let i = sep + 1; i <= last; i++) {
      const entry = parseBlockEntry(lines[i].text);
      if (!entry.ok) {
        throw malformedBlock(lines[i].start, input, 'invalid rendered footnote entry');
      }
      if (entry.number !== entries.length + 1) {
        throw malformedBlock(lines[i].start, input, 'rendered footnote entries must be contiguous and start at 1');
      }
      entries.push(entry.text);
    }

    if (entries.length === 0) {
      throw malformedBlock(lines[sep].start, input, 'rendered footnote block has no entries');
    }

    const body = trimUnicodeRight(input.slice(0, lines[sep].start));
    validateInlineReferences(body, entries, input);
    return { ok: true, block: { body, entries } };
  }

  function splitLines(input) {
    const lines = [];
    let start = 0;
    for (let i = 0; i < input.length;) {
      if (input[i] === '\n' || input[i] === '\r') {
        lines.push({ text: input.slice(start, i), start, end: i });
        if (input[i] === '\r' && input[i + 1] === '\n') {
          i += 2;
        } else {
          i++;
        }
        start = i;
        continue;
      }
      i += charAt(input, i).size;
    }
    lines.push({ text: input.slice(start), start, end: input.length });
    return lines;
  }

  function parseBlockEntry(line) {
    if (line === '') return { ok: false };
    let i = 0;
    while (i < line.length && line[i] >= '0' && line[i] <= '9') i++;
    if (i === 0 || i >= line.length || line[i] !== ')') return { ok: false };
    const number = Number(line.slice(0, i));
    if (!Number.isSafeInteger(number) || number <= 0) return { ok: false };
    i++;
    if (i >= line.length) return { ok: false };

    const sepStart = i;
    while (i < line.length) {
      const char = charAt(line, i);
      if (char.value === '\n' || char.value === '\r' || !isUnicodeWhitespace(char.value)) break;
      i += char.size;
    }
    if (i === sepStart) return { ok: false };

    const text = trimUnicode(line.slice(i));
    if (text === '') return { ok: false };
    return { ok: true, number, text };
  }

  function validateInlineReferences(body, entries, fullInput) {
    const seen = new Array(entries.length + 1).fill(0);
    let lastMatched = 0;

    for (let i = 0; i < body.length;) {
      if (body.startsWith('ƒ(', i)) {
        const end = sourceAnnotationEnd(body, i);
        if (end.ok) {
          i = end.next;
          continue;
        }
      }

      const decoded = decodeSuperscriptAt(body, i);
      if (decoded.ok) {
        const n = decoded.number;
        if (n >= 1 && n <= entries.length) {
          if (n <= lastMatched) {
            throw malformedBlock(i, fullInput, 'rendered inline references must appear once in increasing order');
          }
          seen[n]++;
          lastMatched = n;
        }
        i = decoded.next;
        continue;
      }

      i += charAt(body, i).size;
    }

    for (let n = 1; n <= entries.length; n++) {
      if (seen[n] !== 1) {
        throw malformedBlock(0, fullInput, `rendered inline reference ${n} must appear exactly once`);
      }
    }
  }

  function reverseWithBlock(block) {
    let out = '';
    for (let i = 0; i < block.body.length;) {
      if (block.body.startsWith('ƒ(', i)) {
        const end = sourceAnnotationEnd(block.body, i);
        if (end.ok) {
          out += block.body.slice(i, end.next);
          i = end.next;
          continue;
        }
      }

      const decoded = decodeSuperscriptAt(block.body, i);
      if (decoded.ok) {
        const n = decoded.number;
        if (n >= 1 && n <= block.entries.length) {
          out += sourceAnnotationWithSpacing(out, block.entries[n - 1]);
        } else {
          out += block.body.slice(i, decoded.next);
        }
        i = decoded.next;
        continue;
      }

      const char = charAt(block.body, i);
      out += char.value;
      i += char.size;
    }
    return out;
  }

  function sourceAnnotationEnd(input, start) {
    let depth = 1;
    for (let i = start + 'ƒ('.length; i < input.length;) {
      if (isLineBreakAt(input, i)) return { ok: false };
      const char = charAt(input, i);
      if (char.value === '(') {
        depth++;
      } else if (char.value === ')') {
        depth--;
        if (depth === 0) return { ok: true, next: i + char.size };
      }
      i += char.size;
    }
    return { ok: false };
  }

  function superscript(n) {
    return String(n).split('').map((digit) => superByDigit[Number(digit)]).join('');
  }

  function decodeSuperscriptAt(input, start) {
    let n = 0;
    let i = start;
    let matched = false;
    while (i < input.length) {
      const char = charAt(input, i);
      if (!digitBySuper.has(char.value)) break;
      matched = true;
      n = n * 10 + digitBySuper.get(char.value);
      i += char.size;
    }
    if (!matched || n <= 0) {
      return { ok: false, number: 0, next: start };
    }
    return { ok: true, number: n, next: i };
  }

  function malformedBlock(offset, input, message) {
    return new TransformError(ErrorKind.MalformedRenderedBlock, message, offset, input);
  }

  function lineColumn(input, offset) {
    let line = 1;
    let column = 1;
    for (let i = 0; i < input.length && i < offset;) {
      if (input[i] === '\r') {
        line++;
        column = 1;
        i += input[i + 1] === '\n' ? 2 : 1;
        continue;
      }
      if (input[i] === '\n') {
        line++;
        column = 1;
        i++;
        continue;
      }
      i += charAt(input, i).size;
      column++;
    }
    return { line, column };
  }

  function isLineBreakAt(input, i) {
    return i < input.length && (input[i] === '\n' || input[i] === '\r');
  }

  function isLineBreakChar(char) {
    return char === '\n' || char === '\r';
  }

  function isHorizontalWhitespace(char) {
    return isUnicodeWhitespace(char) && !isLineBreakChar(char);
  }

  function trimHorizontalWhitespaceRight(value) {
    let end = value.length;
    while (end > 0) {
      const previous = previousChar(value, end);
      if (!isHorizontalWhitespace(previous.value)) break;
      end = previous.index;
    }
    return value.slice(0, end);
  }

  function sourceAnnotationWithSpacing(outputSoFar, note) {
    const prefix = outputSoFar !== '' && !isUnicodeWhitespace(previousChar(outputSoFar, outputSoFar.length).value) ? ' ' : '';
    return `${prefix}ƒ(${note})`;
  }

  function previousChar(input, end) {
    const code = input.codePointAt(end - 2);
    if (end >= 2 && code !== undefined && code > 0xffff) {
      return { value: String.fromCodePoint(code), size: 2, index: end - 2 };
    }
    return { value: input[end - 1], size: 1, index: end - 1 };
  }

  function charAt(input, i) {
    const code = input.codePointAt(i);
    const value = String.fromCodePoint(code);
    return { value, size: value.length };
  }

  function advanceAcross(input, start, end, line, column) {
    for (let i = start; i < end;) {
      const char = charAt(input, i);
      const advanced = advancePosition(char.value, line, column);
      line = advanced.line;
      column = advanced.column;
      i += char.size;
    }
    return { line, column };
  }

  function advancePosition(char, line, column) {
    if (char === '\n' || char === '\r') {
      return { line: line + 1, column: 1 };
    }
    return { line, column: column + 1 };
  }

  function isUnicodeWhitespace(char) {
    return /^\s$/u.test(char);
  }

  function trimUnicode(value) {
    return value.trim();
  }

  function trimUnicodeRight(value) {
    return value.trimEnd();
  }

  function formatError(error) {
    if (error instanceof TransformError) {
      return `${error.line}:${error.column}: error: ${error.message}`;
    }
    return `error: ${error && error.message ? error.message : String(error)}`;
  }

  function attachUI() {
    const input = document.getElementById('input');
    const output = document.getElementById('output');
    const status = document.getElementById('status');
    const renderButton = document.getElementById('render-button');
    const reverseButton = document.getElementById('reverse-button');

    function run(transform) {
      status.textContent = '';
      status.className = 'status';
      try {
        output.value = transform(input.value);
        status.textContent = 'Transformation succeeded.';
        status.classList.add('ok');
      } catch (error) {
        output.value = '';
        status.textContent = formatError(error);
        status.classList.add('error');
      }
    }

    renderButton.addEventListener('click', () => run(render));
    reverseButton.addEventListener('click', () => run(reverse));
  }

  const api = {
    IMPLEMENTATION_VERSION,
    SPEC_VERSION,
    ErrorKind,
    TransformError,
    render,
    reverse,
    formatError,
    _internal: {
      detectRenderedBlock,
      renderSource,
      parseBlockEntry,
      decodeSuperscriptAt,
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.Footnotes = api;

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', attachUI);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
