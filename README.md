# Hard Wrap — Obsidian Plugin

Transparently hard-wrap markdown files on disk while displaying them as
soft-wrapped paragraphs in the editor.

Files are always stored with hard line breaks at a configurable column
width (default 80), making them pleasant to read in a terminal, emacs,
git diffs, etc. Obsidian's editor sees the unwrapped form — one long line
per paragraph — and handles visual wrapping natively.

## How it works

The plugin monkey-patches `MarkdownView.prototype.setViewData` and
`getViewData` using [monkey-around](https://github.com/pjeby/monkey-around):

- **On load** (`setViewData`): hard-wrapped paragraphs are joined into
  single lines before the content reaches the editor.
- **On save** (`getViewData`): the editor's single-line paragraphs are
  re-wrapped at the configured column width before being written to disk.

Both auto-save (the debounced `requestSave`) and manual save (Ctrl+S,
close) go through `getViewData`, so all save paths produce hard-wrapped
output.

On plugin unload, all open markdown files are force-saved so they remain
hard-wrapped on disk.

## What gets wrapped

The transform follows CommonMark soft-line-break semantics. Anything a
markdown renderer would join into a single paragraph gets wrapped/unwrapped:

- Plain paragraphs
- Blockquote content (including nested blockquotes)
- List item content (unordered, ordered, nested)
- Footnote definitions
- Callout body text

Everything else passes through verbatim:

- Frontmatter (YAML between `---` fences)
- Fenced code blocks (backtick and tilde)
- Indented code blocks
- ATX and setext headings
- Tables
- Thematic breaks
- HTML blocks
- Callout headers (`[!type]` lines)

Within wrappable text, inline elements are never broken across lines:

- Links: `[text](url)` and `[text][ref]`
- Images: `![alt](url)`
- Inline code: `` `code` ``

Hard line breaks (trailing `\` or two trailing spaces) are preserved.

## Configuration

### Global settings

In Settings > Hard Wrap:

| Setting              | Default | Description          |
|----------------------|---------|----------------------|
| Enable hard-wrapping | on      | Master toggle        |
| Column width         | 80      | Wrap target (40–200) |

### Per-file override

Add a `hard-wrap` key to a file's frontmatter:

```yaml
---
hard-wrap: 60       # wrap at 60 columns
---
```

```yaml
---
hard-wrap: false    # disable for this file
---
```

```yaml
---
hard-wrap: true     # enable with global default columns
---
```

Omitting the key uses the global default.

## Commands

- **Reformat current file with hard wraps** — normalizes the editor
  content by running unwrap → wrap → unwrap. This cleans up hard breaks
  that the plugin didn't insert — e.g. text pasted from an external
  source, or soft wraps added manually — without requiring a save/reload
  cycle. Also useful after changing the column width or after external
  edits.

## Source files

```
src/
├── main.ts       Plugin entry point, lifecycle, commands, config resolution
├── settings.ts   Settings interface, defaults, PluginSettingTab
├── patch.ts      monkey-around patches on MarkdownView.prototype
└── wrap.ts       Core wrap/unwrap logic (pure functions, no Obsidian deps)

tests/
└── wrap.test.ts  Unit tests for wrap/unwrap (node:test)
```

### `src/wrap.ts`

The largest file (~1000 lines). Contains two exported functions:

- `unwrap(text: string): string` — joins hard-wrapped lines within
  paragraphs into single lines.
- `wrap(text: string, columns: number): string` — breaks long paragraph
  lines at word boundaries to fit within the column limit.

Both functions use a line-by-line state machine that classifies each line
(heading, code fence, table row, list marker, blockquote prefix, blank,
paragraph text, etc.) and recurses into container blocks (blockquotes,
list items, footnotes). The functions are pure and have no Obsidian
dependency, so they can be tested in isolation.

Invariants:

- `unwrap(wrap(text, N))` produces the same result as `unwrap(text)`
  (round-trip safe)
- `wrap(wrap(text, N), N)` equals `wrap(text, N)` (idempotent)

### `src/patch.ts`

~40 lines. Uses `monkey-around` to patch `MarkdownView.prototype`:

- `setViewData` is wrapped to run `unwrap()` on data before passing it
  to the original method.
- `getViewData` is wrapped to run `wrap()` on the return value.

Returns an uninstall function called on plugin unload.

### `src/settings.ts`

~60 lines. Defines the `HardWrapSettings` interface and
`HardWrapSettingTab` (Obsidian's `PluginSettingTab`).

### `src/main.ts`

~110 lines. The `HardWrapPlugin` class:

- Loads/saves settings
- Registers the monkey-patches and settings tab
- Provides `getConfigForFile(file)` which checks frontmatter then falls
  back to global settings
- Registers commands
- On unload, force-saves all open markdown views before removing patches

### `tests/wrap.test.ts`

45 tests using `node:test`. Covers paragraphs, frontmatter, code blocks,
headings, lists, blockquotes, callouts, tables, hard line breaks, inline
elements, footnotes, thematic breaks, HTML blocks, mixed content, line
endings, round-trips, and idempotency.

## Build

Requires Node.js >= 18.

```sh
npm install
npm run build        # production build → main.js
npm run dev          # watch mode (rebuilds on change)
npm test             # run unit tests
```

The build uses esbuild. Output is a single `main.js` (CommonJS). The
`obsidian` package and `@codemirror/*` are externals (provided by
Obsidian at runtime). `monkey-around` is bundled.

## Installing in a vault

Copy `main.js`, `manifest.json`, and `styles.css` into:

```
<vault>/.obsidian/plugins/hard-wrap/
```

Then enable "Hard Wrap" in Settings > Community plugins.

For development, the plugin directory is already inside the test vault at
`.obsidian/plugins/hard-wrap/`, so running `npm run dev` and reloading
Obsidian (or using the hot-reload plugin) is enough.

## Known limitations

- **Search**: Obsidian indexes on-disk (hard-wrapped) content. A search
  for a phrase that spans a wrap boundary won't match.
- **Other plugins reading editor content**: `editor.getValue()` returns
  the unwrapped form (what the user sees). `view.getViewData()` returns
  the wrapped form (what goes to disk). This is generally the correct
  behavior for both use cases.
- **Crash recovery**: If Obsidian's process is killed (not a normal
  shutdown), the last auto-saved content will be hard-wrapped (since
  auto-save goes through `getViewData`). No data loss occurs.
