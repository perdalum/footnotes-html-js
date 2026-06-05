# Changelog

All notable changes to this project will be documented in this file.

## version-2.0.0 - 2026-06-05

### Changed

- Target Clear-Text Footnotes specification version 2.0.0.
- Collapse horizontal whitespace immediately before source footnote markers during rendering, so `word ƒ(note)` renders as `word¹`.
- Reverse rendered references with a space before generated source annotations when needed, so `word¹` reverses to `word ƒ(note)`.

## version-1.0.0 - 2026-06-05

### Added

- Initial static HTML + JavaScript implementation of the Clear-Text Footnotes specification.
- Browser UI with input textarea, **Render** button, **Reverse** button, output textarea, and status diagnostics.
- Render transformation for source annotations using `ƒ(...)`.
- Reverse transformation for rendered footnote blocks.
- Mixed input normalization during render.
- Validation for malformed source annotations and rendered footnote blocks.
- Node.js test suite covering portable scenarios and implementation edge cases.
- MIT license and project README.
