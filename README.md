# SeqDraw

An open-source, login-free sequence diagram editor. You write **Mermaid-compatible code**
and edit the diagram on a **draw.io-style canvas**, and each one updates the other.

- **No account, no server, no tracking.** Everything runs in your browser tab. Diagrams are never uploaded, apart from the optional AI assistant below.
- **AI assistant (optional):** paste your own Anthropic API key, then describe a diagram in words or drop in a screenshot, whiteboard photo or sketch. On an empty page the result is applied straight away; otherwise you review a line-by-line diff and choose *Apply* or *Discard* (⌘Z undoes an apply). *Fix with AI* in the error bar repairs syntax errors the same way. The key stays in this browser's local storage, and your diagram code and pictures are sent from the browser to `api.anthropic.com` only when you send a message.
- **Share links with no server:** *Export → Copy share link* packs every page into the part of the URL after `#`, which browsers never send to a server. Opening the link adds the pages to the recipient's project, or opens them directly if their project is empty.
- **Pages:** keep several diagrams in one project as tabs. Each page has its own code, layout and undo history. Double-click a tab to rename it, drag tabs to reorder, ⌥PageUp / ⌥PageDown to switch, and *Export → PDF (all pages)* for one multi-page PDF.
- **Save and resume:** *Save* writes a `.seqd` file (every page) to your computer. *Open* it (or drag it onto the window) to continue later.
- **Export:** PNG (1–4×, optional transparent background), SVG, vector PDF, `.mmd`, or a Markdown ```` ```mermaid ```` block.
- **Editable images:** PNG and SVG exports embed the diagram (like draw.io), so you can reopen them in SeqDraw and keep editing.

## Canvas editing

| Gesture | Result |
| --- | --- |
| Drag empty space / Space+drag / scroll | Pan |
| ⌘/Ctrl+scroll, pinch, `+` / `-` | Zoom (`⌘0` fits the diagram) |
| Hover a lifeline, then drag to another lifeline | New message (drop on the same lifeline for a self-message) |
| Drag a participant sideways | Reorder or re-space participants |
| Drag a message or note | Up or down reorders it, including into or out of `loop`/`alt`/… blocks; sideways moves it onto other lifelines |
| Drag a block's label (`loop`, `alt`, …) | Move the whole block with its contents |
| Drag the ● ends of a selected message | Reconnect the sender or receiver |
| Drag the □ corner of a selected participant | Resize |
| Double-click / Enter / F2 | Edit text inline (Shift+Enter adds a new line) |
| Drag from the shape palette | Add a participant, actor, database, message, note or block at that spot |
| Delete / Backspace | Delete (deleting a block keeps its contents) |

The properties panel changes arrow style, activation, note position, block type, and similar settings.

## Supported Mermaid syntax

`sequenceDiagram`, `title`, `autonumber`, `participant` / `actor` (with `as` aliases and
`@{ "type": "database" }`), all ten arrow types (`->`, `-->`, `->>`, `-->>`, `-x`, `--x`, `-)`, `--)`,
`<<->>`, `<<-->>`), `+`/`-` activation shorthand, `activate`/`deactivate`, notes (`left of`,
`right of`, `over A,B`), `loop`, `alt`/`else`, `opt`, `par`/`and`, `critical`/`option`, `break`,
`rect`, `box` groups (with an optional colour), `create participant` / `destroy`, `%%` comments, and `<br/>` line breaks.

Canvas edits rewrite only the lines they touch, so your formatting and comments are kept.
Layout tweaks that Mermaid can't express (custom spacing and box sizes) are stored in the `.seqd` file, not in the code,
so the code stays valid Mermaid.

## Development

```bash
pnpm install
pnpm dev            # http://localhost:5173
pnpm test           # parser / serializer / layout unit tests
pnpm build          # static site in dist/ (host anywhere: GitHub Pages, Netlify, a USB stick)
```

The AI assistant's settings (default model, `max_tokens`, effort, history length, composer limits, key masking, the API key console URL) live in `.env` as `AI_*` variables (exposed through `envPrefix` in `vite.config.ts`); `.env.example` lists them. Put local overrides in `.env.local`. The app refuses to start with a clear error if a value is missing or invalid. Never put an API key in `.env`: every `AI_` value is compiled into the public bundle.

### Architecture

```
src/core/      model, parser, serializer, editing ops, layout engine (pure TS, unit-tested)
src/render/    DiagramSvg: pure SVG renderer, shared by the canvas and every export
src/canvas/    pan/zoom/drag/connect/resize interaction + inline text editor
src/editor/    CodeMirror 6 with Mermaid highlighting, inline errors, selection sync
src/state/     zustand store (code + layout overrides + undo history) and UI actions
src/io/        .seqd project format, editable PNG/SVG embedding, PNG/SVG/PDF export
src/ui/        toolbar, palette, properties panel
```

The code is the single source of truth: `code → parse → layout → SVG`. Canvas gestures become
line edits that are serialized back to code.

## File format (`.seqd`)

```json
{ "app": "seqdraw", "version": 2, "savedAt": "…", "theme": "default", "active": 0,
  "pages": [
    { "name": "Login", "code": "sequenceDiagram\n  A->>B: hi",
      "layout": { "participants": { "B": { "width": 160, "gap": 220 } } } }
  ] }
```

Version 1 files (a single top-level `code` and `layout`) still open, as one page. Editable PNG/SVG exports embed only the page they show.

## License

MIT
