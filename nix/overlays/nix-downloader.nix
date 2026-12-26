# Sources that aren't in cache.nixos.org (unfree, or not built by Hydra) are
# fetched from upstream. nixpkgs' fetchurl does that with curl inside a
# sandboxed build; <nix/fetchurl.nix> is a builtin:fetchurl derivation that the
# Nix daemon downloads itself, like any substitute.
_final: prev: {
  claude-code = prev.claude-code.overrideAttrs (old: {
    src = import <nix/fetchurl.nix> {
      inherit (old.src) url name;
      sha256 = old.src.outputHash;
    };
  });
}
