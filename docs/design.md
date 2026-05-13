# open-creator-rails.mcp — Design

## What this is

A local stdio MCP server that gives AI clients (Claude Desktop, Cursor) deterministic access to OCR creator operations. It is not a hosted service. It runs as a subprocess of your AI client and communicates over stdin/stdout.

## Transport: stdio, not HTTP

Most MCP servers people encounter are HTTP-based. This one is not. When you add it to `claude_desktop_config.json`, Claude spawns a `node` process and pipes JSON-RPC messages through stdin/stdout. No port is opened. No network exposure exists. The process lives for the duration of your Claude session and exits when you close it.

This is the correct model for a tool that holds a private key. The key never leaves your machine, there is no server to compromise, and the only caller is your own AI client.

## Security model

Three layers:

1. **Your machine** — the process runs locally. No external party can reach it.
2. **Your key** — loaded from `.env` at startup, held in memory, never logged or transmitted.
3. **Your AI client** — Claude proposes an action, you approve it in the chat before any transaction goes out. This is the human-in-the-loop guarantee the MCP protocol provides for free.

## Operator-as-payer mechanics (grant/extend)

`ocr_grant_subscription` and `ocr_extend_subscription` sponsor subscriptions on behalf of end-users. The operator wallet acts as the payer:

1. Server reads the asset's token address and subscription price from the contract.
2. Server signs an EIP-2612 permit from its own wallet, authorizing the Asset contract to pull the subscription payment.
3. Server calls `Asset.subscribe(subscriberBytes32, operatorAddress, assetAddress, price, deadline, v, r, s)`.
4. Tokens flow from the operator wallet to the Asset contract. The subscriber receives the entitlement.

The operator wallet must hold sufficient ERC-20 tokens. The subscriber identity is caller-supplied — the operator address is never used as the subscriber.

## Subscriber identity

All subscriber bytes32 values use the canonical formula:

```
keccak256(abi.encode(subscriberId, subscriberAddress))
```

Where `subscriberId` is an application-defined string and `subscriberAddress` is the end-user's wallet address. This matches the apex invariant `subscriber_derivation_cross_sdk_consistency` and the TypeScript SDK, Unity SDK, and x402 adapter conventions.

## Testnet configuration (Base Sepolia)

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "open-creator-rails": {
      "command": "node",
      "args": ["/path/to/open-creator-rails.mcp/dist/index.js"],
      "env": {
        "RPC_URL": "https://sepolia.base.org",
        "PRIVATE_KEY": "0xyour_operator_key_here",
        "ASSET_REGISTRY_ADDRESS": "0xD27891D6244eDb5088E45B1AbF2791bB17fF7274",
        "CHAIN_ID": "84532"
      }
    }
  }
}
```

Build first: `npm run build` — the entry point is `dist/index.js`.

For development with live reload: `npm run dev` (uses `tsx watch`, also stdio-compatible).

## What is not included

- No subscriber cancellation — `cancelSubscription` is subscriber self-service, not operator territory.
- No registry fee share updates — governance operation, out of scope for a creator console.
- No web UI — this is tooling for AI agents, not a dashboard.
