return {
	"mrcjkb/rustaceanvim",
	opts = {
		server = {
			default_settings = {
				["rust-analyzer"] = {
					cargo = {
						-- Build into target/rust-analyzer so it never fights terminal cargo for the build lock.
						targetDir = true,
					},
					-- Skip warming caches for every crate at startup.
					cachePriming = { enable = false },
					-- Drop the "Run | Debug" / reference-count code lenses.
					lens = { enable = false },
				},
			},
		},
	},
}
