export type Tier = 'haiku' | 'sonnet' | 'opus' | 'fable'

export type Band = {
  /** Changes with every new band, so an old timer never clears a newer one. */
  id: number
  /** The tier the picker chose. */
  tier: Tier
  /** The tier the chat ran on when the prompt went in. */
  from: Tier | ''
  /** One short reason, from the picker. */
  why: string
}

export type Override = {
  /** The tier the mod puts on every main-chat request. */
  tier: Tier
  /** The model the session itself named when the mod took over; when it changes, the person moved /model and the mod lets go. */
  base: string
}

declare module 'claude-code' {
  interface PluginState {
    'model-optimizer': {
      band: Band | null
      override: Override | null
    }
  }
}
