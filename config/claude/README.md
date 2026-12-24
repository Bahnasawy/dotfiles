# Claude Code settings

`~/.claude/settings.json` is a symlink to `config/claude/settings.json`, made in each
host's `nix/<host>/configs/dots.nix`. Only this file is shared: the rest of `~/.claude`
(history, sessions, credentials, plugin cache) stays local.

The link must point straight at the repo file. A `home.file` entry links through the
read-only Nix store, and Claude Code then fails every settings write with `EROFS` (plugin
installs, `/model`, saved permissions). Each host makes the link in
`home.activation.claudeSettingsLink` instead.

`claude plugin marketplace add` writes an `extraKnownMarketplaces` block with this
machine's absolute paths into the file. Delete it before committing.

`autoMode` must live in the user settings file to take effect, but it holds work context
that must not reach this public repo. A git clean filter (`.gitattributes` →
`strip-local.sh`) removes it whenever the file is staged. The filter lives in
`.git/config`, which is not committed. The rebuild sets it up automatically through
`home.activation.claudeSettingsFilter` in `dots.nix`, using jq from nixpkgs.

## Setting up another machine (hand this to an agent there)

Run from the dotfiles clone (`/home/bahnasawy/dotfiles` on Linux,
`/Users/bahnasawy/dotfiles` on macOS):

1. Pull. The rebuild in step 3 turns the filter on. To turn it on before then, or on a
   host without home-manager, run:
   ```sh
   git config filter.claude-settings.clean config/claude/strip-local.sh
   git config filter.claude-settings.smudge cat
   git config filter.claude-settings.required true
   ```
   (needs `jq` on PATH). After the rebuild, check with `git check-attr filter config/claude/settings.json`
   (should print `claude-settings`) and confirm `git diff config/claude/settings.json`
   shows no `autoMode` change once you add one locally.
2. If `~/.claude/settings.json` is a regular file, merge any machine-specific keys you want
   to keep into `config/claude/settings.json` (machine-local, sensitive ones only under
   `autoMode`), then move the old file aside: `mv ~/.claude/settings.json ~/.claude/settings.json.pre-dotfiles`.
3. Rebuild so home-manager creates the symlink (e.g. `nh os switch` on NixOS,
   `darwin-rebuild switch --flake ./nix#mac` on macOS).
4. Install the local plugin marketplaces: `config/claude-plugins/sync.sh`.
5. Add this machine's own `autoMode` block to `config/claude/settings.json` if wanted. It
   stays local thanks to the filter.

Never put secrets or work-identifying details anywhere in this file outside `autoMode`.
Never commit from a clone without the filter once `autoMode` is in its working copy.
