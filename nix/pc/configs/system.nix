{
  pkgs,
  ...
}:
{
  boot.loader = {
    systemd-boot.enable = false;
    efi.canTouchEfiVariables = true;
    grub = {
      device = "nodev";
      efiSupport = true;
      useOSProber = true;
    };
  };

  hardware = {
    bluetooth.enable = true; # enables support for Bluetooth
    bluetooth.powerOnBoot = true; # powers up the default Bluetooth controller on boot
  };

  i18n.defaultLocale = "en_US.UTF-8";

  services = {
    blueman.enable = true;

    tailscale.enable = true; # mesh VPN — remote access without static IP (gateway exposure via tailscale serve)

    hardware.openrgb = {
      enable = false; # RGB control GUI/daemon — ROG Falchion keyboard + B660 AURA LED controller
      motherboard = "intel"; # loads i2c modules for motherboard/RAM RGB
    };

    input-remapper.enable = true; # GUI key remapping/macros at evdev level (works on Wayland, TTY, login screen)

    xserver = {
      enable = false;
    };
    displayManager = {
      sddm = {
        enable = true;
        wayland = {
          enable = true;
        };
        autoLogin = {
          relogin = true;
        };
        autoNumlock = true;
        theme = "catppuccin-mocha-mauve";
      };
    };
    desktopManager.plasma6.enable = true;

    pipewire = {
      enable = true;
      pulse.enable = true;
      extraConfig.pipewire.adjust-sample-rate = {
        "context.properties" = {
          "default.allowed-rates" = [
            44100
            48000
          ];
        };
      };
    };

    openssh = {
      enable = true;
      ports = [ 22 ];
      settings = {
        PasswordAuthentication = true;
        AllowUsers = null; # Allows all users by default. Can be [ "user1" "user2" ]
        UseDns = true;
        X11Forwarding = false;
        PermitRootLogin = "prohibit-password"; # "yes", "without-password", "prohibit-password", "forced-commands-only", "no"
      };
    };
    postgresql = {
      enable = true;
      ensureDatabases = [
        "bahnasawy"
        "eshop"
      ];
      package = pkgs.postgresql_18;
      ensureUsers = [
        {
          name = "bahnasawy";
          ensureDBOwnership = true;
          ensureClauses = {
            superuser = true;
            createrole = true;
            createdb = true;
            login = true;
          };
        }
      ];
      authentication = pkgs.lib.mkOverride 10 ''
        #type database  DBuser  auth-method
        local all       all     trust
        host all       all     127.0.0.1/32 md5
      '';
      initialScript = pkgs.writeText "backend-initScript" ''
        REVOKE ALL ON DATABASE eshop FROM bahnasawy;
        GRANT CONNECT ON DATABASE eshop TO bahnasawy;
        GRANT SELECT ON ALL TABLES IN SCHEMA public TO bahnasawy;
        GRANT INSERT ON ALL TABLES IN SCHEMA public TO bahnasawy;
        GRANT UPDATE ON ALL TABLES IN SCHEMA public TO bahnasawy;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO bahnasawy;
        ALTER DATABASE eshop SET search_path TO bahnasawy;
      '';
    };
  };

  hardware.graphics = {
    enable = true;
    enable32Bit = true;
  };

  # Compressed in-RAM swap, used before the disk swap partition (priority 5 vs -1).
  # Cheap overflow for compile spikes instead of stalling on disk I/O.
  zramSwap = {
    enable = true;
    memoryPercent = 50;
  };

  boot.kernelParams = [
    "video=DP-1:2560x1440@170"
    "video=HDMI-A-1:1920x1080@60"
  ];

  programs = {
    zsh.enable = true;
    steam = {
      enable = true;
      extraCompatPackages = with pkgs; [
        proton-ge-bin
      ];
    };
    nix-ld.enable = true;
    nix-ld.libraries = with pkgs; [
      gradle_8
      aapt
      lua-language-server
      libGL
      glib
      glibc
      nspr
      nss
      dbus
      atk
      cups
      cairo
      gtk3
      pango
      libx11
      libxcomposite
      libxdamage
      libxext
      libxfixes
      libxrandr
      libgbm
      expat
      libxcb
      libxkbcommon
      alsa-lib
      fuse
      fuse3
      icu
      stdenv.cc.cc.lib
      # Add any missing dynamic libraries for unpackaged programs
      # here, NOT in environment.systemPackages
    ];
    kdeconnect.enable = true;
    ydotool.enable = true; # synthetic keyboard/mouse input for desktop automation (ydotoold + /dev/uinput)
  };

  fonts.packages = [
    pkgs.nerd-fonts.jetbrains-mono
    pkgs.inter
    pkgs.freetype
  ];

  nix = {
    enable = true;
    settings.max-jobs = 64;
  };

  virtualisation = {
    docker = {
      enable = true;
      enableOnBoot = true;
    };
    podman = {
      enable = false;
      dockerCompat = false;
      defaultNetwork.settings.dns_enabled = true;
      extraPackages = with pkgs; [
        qemu
        virtiofsd
        podman-tui
        gvproxy
      ];
    };
    libvirtd = {
      enable = true;
      qemu = {
        package = pkgs.qemu_kvm;
      };
    };
  };
}
