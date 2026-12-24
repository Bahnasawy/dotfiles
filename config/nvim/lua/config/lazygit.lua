-- Helpers called by the embedded lazygit (see plugins/ui/snacks.lua) through
-- `nvim --server "$NVIM" --remote-expr`, so files picked in lazygit open in
-- this Neovim instance instead of a nested one.
local M = {}

---@return snacks.win[]
local function terminals()
	return vim.tbl_filter(function(win)
		local term = vim.b[win.buf].snacks_terminal
		local cmd = term and term.cmd
		return (type(cmd) == "table" and cmd[1] or cmd) == "lazygit"
	end, Snacks.terminal.list())
end

-- Hide the lazygit float so focus returns to the window it was opened from.
-- Runs synchronously over RPC: the float is gone before lazygit sends the file.
-- lazygit itself must stay alive here, it is still running the edit command.
function M.hide()
	for _, win in ipairs(terminals()) do
		win:hide()
	end
	vim.cmd.stopinsert()
	return ""
end

-- Kill the hidden lazygit once the file is open, so the next open starts fresh.
-- Hiding drops snacks' auto-close autocmds, so the buffer is wiped here instead.
-- Scheduled so this RPC call returns before its caller dies with lazygit.
function M.quit()
	vim.schedule(function()
		for _, win in ipairs(terminals()) do
			pcall(vim.api.nvim_buf_delete, win.buf, { force = true })
		end
	end)
	return ""
end

return M
