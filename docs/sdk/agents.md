# Agents

For edits, [install Cadaver](../dev/release.md#install) and run `cadaver parity --help` in the agent’s shell. Expect drawing commands. A WebDAV client has the same name.

For read-only tools on one drawing, skip to [MCP](#mcp).

## Install

Install the [skill](../../plugin/skills/cadaver/SKILL.md) with [skills.sh](https://skills.sh/docs) or choose one plugin below. Both use the same instructions.

```sh
npx skills add Archee-Studio/cadaver --skill cadaver
```

Review the [plugin](../../plugin) before using Grok’s `--trust`, which skips confirmation.

| Agent | Install |
| --- | --- |
| Claude Code | `claude plugin install cadaver --marketplace Archee-Studio/cadaver` |
| Codex | `codex plugin marketplace add Archee-Studio/cadaver && codex plugin add cadaver@cadaver` |
| OpenCode | `opencode plugin add 'github:Archee-Studio/cadaver#main::path:plugin'` |
| Antigravity | `agy plugin install https://github.com/Archee-Studio/cadaver/tree/main/plugin` |
| Muse Code | `muse plugins marketplace add cadaver https://github.com/Archee-Studio/cadaver && muse plugins install cadaver@cadaver` |
| Grok Build | `grok plugin install Archee-Studio/cadaver#plugin --trust` |

## Run once

In a trusted project, put a copy of `plan.dwg` in the current directory. Set the prompt in a POSIX shell and run one row.

```sh
task='Use Cadaver to count the circles in plan.dwg. Leave the file unchanged.'
```

| Agent | Check installation | Run without a window | MCP default |
| --- | --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/plugins/install) | `claude plugin details cadaver@cadaver` | `claude -p "$task"` | Local to this project |
| [Codex](https://developers.openai.com/plugins/build/plugins) | `codex plugin list` | `codex exec "$task"` | User |
| [OpenCode](https://opencode.ai/docs/cli/commands) | `opencode api skill.list` | `opencode run "$task"` | Project |
| [Antigravity](https://antigravity.google/docs/cli/reference/) | `agy plugin list` | `agy -p "$task"` | User |
| [Muse Code](https://dev.meta.ai/docs/muse-code/extending) | `muse plugins inspect cadaver` | `muse exec "$task"` | User |
| [Grok Build](https://grok.com/news/grok-plugin-marketplace) | `grok plugin details cadaver` | `grok -p "$task"` | User |

Look for `cadaver`. OpenCode can return an empty list during startup. Retry after it loads. Keep tool approvals on. Compare the answer with `cadaver parity plan.dwg`.

## MCP

With Node installed, download one [npm archive](https://github.com/Archee-Studio/cadaver/releases) into a private folder with the drawing. Replace `codex` with any CLI above. Run the setup once.

```sh
npm install --prefix "$PWD" ./archee-studio-cadaver-*.tgz
codex mcp add cadaver -- node "$PWD/node_modules/@archee-studio/cadaver/mcp.js" "$PWD/plan.dwg"
codex mcp list
```

Ask for `summary` in a new session. The [tools](blood.md#mcp) use a startup snapshot and stay read-only on disk except `run_lisp` when called with `dry_run: false`. Use `entities` with `compact` or `fields`, `query` with `compact` or `count_only`, and `preview` with `diff` or `compact` to keep context small. Use `solve_constraints` to evaluate 2D geometric constraints, `draft_preview` to test new drawing specs (with optional PNG preview) in memory, `geom2d` for stateless 2D geometry operations (booleans, fillet, chamfer, offset, trim, extend, break, arrays and NURBS), and `run_lisp` to run AutoLISP or `.scr` scripts (`dry_run: true` by default with optional `diff`; pass the current `revision` with `output_path` or `in_place: true` and `dry_run: false` to write atomically). Pass `preview`'s `revision` to CLI `edit --revision` when saving a copy. Restart the server after edits. Other shell permissions still apply.

User settings follow you across projects. Remove the entry with `codex mcp remove cadaver` using your CLI name. In OpenCode, remove `mcp.servers.cadaver` from `opencode.json`. Keep local paths out of Git.

## Add an agent

1. Point the client at the [skill](../../plugin/skills/cadaver/SKILL.md) or the [plugin manifest](../../plugin/plugin.json). Keep one copy of the instructions.
2. Use the [shared catalog](../../.claude-plugin/marketplace.json) for Claude Code, Codex and Muse Code. It points to `./plugin`. Add an [adapter](../../plugin/opencode.ts) only when a client needs one.
3. In a clean profile, check discovery, run the count above and compare the original bytes. Test MCP with a path containing spaces. Record installation and task results separately.
