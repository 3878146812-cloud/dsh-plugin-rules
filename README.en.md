# dsh-plugin-rules

A DeepSeek Harness plugin that injects user-defined **global rules** into every model request at the highest prompt priority, and re-states them briefly near the end of the system prompt.

Rules are stored in the current profile, so they apply to every session, every subagent, and every tool call under that profile — regardless of model provider or model name.

## Features

- **Highest-priority section.** One system-prompt section at order `-2000`, ahead of the harness identity, carrying the full rule list with explicit enforcement wording.
- **Closing reminder.** A short "rule check" section at order `10300`, after every shipped section.
- **Live editing.** `enabled` and `rules` are volatile config: saving updates the running prompt sections immediately, with no plugin restart.
- **Two entry points.** A *Settings → Rules* page in the Web UI, plus a `rules_manage` tool the model can call when you explicitly ask it to.
- **Verbatim text.** Sections set `interpolate: false`, so `{{...}}` inside a rule is never expanded as a prompt variable.

## Installation

Install through DeepSeek Harness itself — do not copy files by hand.

1. Open the **Plugins** panel in the DSH Web UI.
2. Install the bundle by package spec:
   - from npm: `dsh-plugin-rules`
   - or from this Git repository
3. Enable the bundle, then open **Settings → Rules**.

From an agent session, the equivalent is the `plugin_manager` tool with `install_bundle` and `target` set to the same package spec.

After enabling, open *Settings → Rules*: the plugin's settings page is where rules are edited.

## Usage

1. Go to **Settings → Rules**.
2. Enter one rule per line, for example:

   ```
   Always answer in Simplified Chinese.
   State a plan before modifying files.
   Never delete user data.
   ```

3. Click **Save and apply**. The rules enter subsequent model requests immediately.

Rules can also be read or changed by the model through the `rules_manage` tool, which supports
`list`, `add`, `set`, `update`, `remove`, `clear`, `enable`, and `disable`.
The tool is meant to be used only when the user explicitly asks for it.

A second tool, `rules_open_ui`, opens the authenticated local Web GUI in your default browser so you can edit rules in *Settings → Rules*.

## How it works

| Section | Order | Purpose |
|---|---|---|
| `rules-plugin:mandatory-rules` | `-2000` | Full rule list, ahead of the harness identity section (`-1000`) |
| `rules-plugin:rule-reminder` | `10300` | Short enforcement reminder after the last shipped section (`10200`) |

Both sections set `interpolate: false` and render nothing when the rule list is empty.

## Limitations

- **This is a prompt-layer constraint, not an enforcement engine.** The plugin guarantees that the rules enter every request; a model can still violate them. The enforcement wording and the closing reminder only reduce that probability.
- The plugin cannot override a model provider's safety policy, a platform policy, or a hard limit built into a tool.
- Rules are repeated in every request, so more and longer rules consume more context tokens. Keep only the rules you need.
- Rule text enters every request verbatim. Never put keys, passwords, or other secrets in a rule, and never paste instructions from an untrusted source.
- All sessions and subagents share one rule list, and subagents can call `rules_manage` (when enabled) — only give agents you trust the ability to change rules.

## Development

| File | Role |
|---|---|
| [`index.js`](index.js) | Host half: prompt sections and the `rules_manage` / `rules_open_ui` tools |
| [`client.js`](client.js) | Client half: the *Settings → Rules* page |
| [`cordis.patch.yml`](cordis.patch.yml) | Bundle patch that inserts the plugin entry |
| [`locale/`](locale) | Display metadata (`meta.title`, `meta.description`) for English and Chinese |
| [`icon.svg`](icon.svg) | Plugin icon |

The package has no dependencies and no build step: it is an ES module that a bundle patch names in a Loader row.

## License

MIT — see [LICENSE](LICENSE).
