-- Shell snippets lazygit runs to talk to the Neovim instance it is embedded in.
local remote = { nvim = [[nvim --server "$NVIM"]] }
remote.hide = remote.nvim .. [[ --remote-expr "v:lua.require'config.lazygit'.hide()"]]
remote.quit = remote.nvim .. [[ --remote-expr "v:lua.require'config.lazygit'.quit()"]]

return {
	"folke/snacks.nvim",
	--- @type snacks.Config
	opts = {
		bigfile = { enabled = false },
		quickfile = { enabled = true },
		animate = {
			duration = 1,
		},
		scroll = {
			animate = {
				duration = 1,
			},
		},
		dashboard = {
			enabled = true,
			sections = {
				{ section = "header" },
				{
					pane = 2,
					section = "terminal",
					cmd = "colorscript -e square",
					height = 5,
					padding = 1,
				},
				{ section = "keys", gap = 1, padding = 1 },
				{ pane = 2, icon = " ", title = "Recent Files", section = "recent_files", indent = 2, padding = 1 },
				{ pane = 2, icon = " ", title = "Projects", section = "projects", indent = 2, padding = 1 },
				{
					pane = 2,
					icon = " ",
					title = "Git Status",
					section = "terminal",
					enabled = function()
						return Snacks.git.get_root() ~= nil
					end,
					cmd = "git status --short --branch --renames",
					height = 5,
					padding = 1,
					ttl = 5 * 60,
					indent = 3,
				},
				{ section = "startup" },
			},
		},
		image = {
			enable = true,
		},
		lazygit = {
			config = {
				-- Open files from the embedded lazygit in this Neovim instance, in the
				-- window lazygit was opened from (the preset alone opens a new tab).
				os = {
					editPreset = "nvim-remote",
					edit = remote.hide .. " && " .. remote.nvim .. " --remote {{filename}} && " .. remote.quit,
					editAtLine = remote.hide
						.. " && "
						.. remote.nvim
						.. " --remote {{filename}} && "
						.. remote.nvim
						.. [[ --remote-send "<Cmd>{{line}}<CR>" && ]]
						.. remote.quit,
					openDirInEditor = remote.hide .. " && " .. remote.nvim .. " --remote {{dir}} && " .. remote.quit,
				},
			},
		},
	},
	keys = {
		{ "<leader>zd", function() require("snacks").picker.zoxide() end, desc = "Zoxide" },
	},
}
