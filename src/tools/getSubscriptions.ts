import { z } from "zod";
import { type PublicClient, type Address, parseAbiItem } from "viem";
import type { Config } from "../config.js";

export const getSubscriptionsSchema = z.object({
  assetAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Asset contract address"),
  activeOnly: z.boolean().default(false).describe("If true, return only currently active subscriptions"),
  fromBlock: z.number().optional().describe("Start block for event scan fallback (default: 0)"),
});

export type GetSubscriptionsInput = z.infer<typeof getSubscriptionsSchema>;

type SubscriptionEntry = {
  subscriber: string;
  payer: string;
  endTime: string;
  isActive: boolean;
  nonce: string;
};

export async function getSubscriptions(
  input: GetSubscriptionsInput,
  config: Config,
  publicClient: PublicClient,
): Promise<SubscriptionEntry[]> {
  const assetAddress = input.assetAddress as Address;

  let entries: SubscriptionEntry[];

  if (config.INDEXER_URL) {
    entries = await getSubscriptionsFromIndexer(config.INDEXER_URL, assetAddress);
  } else {
    entries = await getSubscriptionsFromChain(publicClient, assetAddress, input.fromBlock ?? 0);
  }

  if (input.activeOnly) {
    return entries.filter((e) => e.isActive);
  }

  return entries;
}

async function getSubscriptionsFromIndexer(indexerUrl: string, assetAddress: Address): Promise<SubscriptionEntry[]> {
  const query = `{
    subscriptions(where: { assetId_contains: "${assetAddress.toLowerCase()}" }) {
      items {
        subscriber
        payer
        endTime
        isActive
        nonce
      }
    }
  }`;

  const res = await fetch(indexerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });

  if (!res.ok) throw new Error(`Indexer request failed: ${res.status}`);
  const data = await res.json() as { data: { subscriptions: { items: SubscriptionEntry[] } } };
  return data.data.subscriptions.items;
}

async function getSubscriptionsFromChain(
  publicClient: PublicClient,
  assetAddress: Address,
  fromBlock: number,
): Promise<SubscriptionEntry[]> {
  const now = BigInt(Math.floor(Date.now() / 1000));

  const [addedLogs, renewedLogs, extendedLogs] = await Promise.all([
    publicClient.getLogs({
      address: assetAddress,
      event: parseAbiItem("event SubscriptionAdded(bytes32 indexed subscriber, uint256 indexed startTime, uint256 indexed endTime, address payer, uint256 subscriptionPrice, uint256 registryFeeShare)"),
      fromBlock: BigInt(fromBlock),
      toBlock: "latest",
    }),
    publicClient.getLogs({
      address: assetAddress,
      event: parseAbiItem("event SubscriptionRenewed(bytes32 indexed subscriber, uint256 indexed startTime, uint256 indexed endTime, uint256 nonce, address payer, uint256 subscriptionPrice, uint256 registryFeeShare)"),
      fromBlock: BigInt(fromBlock),
      toBlock: "latest",
    }),
    publicClient.getLogs({
      address: assetAddress,
      event: parseAbiItem("event SubscriptionExtended(bytes32 indexed subscriber, uint256 indexed endTime)"),
      fromBlock: BigInt(fromBlock),
      toBlock: "latest",
    }),
  ]);

  // Track latest state per subscriber — later events win
  const state = new Map<string, { endTime: bigint; payer: string; nonce: string }>();

  for (const log of addedLogs) {
    const subscriber = log.args.subscriber ?? "";
    state.set(subscriber, {
      endTime: log.args.endTime ?? 0n,
      payer: log.args.payer ?? "",
      nonce: "0",
    });
  }

  for (const log of renewedLogs) {
    const subscriber = log.args.subscriber ?? "";
    const existing = state.get(subscriber);
    const endTime = log.args.endTime ?? 0n;
    if (!existing || endTime > existing.endTime) {
      state.set(subscriber, {
        endTime,
        payer: log.args.payer ?? existing?.payer ?? "",
        nonce: String(log.args.nonce ?? 0),
      });
    }
  }

  for (const log of extendedLogs) {
    const subscriber = log.args.subscriber ?? "";
    const existing = state.get(subscriber);
    const endTime = log.args.endTime ?? 0n;
    if (existing) {
      state.set(subscriber, { ...existing, endTime });
    }
  }

  return Array.from(state.entries()).map(([subscriber, s]) => ({
    subscriber,
    payer: s.payer,
    endTime: String(s.endTime),
    isActive: s.endTime > now,
    nonce: s.nonce,
  }));
}
