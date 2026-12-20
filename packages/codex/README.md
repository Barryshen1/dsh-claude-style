# DSH Claude Style for Codex

[Download the offline editor](https://github.com/Barryshen1/dsh-claude-style/raw/refs/heads/codex-plugin/plugins/codex-style/skills/codex-style/assets/DSH-Claude-Style.html) · [Copy a preset](https://github.com/Barryshen1/dsh-claude-style/blob/codex-plugin/THEMES.md) · [Source](https://github.com/Barryshen1/dsh-claude-style/tree/codex) · [Upstream](https://github.com/Nwflower/dsh-claude-style)

This fork uses the palette cards, scheme manager, colour editor, settings translations and theme tokens from DSH Claude Style 0.23.4. Choose Claude, DeepSeek, Parchment, Forest, Dusk or Rose. Each scheme contains both appearances.

## Codex DSH for Mac

Codex DSH is an independent macOS client for the [Codex app server](https://learn.chatgpt.com/docs/app-server). The theme plugin below is optional. The client reuses DSH's DeepSeek color tokens, logo files, fonts, dashboard CSS and Whalegirl sheets. It renders Codex conversations and actions in its own WebKit window. The OpenAI app keeps its original layout.

Build on macOS 13 or later with Xcode command line tools, Node.js 22, and a signed-in Codex installation that supports the current experimental app-server protocol. Run these commands from the root of the `codex` branch.

```sh
npm ci --ignore-scripts
node scripts/build/codex-desktop.mjs
"lib/codex-desktop/Codex DSH.app/Contents/MacOS/CodexDSH" --check
open "lib/codex-desktop/Codex DSH.app"
```

The locally signed app can be moved to Applications. It looks for the bundled Codex CLI, then a Homebrew installation. Set `CODEX_CLI_PATH` when launching the executable to choose a different CLI. The read-only check prints counts and layout measurements, opens the latest chat if available and exits without starting a turn.

- Choose the folder above the composer before sending. Workspace edits and Read only both request approval when required. Images are sent as local image inputs. Other attachments reference local paths the workspace must permit Codex to read.
- **⌘N** starts a chat, **⌘K** searches loaded titles and folders, and **⌘B** toggles the sidebar. **More** changes the local appearance, display name and mascot. Settings live in `$CODEX_HOME/codex-dsh.json` (normally `~/.codex/codex-dsh.json`).
- Chat history comes from the current account. Opening a chat reads five turns at a time. Sending resumes it. Complete or stop the active turn before switching chats. Avoid writing to the same chat from two windows at once.
- The sidebar clock opens recent chats. Plugins lists installed Codex plugins. Chat counts cover loaded conversations. The calendar uses account token data when available and otherwise shows saved chat activity. DSH-only workflows such as scheduled tasks stay in DSH.

Mac 用户可按上方命令构建并打开独立的 Codex DSH 窗口。点击输入框上方的文件夹选择工作区，在「More」中调整外观、昵称和鲸娘。打开已有会话只读取历史，发送时才继续该会话。请避免在两个窗口同时向同一会话发消息。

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
