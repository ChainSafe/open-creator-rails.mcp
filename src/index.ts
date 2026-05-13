import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { buildPublicClient, buildWalletClient } from "./clients.js";
import { createAsset, createAssetSchema } from "./tools/createAsset.js";
import { revokeSubscription, revokeSubscriptionSchema } from "./tools/revokeSubscription.js";
import { grantSubscription, grantSubscriptionSchema } from "./tools/grantSubscription.js";
import { extendSubscription, extendSubscriptionSchema } from "./tools/extendSubscription.js";
import { batchRevoke, batchRevokeSchema } from "./tools/batchRevoke.js";
import { claimFeesBatch, claimFeesBatchSchema } from "./tools/claimFeesBatch.js";
import { listAssets, listAssetsSchema } from "./tools/listAssets.js";
import { getSubscriptions, getSubscriptionsSchema } from "./tools/getSubscriptions.js";
import { checkSubscription, checkSubscriptionSchema } from "./tools/checkSubscription.js";
import type { Address } from "viem";

const config = loadConfig();
const publicClient = buildPublicClient(config);
const walletClient = buildWalletClient(config);
const registryAddress = config.ASSET_REGISTRY_ADDRESS as Address;

const server = new McpServer({
  name: "open-creator-rails",
  version: "0.1.0",
});

server.tool(
  "ocr_create_asset",
  "Deploy a new Asset contract via the AssetRegistry. Returns the deployed asset address.",
  createAssetSchema.shape,
  async (input) => {
    const result = await createAsset(input, registryAddress, walletClient, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_revoke_subscription",
  "Revoke a subscriber's entitlement on an asset. Asset owner only. Issues a pro-rata refund to the payer.",
  revokeSubscriptionSchema.shape,
  async (input) => {
    const result = await revokeSubscription(input, walletClient, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_grant_subscription",
  "Sponsor a subscription for a subscriber. Operator wallet is the payer — must hold sufficient ERC-20 tokens.",
  grantSubscriptionSchema.shape,
  async (input) => {
    const result = await grantSubscription(input, walletClient, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_extend_subscription",
  "Extend an existing subscription by additional periods. Operator wallet is the payer.",
  extendSubscriptionSchema.shape,
  async (input) => {
    const result = await extendSubscription(input, walletClient, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_batch_revoke",
  "Revoke subscriptions for multiple subscribers on a single asset. Returns per-subscriber success/failure.",
  batchRevokeSchema.shape,
  async (input) => {
    const result = await batchRevoke(input, walletClient, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_claim_fees_batch",
  "Claim accumulated registry fees for multiple subscribers in a single transaction.",
  claimFeesBatchSchema.shape,
  async (input) => {
    const result = await claimFeesBatch(input, registryAddress, walletClient, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_list_assets",
  "List all assets registered under a registry address. Uses indexer if INDEXER_URL is set, otherwise scans on-chain events.",
  listAssetsSchema.shape,
  async (input) => {
    const result = await listAssets(input, config, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_get_subscriptions",
  "Get subscriptions for an asset. Uses indexer if INDEXER_URL is set, otherwise scans on-chain events.",
  getSubscriptionsSchema.shape,
  async (input) => {
    const result = await getSubscriptions(input, config, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "ocr_check_subscription",
  "Check if a subscription is currently active on-chain. Ground-truth check — reads directly from the contract.",
  checkSubscriptionSchema._def.options[0].shape,
  async (input) => {
    const result = await checkSubscription(input, publicClient);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
