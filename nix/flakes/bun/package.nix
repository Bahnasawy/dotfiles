{
  lib,
  stdenvNoCC,
  buildPackages,
  autoPatchelfHook,
  installShellFiles,
  unzip,
}:

# bun from the prebuilt GitHub release binaries rather than nixpkgs, which
# trails upstream releases. Version and hashes are pinned in sources.json; run
# ./update.sh to move to the latest release.
let
  sources = lib.importJSON ./sources.json;
  system = stdenvNoCC.hostPlatform.system;
  asset = sources.assets.${system} or (throw "bun: no release asset for ${system}");
  canRun = stdenvNoCC.buildPlatform.canExecute stdenvNoCC.hostPlatform;
in
stdenvNoCC.mkDerivation {
  pname = "bun";
  inherit (sources) version;

  # builtin:fetchurl: the Nix daemon downloads it, not curl in a sandboxed build.
  src = import <nix/fetchurl.nix> {
    inherit (asset) name;
    url = "https://github.com/oven-sh/bun/releases/download/bun-v${sources.version}/${asset.name}";
    inherit (asset) hash;
  };

  sourceRoot = lib.removeSuffix ".zip" asset.name;

  nativeBuildInputs = [
    unzip
    installShellFiles
  ]
  ++ lib.optional stdenvNoCC.hostPlatform.isLinux autoPatchelfHook;

  dontConfigure = true;
  dontBuild = true;
  dontStrip = true;

  installPhase = ''
    runHook preInstall
    install -Dm755 bun $out/bin/bun
    ln -s bun $out/bin/bunx
    runHook postInstall
  '';

  # Completions come from running bun, which on Linux only works once
  # autoPatchelf (fixupPhase) has set its interpreter, so run after that.
  postPhases = lib.optional canRun "postPatchelf";
  postPatchelf = ''
    export HOME=$(mktemp -d)
    installShellCompletion --cmd bun \
      --bash <(SHELL=bash $out/bin/bun completions) \
      --zsh <(SHELL=zsh $out/bin/bun completions) \
      --fish <(SHELL=fish $out/bin/bun completions)
  '';

  doInstallCheck = canRun;
  installCheckPhase = ''
    runHook preInstallCheck
    [ "$($out/bin/bun --version)" = ${sources.version} ]
    runHook postInstallCheck
  '';

  passthru.updateScript = ./update.sh;

  meta = {
    description = "Incredibly fast JavaScript runtime, bundler, test runner, and package manager (upstream release binary)";
    homepage = "https://bun.sh";
    changelog = "https://bun.sh/blog/bun-v${sources.version}";
    license = with lib.licenses; [
      mit
      lgpl21Only
    ];
    mainProgram = "bun";
    platforms = builtins.attrNames sources.assets;
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
  };
}
