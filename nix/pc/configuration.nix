{
  pkgs,
  ...
}:
{
  imports = [
    ./hardware-configuration.nix
    ./configs/system.nix
  ];

  nix.settings = {
    experimental-features = [
      "nix-command"
      "flakes"
    ];
    max-substitution-jobs = 4;
    http-connections = 8;
    auto-optimise-store = true;
  };

  services.journald.settings.Journal.SystemMaxUse = "300M";

  nixpkgs.hostPlatform = "x86_64-linux";
  nixpkgs.config = {
    allowUnfree = true;
    # android_sdk.accept_license = true;
  };

  users.users.bahnasawy = {
    isNormalUser = true;
    extraGroups = [
      "wheel"
      "kvm"
      "adbusers"
      "docker"
      "libvirtd"
      "ydotool" # access to ydotoold socket for synthetic input
    ]; # Enable ‘sudo’ for the user.
    shell = pkgs.zsh;
    createHome = true;
    linger = true;
  };

  users.defaultUserShell = pkgs.zsh;

  # Passwordless sudo for the primary user (explicitly requested 2026-09-30):
  # enables autonomous rebuilds and system administration by OpenClaw.
  security.sudo.extraRules = [
    {
      users = [ "bahnasawy" ];
      commands = [
        {
          command = "ALL";
          options = [ "NOPASSWD" ];
        }
      ];
    }
  ];
  boot = {
    kernelPackages = pkgs.linuxPackages_latest;

    extraModprobeConfig = ''
      blacklist nouveau
      options nouveau modeset=0
    '';
    blacklistedKernelModules = [
      "nouveau"
      "nvidia"
      "nvidia_drm"
      "nvidia_modeset"
    ];
  };

  services = {
    udev.extraRules = ''
      # Remove NVIDIA USB xHCI Host Controller devices, if present
      ACTION=="add", SUBSYSTEM=="pci", ATTR{vendor}=="0x10de", ATTR{class}=="0x0c0330", ATTR{power/control}="auto", ATTR{remove}="1"
      # Remove NVIDIA USB Type-C UCSI devices, if present
      ACTION=="add", SUBSYSTEM=="pci", ATTR{vendor}=="0x10de", ATTR{class}=="0x0c8000", ATTR{power/control}="auto", ATTR{remove}="1"
      # Remove NVIDIA Audio devices, if present
      ACTION=="add", SUBSYSTEM=="pci", ATTR{vendor}=="0x10de", ATTR{class}=="0x040300", ATTR{power/control}="auto", ATTR{remove}="1"
      # Remove NVIDIA VGA/3D controller devices
      ACTION=="add", SUBSYSTEM=="pci", ATTR{vendor}=="0x10de", ATTR{class}=="0x03[0-9]*", ATTR{power/control}="auto", ATTR{remove}="1"
    '';

    teamviewer.enable = true;
  };

  system.stateVersion = "24.11";
  networking.hostName = "pc";
  networking.networkmanager.enable = true;
  environment = {
    defaultPackages = with pkgs; [ networkmanager ];

    systemPackages = with pkgs; [
      # SDDM login theme for the Plasma rice.
      (catppuccin-sddm.override {
        flavor = "mocha";
        accent = "mauve";
        font = "Inter";
        fontSize = "10";
      })
      dive
      podman-tui
      docker-compose
      clinfo
      gcc
    ];

    sessionVariables = {
      LD_LIBRARY_PATH = "${pkgs.stdenv.cc.cc.lib}/lib";
    };

  };

  time.timeZone = "Africa/Cairo";
}
