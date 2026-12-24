{
  pkgs,
  config,
  lib,
  ...
}:
{
  home.packages = with pkgs; [
    mkalias
    lazygit
    openssh
    zoxide
    fzf
    nodejs_24
    tree-sitter
    rustup
    wget
    doppler
    gh
    nixd
    alejandra
    deadnix
    statix
    ripgrep
    cocoapods
    sqlite
    luarocks
    lua5_1
    fd
    go
    htop
    ngrok
    dwt1-shell-color-scripts
    nixfmt
    uv
    ghostscript
    fastfetch
    btop
    cargo-cross
    bacon
    exercism
    zig
    tmux
    just
    lazydocker
    awscli2
    gitmux
    television
    sesh
    neovim
    postgresql
    jujutsu
    blazingjj
    curl
    herdr
    tuios
    # 18.23.0: PTY e2e tests (e2e_capture, e2e_pty) fail in the darwin sandbox
    (atuin.overrideAttrs { doCheck = false; })
    yazi
    # Language servers for the Claude Code LSP plugins
    typescript-language-server
    pyright
    gopls
  ];

  programs = {
    zsh = {
      enable = true;

      sessionVariables = {
        NIX_LDFLAGS = "${pkgs.libiconv}/lib";
        LIBSQLITE = "${pkgs.sqlite.out}/lib/libsqlite3.dylib";
        ANDROID_HOME = "/Users/bahnasawy/Android/sdk";
        ANDROID_SDK_ROOT = "/Users/bahnasawy/Android/sdk";
        CHROME_EXECUTABLE = "/Applications/Dia.app/Contents/MacOS/Dia";
        CROSS_CONTAINER_ENGINE = "podman";
        CROSS_CONTAINER_OPTS = "--platform=linux/amd64";
        XDG_CONFIG_HOME = "/Users/bahnasawy/.config";
        NIX_PATH = "/Users/bahnasawy/.nix-defexpr/channels:nixpkgs=flake:nixpkgs:/nix/var/nix/profiles/per-user/root/channels";
      };

      defaultKeymap = "viins";

      setOptions = [
        "MENUCOMPLETE"
        "COMPLETE_IN_WORD"
      ];

      autosuggestion.enable = true;

      enableCompletion = true;

      syntaxHighlighting.enable = true;

      shellAliases = {
        man = "batman";
        cd = "z";
        vi = "nvim";
      };

      initContent = lib.mkMerge [
        (lib.mkOrder 550 ''
          zstyle ':completion:*' format $'\e[2;37mCompleting %d\e[m'
          zstyle ':completion:*' menu select
          zstyle ':completion:*' max-results 100
          zstyle ':completion:*' matcher-list 'm:{a-zA-Z}={A-Za-z}'
        '')

        (lib.mkOrder 700 ''
          export CARAPACE_BRIDGES='zsh,fish,bash,inshellisense'
          export PATH="/Users/bahnasawy/.bun/bin:$PATH"
          if [ -n "$REX_BIN_DIR" ]; then
              export PATH="$REX_BIN_DIR:$PATH"
          fi

          # Used by the Claude Code GitHub plugin's MCP server
          if command -v gh >/dev/null; then
            export GITHUB_PERSONAL_ACCESS_TOKEN="$(gh auth token 2>/dev/null)"
          fi
        '')

        (lib.mkOrder 1000 ''
          if [[ -n "$NIX_LDFLAGS" ]]; then
            alias ld='ld -L $NIX_LDFLAGS'
          fi

          db() {
            if [[ "$(uname)" == "Darwin" ]]; then
              nh darwin switch "$HOME/dotfiles/nix" -H mac "$@"
            else
              nh os switch "$HOME/dotfiles/nix" -H "$(hostname)" "$@"
            fi
          }

          collect-garbage() {
            nh clean all
          }

          fu() {
            if [[ "$(uname)" == "Darwin" ]]; then
              nix flake update --flake "$HOME/dotfiles/nix"
            else
              sudo nix flake update --flake "$HOME/dotfiles/nix"
            fi
          }

          dev() {
            if command ls | command grep -q bun; then
              bun run dev "$@"
            fi
          }

          clone-index-repo() {
            gh repo clone "Index-Infotech/$1" -- -c core.sshCommand="ssh -i ~/.ssh/index"
          }

          herdr-lazy() {
            local root
            root=$(herdr plugin list --json | python3 -c \
              "import json,sys;print([p['plugin_root'] for p in json.load(sys.stdin)['result']['plugins'] if p['plugin_id']=='herdr-lazy'][0])")
            "$root/target/release/herdr-lazy" "$@"
          }

          eval "$(atuin init zsh)"
        '')
      ];
    };

    bat = {
      enable = true;
      extraPackages = with pkgs.bat-extras; [ batman ];
    };

    java = {
      enable = true;
      package = pkgs.openjdk17;
    };

    carapace.enable = true;

    starship = {
      enable = true;
      settings = {
        # "$schema" = "https://starship.rs/config-schema.json";
        add_newline = true;
        character = {
          success_symbol = "[➜](bold green)";
          error_symbol = "[➜](bold red)";
        };
      };
    };

    zoxide.enable = true;

    nh = {
      enable = true;
      flake = "/Users/bahnasawy/dotfiles/nix";
      clean = {
        enable = true;
      };
    };

    git = {
      enable = true;
      lfs = {
        enable = true;
      };
      includes = [
        {
          condition = "gitdir:~/fun/**";
          contents = {
            user.email = "yousef.elbahnasawy@gmail.com";
            core.sshCommand = "ssh -i ~/.ssh/personal";
          };
        }
        {
          condition = "gitdir:~/index/**";
          contents = {
            user.email = "yousef.elbahnasawy@indexinfotech.com";
            core.sshCommand = "ssh -i ~/.ssh/index";
          };
        }
        {
          condition = "gitdir:~/dotfiles/**";
          contents = {
            user.email = "yousef.elbahnasawy@gmail.com";
            core.sshCommand = "ssh -i ~/.ssh/personal";
          };
        }
      ];
      settings = {
        user.name = "Yousef Elbahnasawy";
      };
    };
  };
}
