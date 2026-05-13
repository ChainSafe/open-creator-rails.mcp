import { encodeAbiParameters, keccak256, parseAbiParameters, type Address } from "viem";

/**
 * Derives the on-chain bytes32 subscriber ID from an application-defined
 * subscriberId string and a wallet address.
 *
 * Formula: keccak256(abi.encode(subscriberId, subscriberAddress))
 *
 * This is the canonical formula defined in the apex invariant
 * subscriber_derivation_cross_sdk_consistency. It matches the pattern used
 * by cancelSubscription's identity derivation on Asset.sol.
 */
export function deriveSubscriberId(subscriberId: string, subscriberAddress: Address): `0x${string}` {
  const encoded = encodeAbiParameters(
    parseAbiParameters("string, address"),
    [subscriberId, subscriberAddress]
  );
  return keccak256(encoded);
}
