# DSH Claude Style for Codex

[Download the offline editor](https://github.com/Barryshen1/dsh-claude-style/raw/refs/heads/codex-plugin/plugins/codex-style/skills/codex-style/assets/DSH-Claude-Style.html) · [Copy a preset](https://github.com/Barryshen1/dsh-claude-style/blob/codex-plugin/THEMES.md) · [Source](https://github.com/Barryshen1/dsh-claude-style/tree/codex) · [Upstream](https://github.com/Nwflower/dsh-claude-style)

This fork uses the palette cards, scheme manager, colour editor, settings translations and theme tokens from DSH Claude Style 0.23.4. Choose Claude, DeepSeek, Parchment, Forest, Dusk or Rose. Each scheme contains both appearances.

## Use a theme

1. In Codex desktop, open **Settings → Appearance**. Save a copy of your current theme for each mode you plan to change.
2. Open the downloaded HTML file in your browser. Click a name to select a preset. Click a swatch or **Manage** to edit it. **Duplicate** creates a separate copy. In the manager, **Use** selects the scheme for export.
3. Click **Copy theme** under the light or dark preview. Paste the complete string into **Import** for the matching mode in Codex. Repeat for the other mode if you follow the system appearance.
4. Use **Save JSON** to back up the DSH scheme before moving the editor or updating the plugin. **Import scheme** accepts that JSON as a new copy. The desktop import accepts a single `codex-theme-v1:` string.

The HTML works offline. Edits stay in browser storage for that file when available. The editor never modifies a running application. To restore a previous Codex theme, import its saved string.

## Install in Codex

With a recent Codex CLI and Git, run the following commands. The generator uses Node.js 22.

```sh
codex plugin marketplace add Barryshen1/dsh-claude-style --ref codex-plugin
codex plugin add codex-style@codex-style-tools
```

In a new Codex chat, try “Use Codex Style to open the DSH Claude Style editor” or “Generate the original Claude light and dark themes for Codex.” The offline HTML and the preset list also work on their own.

## What carries over

| DSH setting | Codex desktop |
| --- | --- |
| Accent, canvas and text | Custom accent, surface and ink for each appearance |
| Links | Skill label colour, with the original link colours in the preview |
| Data colours | Added and removed lines in diffs |
| Claude, system or default typeface | UI, content and code font stacks using locally available fonts |
| Sidebar | Opaque by default, with optional translucency |

The previews illustrate DSH's inline code, borders and sidebar. Codex controls the final layout, syntax highlighting and individual components. The plugin uses Codex syntax colours, with interface contrast set to 45 in light mode and 60 in dark mode. DSH-specific interactions, mascots and proprietary font files stay outside the package.

## Build and check the fork

The `codex` branch contains the source. The `codex-plugin` branch contains the marketplace built from it. The regular DSH build stays independent.

```sh
git clone --branch codex https://github.com/Barryshen1/dsh-claude-style.git
cd dsh-claude-style
npm ci --ignore-scripts
node scripts/build/codex.mjs
node scripts/checks/codex.mjs
```

The checks use Chrome and an isolated offline browser profile. To install a local build, use `codex plugin marketplace add "$PWD/lib/codex"` and then the same plugin command as above. The following examples run from the source checkout.

```sh
generator=lib/codex/plugins/codex-style/skills/codex-style/scripts/dsh.cjs
node "$generator" --list
node "$generator" claude dark
node "$generator" forest light --typeface system --accent '#206548'
node "$generator" --scheme my-scheme.json dark
```

## 中文使用方法

下载并打开离线编辑器，点击方案名称选择配色，点击色块或「管理」编辑。可以先「复制」方案，再修改强调色以及明暗两套背景和正文颜色。先备份 Codex 当前主题，再将浅色和深色预览下的「复制主题」结果，分别导入 Codex 桌面版「设置 → 外观」中的对应模式。

「保存 JSON」可备份整套 DSH 配色方案，「导入方案」将它添加为副本。安装上面的插件后，也可以在 Codex 新对话中输入「用 Codex Style 打开 DSH 配色编辑器」。Codex 保留自己的布局、代码高亮和交互方式，字体取决于本机安装情况。
