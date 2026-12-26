{
  description = "opencode from the latest GitHub release binaries";

  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = builtins.attrNames (builtins.fromJSON (builtins.readFile ./sources.json)).assets;
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      overlays.default = final: _prev: {
        opencode = final.callPackage ./package.nix { };
      };

      packages = forAllSystems (pkgs: rec {
        opencode = pkgs.callPackage ./package.nix { };
        default = opencode;
      });
    };
}
