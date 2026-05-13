import { z } from "zod";
import { type PublicClient, type Address, parseAbiItem } from "viem";
import type { Config } from "../config.js";

export const listAssetsSchema = z.object({
  registryAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional().describe("Registry address to filter by (defaults to configured ASSET_REGISTRY_ADDRESS)"),
  fromBlock: z.number().optional().describe("Start block for event scan fallback (default: 0)"),
});

export type ListAssetsInput = z.infer<typeof listAssetsSchema>;

type AssetEntry = {
  assetId: string;
  assetAddress: string;
  owner: string;
  subscriptionPrice: string;
  subscriptionDuration: string;
  tokenAddress: string;
};

export async function listAssets(
  input: ListAssetsInput,
  config: Config,
  publicClient: PublicClient,
): Promise<AssetEntry[]> {
  const registry = (input.registryAddress ?? config.ASSET_REGISTRY_ADDRESS) as Address;

  if (config.INDEXER_URL) {
    return listAssetsFromIndexer(config.INDEXER_URL, registry);
  }

  return listAssetsFromChain(publicClient, registry, input.fromBlock ?? 0);
}

async function listAssetsFromIndexer(indexerUrl: string, registryAddress: Address): Promise<AssetEntry[]> {
  const query = `{
    assetEntitys(where: { registryAddress: "${registryAddress.toLowerCase()}" }) {
      items {
        assetId
        address
        owner
        subscriptionPrice
        subscriptionDuration
        tokenAddress
      }
    }
  }`;

  const res = await fetch(indexerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });

  if (!res.ok) throw new Error(`Indexer request failed: ${res.status}`);
  const data = await res.json() as { data: { assetEntitys: { items: AssetEntry[] } } };
  return data.data.assetEntitys.items;
}

async function listAssetsFromChain(
  publicClient: PublicClient,
  registryAddress: Address,
  fromBlock: number,
): Promise<AssetEntry[]> {
  const logs = await publicClient.getLogs({
    address: registryAddress,
    event: parseAbiItem("event AssetCreated(bytes32 indexed assetId, address indexed asset, uint256 subscriptionPrice, uint256 subscriptionDuration, address tokenAddress, address indexed owner)"),
    fromBlock: BigInt(fromBlock),
    toBlock: "latest",
  });

  return logs.map((log) => ({
    assetId: log.args.assetId ?? "",
    assetAddress: log.args.asset ?? "",
    owner: log.args.owner ?? "",
    subscriptionPrice: String(log.args.subscriptionPrice ?? 0),
    subscriptionDuration: String(log.args.subscriptionDuration ?? 0),
    tokenAddress: log.args.tokenAddress ?? "",
  }));
}
