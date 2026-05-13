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

  const logs = await publicClient.getLogs({
    address: assetAddress,
    event: parseAbiItem("event SubscriptionAdded(bytes32 indexed subscriber, address indexed payer, uint256 endTime, uint256 nonce)"),
    fromBlock: BigInt(fromBlock),
    toBlock: "latest",
  });

  const seen = new Map<string, SubscriptionEntry>();
  for (const log of logs) {
    const subscriber = log.args.subscriber ?? "";
    seen.set(subscriber, {
      subscriber,
      payer: log.args.payer ?? "",
      endTime: String(log.args.endTime ?? 0),
      isActive: (log.args.endTime ?? 0n) > now,
      nonce: String(log.args.nonce ?? 0),
    });
  }

  return Array.from(seen.values());
}
