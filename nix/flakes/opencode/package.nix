{
  lib,
  stdenvNoCC,
  autoPatchelfHook,
  unzip,
}:

# opencode from the prebuilt GitHub release binaries rather than the nixpkgs
# source build, which trails upstream releases. Version and hashes are pinned
# in sources.json; run ./update.sh to move to the latest release.
let
  sources = lib.importJSON ./sources.json;
  system = stdenvNoCC.hostPlatform.system;
  asset = sources.assets.${system} or (throw "opencode: no release asset for ${system}");
  isZip = lib.hasSuffix ".zip" asset.name;
in
stdenvNoCC.mkDerivation {
  pname = "opencode";
  inherit (sources) version;

  # builtin:fetchurl: the Nix daemon downloads it, not curl in a sandboxed build.
  src = import <nix/fetchurl.nix> {
    inherit (asset) name;
    url = "https://github.com/sst/opencode/releases/download/v${sources.version}/${asset.name}";
    inherit (asset) hash;
  };

  sourceRoot = ".";

  nativeBuildInputs = lib.optional isZip unzip ++ lib.optional stdenvNoCC.hostPlatform.isLinux autoPatchelfHook;

  # A Bun single-file executable: the JS payload rides inside the binary, so
  # stripping it would destroy the program.
  dontStrip = true;
  dontConfigure = true;
  dontBuild = true;

  installPhase = ''
    runHook preInstall
    install -Dm755 opencode $out/bin/opencode
    runHook postInstall
  '';

  doInstallCheck = true;
  installCheckPhase = ''
    runHook preInstallCheck
    # opencode creates $TMPDIR/opencode, which clashes with the unpacked binary.
    export HOME=$(mktemp -d) TMPDIR=$(mktemp -d)
    $out/bin/opencode --version | grep -F ${sources.version}
    runHook postInstallCheck
  '';

  meta = {
    description = "AI coding agent built for the terminal (upstream release binary)";
    homepage = "https://github.com/sst/opencode";
    license = lib.licenses.mit;
    mainProgram = "opencode";
    platforms = builtins.attrNames sources.assets;
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
  };
}
