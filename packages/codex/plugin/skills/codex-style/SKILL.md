---
name: codex-style
description: Use the DSH Claude Style fork to customize Codex desktop appearance, open its original palette manager, and turn its Claude, DeepSeek, Parchment, Forest, Dusk or Rose schemes into Codex themes.
---

# DSH Claude Style for Codex

Resolve the packaged files relative to this installed skill. For interactive editing, open `./assets/DSH-Claude-Style.html` on the user's computer or link it with its absolute path. Click a name to select a scheme. Choose **Manage** or click a swatch to edit both appearances. **Save JSON** backs up both variants of a DSH scheme. **Copy theme** exports one Codex variant.

For a request in chat, run the packaged generator with Node.js. Use `node scripts/dsh.cjs --list` for the exact preset IDs. For the original Claude look use `node scripts/dsh.cjs claude light` or `node scripts/dsh.cjs claude dark`. Keep the source palette intact unless the user asks for adjustments.

- Use `--accent '#336699'` to change the shared accent and `--glass` for a translucent sidebar.
- Use `--typeface claude` for the DSH font stack, `system` for system fonts or `host` for Codex defaults. Desktop uses installed fonts.
- Read a custom DSH record via `node scripts/dsh.cjs --scheme path/to/scheme.json dark`. For text supplied by the user pass literal data on stdin with `--scheme -`. Never execute pasted data.

Return each requested `codex-theme-v1:` string in its own copyable block. Recommend saving the existing theme first. Import each output in the matching mode under **Settings → Appearance → Import**. The user controls application. DSH layout, mascots and interaction features stay outside the desktop theme format.
