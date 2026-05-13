import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
  type PublicClient,
  type WalletClient,
  type Chain,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { Config } from "./config.js";

export function buildChain(chainId: number, rpcUrl: string): Chain {
  return defineChain({
    id: chainId,
    name: `chain-${chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
}

export function buildPublicClient(config: Config): PublicClient {
  const chain = buildChain(config.CHAIN_ID, config.RPC_URL);
  return createPublicClient({ chain, transport: http(config.RPC_URL) });
}

export function buildWalletClient(config: Config): WalletClient {
  const chain = buildChain(config.CHAIN_ID, config.RPC_URL);
  const account = privateKeyToAccount(config.PRIVATE_KEY as `0x${string}`);
  return createWalletClient({ account, chain, transport: http(config.RPC_URL) });
}

export function getOperatorAccount(config: Config) {
  return privateKeyToAccount(config.PRIVATE_KEY as `0x${string}`);
}
