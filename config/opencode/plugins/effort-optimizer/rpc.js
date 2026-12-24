// Contract between the server part (index.js) and the terminal part (tui.js).
// Plain object: Rpc.define only validates error names and returns its input.

const level = { type: "string" }
const settings = {
  type: "object",
  properties: {
    enabled: { type: "boolean" },
    mode: { type: "string", enum: ["suggest", "auto"] },
    model: { type: "string" },
  },
  required: ["enabled", "mode", "model"],
}

export const EffortOptimizer = {
  id: "effort-optimizer",
  methods: {
    // Input and output schemas are required in practice: OpenCode 2.2.7 fails on a method without them.
    status: { input: { type: "object" }, output: settings },
    configure: {
      input: {
        type: "object",
        properties: {
          enabled: { type: "boolean" },
          mode: { type: "string", enum: ["suggest", "auto"] },
        },
        additionalProperties: false,
      },
      output: settings,
    },
    // The terminal confirms it can show an offer, then answers it.
    ack: {
      input: { type: "object", properties: { requestID: { type: "string" } }, required: ["requestID"] },
      output: { type: "object" },
    },
    answer: {
      input: {
        type: "object",
        properties: {
          requestID: { type: "string" },
          choice: { type: "string", enum: ["switch", "auto", "keep"] },
        },
        required: ["requestID", "choice"],
      },
      output: { type: "object" },
    },
  },
  events: {
    offer: {
      schema: {
        type: "object",
        properties: { requestID: { type: "string" }, sessionID: { type: "string" }, level, from: level, why: { type: "string" } },
        required: ["requestID", "sessionID", "level", "from", "why"],
      },
    },
    resolved: {
      schema: { type: "object", properties: { requestID: { type: "string" } }, required: ["requestID"] },
    },
    applied: {
      schema: {
        type: "object",
        properties: { sessionID: { type: "string" }, level, from: level, why: { type: "string" } },
        required: ["sessionID", "level", "from", "why"],
      },
    },
  },
}
