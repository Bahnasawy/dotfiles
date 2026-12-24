# Model Optimizer

A Claude Code mod. Before Claude starts on a prompt, a short Haiku call picks the model the prompt needs: Haiku, Sonnet, Opus or Fable. The mod then names that model on every main-chat request. Subagents are left alone.

`/model` keeps showing your own model. The `Model <tier>` label in the footer, or `/model-optimizer`, shows the one in use. If you change `/model` yourself, the mod lets go.

Switching mid-chat re-reads the whole conversation once at full price (the prompt cache is per model).

## Commands

- `/model-optimizer` shows the mode and the model in use.
- `/model-optimizer suggest` (default) asks before switching when the pick differs.
- `/model-optimizer auto` switches on every prompt without asking.
- `/model-optimizer first` picks only on the first prompt of a chat.
- `/model-optimizer reset` drops the current pick.
- `/model-optimizer off` and `on`.

## Install

```
/plugin marketplace add ~/dotfiles/config/claude-plugins/model-optimizer
/plugin install model-optimizer@model-optimizer
```

Tests: `claude plugin test plugins/model-optimizer`. Log: `~/.claude/mods-logs/model-optimizer.log`.
