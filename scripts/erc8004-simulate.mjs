// SIMULATION ONLY - this script never sends a transaction.
// It builds the ERC-8004 register(agentURI) transaction, adds the ERC-8021
// attribution suffix, and asks the Celo network what WOULD happen.
import { readFileSync } from "node:fs";
import {
  createPublicClient,
  http,
  concat,
  encodeFunctionData,
  decodeFunctionResult,
  formatEther,
  formatGwei,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { toDataSuffix, fromDataSuffix } from "@celo/attribution-tags";

const REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432";
const AGENT_URI = "https://planpal-self.vercel.app/agent.json";
const TAG = "celo_e667c914009d";
const RPC = "https://forno.celo.org";

const abi = [
  {
    type: "function",
    name: "register",
    stateMutability: "nonpayable",
    inputs: [{ name: "agentURI", type: "string" }],
    outputs: [{ name: "agentId", type: "uint256" }],
  },
];

// Read the key from .env (it is never printed).
const line = readFileSync(".env", "utf8")
  .split(/\r?\n/)
  .find((l) => l.startsWith("AGENT_PRIVATE_KEY="));
const raw = line.slice("AGENT_PRIVATE_KEY=".length).trim().replace(/^"|"$/g, "");
const account = privateKeyToAccount(raw.startsWith("0x") ? raw : `0x${raw}`);

// Build the exact calldata.
const callData = encodeFunctionData({ abi, functionName: "register", args: [AGENT_URI] });
const suffix = toDataSuffix(TAG);
const data = concat([callData, suffix]);
const decoded = fromDataSuffix(suffix);

console.log("=== TRANSACTION (not sent) ===");
console.log("Chain:           Celo mainnet (42220)");
console.log("From (owner):   ", account.address);
console.log("To (registry):  ", REGISTRY);
console.log("Function:        register(string agentURI)");
console.log("agentURI:       ", AGENT_URI);
console.log("Value:           0 CELO");
console.log("Fee currency:    CELO (default)");
console.log("Attribution tag:", TAG, "-> decoded codes:", JSON.stringify(decoded?.codes));
console.log("Attribution suffix:", suffix);
console.log("Full calldata:  ", data);
console.log("");

const client = createPublicClient({ chain: celo, transport: http(RPC) });

try {
  const chainId = await client.getChainId();
  console.log("RPC chain ID:   ", chainId, chainId === 42220 ? "(OK)" : "(WRONG CHAIN!)");

  const balance = await client.getBalance({ address: account.address });
  console.log("Wallet balance: ", formatEther(balance), "CELO");

  const registryCode = await client.getCode({ address: REGISTRY });
  console.log("Registry has contract code:", registryCode && registryCode !== "0x" ? "yes" : "NO!");

  const sim = await client.call({ account: account.address, to: REGISTRY, data });
  const nextId = decodeFunctionResult({ abi, functionName: "register", data: sim.data });
  console.log("Simulation:      SUCCESS (would return agentId", nextId.toString() + ", but the real ID comes from the mined event)");

  const gas = await client.estimateGas({ account: account.address, to: REGISTRY, data });
  const gasPrice = await client.getGasPrice();
  console.log("Gas estimate:   ", gas.toString(), "units");
  console.log("Gas price:      ", formatGwei(gasPrice), "gwei");
  console.log("Estimated fee:  ", formatEther(gas * gasPrice), "CELO");
} catch (e) {
  console.log("NETWORK STEP FAILED:", e.shortMessage ?? e.message);
}

try {
  const res = await fetch(AGENT_URI);
  const json = await res.json();
  console.log("agent.json fetch:", res.status, "name =", json.name, "| x402Support =", json.x402Support);
} catch (e) {
  console.log("agent.json fetch FAILED:", e.message);
}
console.log("");
console.log("Nothing was sent. This was a simulation only.");