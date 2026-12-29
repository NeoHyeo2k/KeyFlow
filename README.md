# KeyFlow

**English** | [中文](README.zh-CN.md)

A web app for practicing coding shortcuts in a real code editor (Monaco, the editor inside VS Code). It runs entirely in the browser with no account, and stores your data in localStorage.

KeyFlow is built for people who write Python on a Mac, in VS Code or on LeetCode, and want to rely less on the mouse and arrow keys. Windows keyboards connected to a Mac are supported. Shortcuts for Windows itself are not.

## Getting started

You need Node.js 22 or later.

```bash
npm install
npm run dev        # development, http://localhost:5173 by default
npm run build      # type check, production build into dist/, dependency check
npm run preview    # serve the production build
```

To deploy on Vercel, import the repository and choose the Vite preset. The build command is `npm run build` and the output directory is `dist`. The app uses hash routes, so it needs no rewrite rules.

Chrome or Edge is recommended. Safari may keep `Cmd + Shift + \` for itself, and Firefox may keep `Cmd + Shift + K`.

## Features

- **Levels**: 7 levels with 20 randomly generated tasks and starting positions per round, in Guided or Muscle memory mode.
- **Timed**: 30, 60 or 120 seconds, with your choice of levels.
- **Free practice**: edit or paste your own code and see what each shortcut does.
- **No-mouse challenge and disabled arrow keys**: optional for both levels and timed runs.
- **Stats**: practice heatmap, keyboard mastery, most missed shortcuts and personal bests.
- **Data backup**: export your records and settings as a code, then paste it on another device or after clearing browser data.
- **Two languages**: English and Chinese. Switch in the navigation bar or in Settings. The first visit uses whichever of the two comes first in your browser's language list, or English if neither is listed.
- **Settings**: four shortcut profiles, custom keys, modifier mapping, keyboard layout detection, and dark and light themes.

Everything works from the keyboard. Press `F`, `L`, `T`, `S` or `,` to switch pages, and a number key to start a level. During practice, `Esc` opens the menu; then press `R` to restart, `S` to skip, `H` to toggle hints or `Q` to quit.

## Using a Windows keyboard on a Mac

Shortcuts depend on the operating system, not on what is printed on the keys. On a Mac, the `Win` key acts as Command and `Alt` acts as Option. Go to **Settings → Keyboard → Detect** and press the key directly left of the space bar. Key names across the app will then match your keyboard.

## How tasks are checked

- Only the result counts: the text, the cursor's line and column, and the selected ranges. Tasks that require certain keys also check that you used them. Other editing keys are blocked and count as a mistake.
- Free-form tasks accept any keyboard method, and some code tasks accept equivalent code. Trailing spaces are ignored.
- Accuracy is completed tasks ÷ (completed tasks + mistakes). Skipping a task counts as one mistake.
- Reaction time runs from when a task appears to your first key press. For a single shortcut, it runs from your previous key press and is capped at 10 seconds.
- Mastery is 70% accuracy and 30% speed, scaled down below 10 uses. Shortcuts you miss or react to slowly appear more often.
- Practice time excludes gaps of more than 10 seconds without a key press.

## Simulated and real behavior

Monaco runs the editing commands, and KeyFlow maps your keys to them. The table under **Settings → Shortcuts and where they work** shows whether each shortcut also works in native macOS text fields, VS Code and LeetCode. Some differences to know about:

- Closing brackets already in a task count as just auto-closed, so you can type over them. By default, VS Code only overwrites brackets it auto-closed itself.
- The macOS profile uses VS Code's word rules, which differ slightly from native text fields around punctuation. Auto-closing brackets are simulated in this profile.
- TabOut needs an extension in VS Code.
- The LeetCode profile assumes that LeetCode uses Monaco and submits with `Cmd + Enter`. It has not been tested key by key on the LeetCode site, so check the live page.
- A web page cannot read your keyboard model, which is why layout detection asks you to press a key.

## Data backup

Backup codes start with `KEYFLOW1-` and contain gzip-compressed JSON: your records, your settings and the code in Free practice. They are not encrypted, so anyone with the code can read the contents.

Importing replaces the records in the current browser and does not merge them. Incomplete or altered codes are rejected, and your existing data stays as it was.

## DOMPurify replacement

Monaco 0.58.0 bundles DOMPurify 3.4.17, which is affected by CVE-2026-140391 and CVE-2026-144292. KeyFlow does not meet the conditions needed to exploit them, but replaces the library anyway:

- `overrides` in `package.json` pins DOMPurify 3.5.2.
- A plugin in `vite.config.ts` makes Monaco use that version instead of its bundled copy.
- `npm run build` ends by checking the version in the output.

Once Monaco ships DOMPurify 3.5.0 or later, you can remove the override, the plugin and `scripts/check-dompurify.mjs`. Do not run `npm audit fix --force`: it downgrades Monaco to a release that bundles an even older DOMPurify.

## Tests

```bash
npm test           # unit tests: editing model, keys, tasks, checking, stats, backup, languages
npm run test:e2e   # end-to-end tests, requires Chrome
```

The end-to-end tests solve 1,408 sampled tasks across the three built-in profiles with real key presses in Chrome. After each key, they compare Monaco's state with the expected state. They also cover the main flows on every page in both languages.

## Project structure

```
src/lib/shortcuts.ts   shortcut definitions and where each one works
src/lib/keys.ts        key normalization, modifier mapping, profiles
src/lib/sim.ts         pure editing model used to derive task answers
src/lib/problems.ts    task generation; code samples are in snippets.ts
src/lib/judge.ts       checking and live hints
src/lib/adaptive.ts    mastery and adaptive task selection
src/lib/monaco.ts      Monaco setup and command execution
src/lib/store.ts       localStorage persistence
src/lib/backup.ts      backup codes: encoding, validation, cleanup
src/lib/i18n.ts        English messages and Chinese translations
src/components/        editor, keyboard, practice flow
src/pages/             pages
```

In `i18n.ts`, use English messages as lookup keys, e.g. `t("Settings")`. Add each key to `ZH` with its Chinese translation. Use `formatEnglish` for plurals and other dynamic English text.
