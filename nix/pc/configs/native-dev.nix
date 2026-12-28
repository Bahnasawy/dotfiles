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

  pkgConfigDirs = lib.concatMap (p: [
    "${lib.getDev p}/lib/pkgconfig"
    "${lib.getDev p}/share/pkgconfig"
  ]) libs;
  libDirs = map (p: "${lib.getLib p}/lib") libs;

  # zsh: tie each colon-separated var to a unique (-U) array, so nested shells
  # prepend without piling up duplicates.
  prepend = var: dirs: ''
    typeset -TUx ${var} ${lib.toLower var}
    ${lib.toLower var}=(${lib.escapeShellArgs dirs} ''$${lib.toLower var})
  '';
in
{
  home.packages = [ pkgs.pkg-config ];

  programs.zsh.envExtra = lib.concatStrings [
    (prepend "PKG_CONFIG_PATH" pkgConfigDirs)
    (prepend "LIBRARY_PATH" libDirs)
    (prepend "LD_LIBRARY_PATH" libDirs)
  ];
}
