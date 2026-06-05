# footnotes-js-html

A small static HTML + JavaScript implementation of the [Clear-Text Footnotes specification](https://github.com/perdalum/footnotes).

The tool renders inline source footnote annotations such as `ƒ(note)` into Unicode superscript references and a collected rendered footnote block. It can also reverse rendered footnotes back into source annotations.

## Specification

This project implements the **Clear-Text Footnotes** specification:

- Name: Clear-Text Footnotes
- Repository: <https://github.com/perdalum/footnotes>
- Targeted specification version: `2.0.0`

## Usage

Open the page in a browser:

```bash
open index.html
```

Or open `index.html` manually from your file manager.

The page has one input textarea and two actions:

- **Render** — equivalent to `footnotes render` in the Go implementation. It converts source annotations to rendered footnotes and normalizes mixed input.
- **Reverse** — equivalent to `footnotes reverse` in the Go implementation. It converts rendered footnotes back to source annotations and accepts mixed content.

## Example

Input:

```text
Wikipedia ƒ(https://wikipedia.org) is mentioned.
```

Render output:

```text
Wikipedia¹ is mentioned.

---
1) https://wikipedia.org
```

Reverse input:

```text
Wikipedia¹ is mentioned.

---
1) https://wikipedia.org
```

Reverse output:

```text
Wikipedia ƒ(https://wikipedia.org) is mentioned.
```

## Development

Run the portable behavior tests with Node.js:

```bash
npm test
```

No runtime dependencies are required. The browser tool is plain HTML, CSS, and JavaScript.

Specification 2.0.0 behavior is covered: horizontal whitespace immediately before a source footnote marker is collapsed during rendering, so `word ƒ(note)` renders as `word¹`.

## Files

- `index.html` — browser interface.
- `style.css` — page styling.
- `app.js` — core render/reverse implementation and UI wiring.
- `test.js` — Node.js test coverage for portable scenarios and implementation decisions.

## License

MIT. See [`LICENSE`](LICENSE).
