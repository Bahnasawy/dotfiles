# Native libraries for building and running Rust GUI crates (GPUI, wgpu,
# winit, ...) with a plain `cargo run`, outside a nix devShell.
#
#   PKG_CONFIG_PATH  build scripts of -sys crates (yeslogic-fontconfig-sys, ...)
#   LIBRARY_PATH     crates that `#[link]` without pkg-config (xkbcommon)
#   LD_LIBRARY_PATH  libraries loaded with dlopen at run time (wayland, vulkan)
#
# Set in .zshenv rather than home.sessionVariables: hm-session-vars.sh only runs
# once per login, so changes there need a re-login to reach new shells.
{ pkgs, lib, ... }:
let
  libs = with pkgs; [
    fontconfig
    freetype
    libxkbcommon
    wayland
    vulkan-loader
    libx11
    libxcb
    libxcursor
    libxi
    libxrandr
  ];

  # Requires.private that nixpkgs doesn't propagate (wayland-client, xcb).
  pcOnly = with pkgs; [
    libffi
    libxdmcp
  ];

  # pkgconf also resolves Requires.private (freetype2 -> zlib, libpng, ...;
  # wayland-client -> libffi). Those are the packages' propagatedBuildInputs.
  withPropagated =
    pkgs':
    map (x: x.pkg) (
      builtins.genericClosure {
        startSet = map (p: {
          key = p.outPath;
          pkg = p;
        }) pkgs';
        operator =
          x:
          map (p: {
            key = p.outPath;
            pkg = p;
          }) (lib.filter lib.isDerivation (x.pkg.propagatedBuildInputs or [ ]));
      }
    );

  pkgConfigDirs = lib.concatMap (p: [
    "${lib.getDev p}/lib/pkgconfig"
    "${lib.getDev p}/share/pkgconfig"
  ]) (withPropagated (libs ++ pcOnly));
  libDirs = map (p: "${lib.getLib p}/lib") libs;

  # zsh: tie each colon-separated var to a unique (-U) array, so nested shells
  # prepend without piling up duplicates.
  prepend = var: dirs: ''
    typeset -TUx ${var} ${lib.toLower var}
    ${lib.toLower var}=(${lib.escapeShellArgs dirs} ''$${lib.toLower var})
  '';
in
{
  # pkgconf (packages.nix) only ships `pkgconf`; build scripts call `pkg-config`.
  # A plain alias: adding pkgs.pkg-config collides with pkgconf on pkg.m4.
  home.packages = [
    (pkgs.runCommand "pkg-config-alias" { } ''
      mkdir -p $out/bin
      ln -s ${pkgs.pkgconf}/bin/pkgconf $out/bin/pkg-config
    '')
  ];

  # ~/.cargo/config.toml is absent otherwise; 24 threads x ~1 GB per rustc/link
  # job on a 15 GB box pushes it into swap. Half the threads keeps it usable.
  home.file.".cargo/config.toml".text = ''
    [build]
    jobs = 12
  '';

  # Run cargo in its own cgroup: low CPU/IO weight so the desktop keeps getting
  # scheduled, and a memory ceiling so a runaway link throttles (MemoryHigh)
  # or gets killed (MemoryMax) instead of swapping the whole machine to death.
  programs.zsh.initContent = ''
    cargo() {
      command systemd-run --user --scope --quiet --collect \
        -p CPUWeight=20 -p IOWeight=20 -p MemoryHigh=9G -p MemoryMax=11G -p MemorySwapMax=2G \
        -- nice -n 15 ionice -c 3 cargo "$@"
    }
  '';

  programs.zsh.envExtra = lib.concatStrings [
    (prepend "PKG_CONFIG_PATH" pkgConfigDirs)
    (prepend "LIBRARY_PATH" libDirs)
    (prepend "LD_LIBRARY_PATH" libDirs)
  ];
}
