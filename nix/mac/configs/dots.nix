{ config, ... }: {
  home = {
    file = {
      ".config/tmux" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/tmux";
        recursive = true;
      };
      ".config/opencode" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/opencode";
        recursive = true;
      };
      ".config/nvim" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/nvim";
        recursive = true;
      };
      ".config/ghostty" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/ghostty";
        recursive = true;
      };
      ".config/neovide" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/neovide";
        recursive = true;
      };
      ".config/kitty" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/kitty";
        recursive = true;
      };
      ".config/bat" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/bat";
        recursive = true;
      };
      ".config/yazi" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/yazi";
        recursive = true;
      };
      ".config/tuicr" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/tuicr";
        recursive = true;
      };
      ".config/gh-dash" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/gh-dash";
        recursive = true;
      };
      ".gitmux.conf" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/gitmux.conf";
      };
      ".cargo/config.toml" = {
        text = ''
          [target.aarch64-apple-darwin]
          rustflags = ["-L/opt/homebrew/Cellar/libiconv/1.18/lib"]
        '';
      };
      ".config/sesh" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/sesh";
        recursive = true;
      };

      ".config/atuin" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/atuin";
        recursive = true;
      };

      ".config/tuios" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/tuios";
        recursive = true;
      };

      ".config/btop" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/btop";
        recursive = true;
      };

      # Only settings.json: the rest of ~/.claude is history, sessions, caches, plugin installs.
      ".claude/settings.json" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/claude/settings.json";
      };

      ".config/herdr" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/herdr";
        recursive = true;
      };
    };
  };
}
