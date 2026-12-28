-- Options are automatically loaded before lazy.nvim startup
-- Default options that are always set: https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/options.lua
-- Add any additional options here

vim.g.mapleader = ","
vim.g.maplocalleader = "\\"
vim.g.lazyvim_lua_lsp = "emmylua_ls"

vim.diagnostic.config({
	update_in_insert = false, -- key setting
})

vim.lsp.inlay_hint.enable(false)
vim.o.fillchars = "eob: ,fold: ,foldopen:,foldsep: ,foldinner: ,foldclose:"

-- Rust: let bacon-ls own diagnostics so rust-analyzer doesn't also run cargo check on save.
vim.g.lazyvim_rust_diagnostics = "bacon-ls"

-- Disable all snacks animations (scroll, indent scope, dim, etc.)
vim.g.snacks_animate = false
