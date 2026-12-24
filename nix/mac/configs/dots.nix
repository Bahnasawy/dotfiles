{ config, lib, pkgs, ... }: {
  # Turn on the git clean filter that strips autoMode from config/claude/settings.json
  # (see config/claude/README.md), so the filter is set wherever the symlink is.
  home.activation.claudeSettingsFilter = lib.hm.dag.entryAfter [ "writeBoundary" ] ''
    if [ -d /Users/bahnasawy/dotfiles/.git ]; then
      run ${pkgs.git}/bin/git -C /Users/bahnasawy/dotfiles config filter.claude-settings.clean "${pkgs.jq}/bin/jq --indent 2 'del(.autoMode)'"
      run ${pkgs.git}/bin/git -C /Users/bahnasawy/dotfiles config filter.claude-settings.smudge cat
      run ${pkgs.git}/bin/git -C /Users/bahnasawy/dotfiles config filter.claude-settings.required true
    fi
  '';
  # ~/.claude/settings.json links straight to the repo file. Only settings.json: the rest
  # of ~/.claude is history, sessions, caches, plugin installs. Not a home.file entry:
  # that link goes through the read-only Nix store, and Claude Code writes its temp file
  # beside the first link target, so every settings write failed with EROFS.
  home.activation.claudeSettingsLink = lib.hm.dag.entryAfter [ "linkGeneration" ] ''
    src=/Users/bahnasawy/dotfiles/config/claude/settings.json
    dst=$HOME/.claude/settings.json
    if [ ! -e "$src" ]; then
      echo "claudeSettingsLink: $src is missing, leaving $dst alone" >&2
    elif [ -e "$dst" ] && [ ! -L "$dst" ]; then
      echo "claudeSettingsLink: $dst is a regular file, move it aside (see config/claude/README.md)" >&2
    else
      run mkdir -p "$HOME/.claude"
      run ln -sfn "$src" "$dst"
    fi
  '';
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

      ".config/herdr" = {
        source = config.lib.file.mkOutOfStoreSymlink "/Users/bahnasawy/dotfiles/config/herdr";
        recursive = true;
      };
    };
  };
}
