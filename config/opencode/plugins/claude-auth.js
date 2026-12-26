// Loads opencode-claude-auth (use Claude Code's credentials for the anthropic
// provider) from the Nix store instead of letting opencode fetch it from npm.
// home-manager links the package to the path below on hosts that install it
// (see nix/pc/configs/dots.nix); elsewhere this plugin does nothing.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const entry = join(
  homedir(),
  ".local/share/opencode-nix-plugins/opencode-claude-auth/dist/index.js",
);

const mod = existsSync(entry) ? await import(entry) : null;

// opencode 2.x wants a default { id, server | setup } definition; the package
// (0.7.3) still exports a bare v1 plugin function, so wrap it.
export default {
  id: "opencode-claude-auth",
  server: mod?.ClaudeAuthPlugin ?? (async () => ({})),
  setup() {},
};
