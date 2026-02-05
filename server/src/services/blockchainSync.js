/**
 * Oriona → Blockchain sync (optional).
 * When BLOCKCHAIN_ENABLED=true, buy/sell can be mirrored on-chain via OrionaFragments contract.
 * Price engine stays off-chain; this only records ownership.
 */

const { Contract, Wallet, JsonRpcProvider } = require("ethers");
const userModel = require("../models/userModel");

const BLOCKCHAIN_ENABLED =
  process.env.BLOCKCHAIN_ENABLED === "true" || process.env.BLOCKCHAIN_ENABLED === "1";
const CONTRACT_ADDRESS = process.env.ORIONA_CONTRACT_ADDRESS || "";
const CHAIN_RPC_URL = process.env.ORIONA_CHAIN_RPC_URL || "";
const PRIVATE_KEY = process.env.ORIONA_BLOCKCHAIN_PRIVATE_KEY || "";

// Minimal ABI for OrionaFragments mint/burn
const ORIONA_FRAGMENTS_ABI = [
  "function mint(address to, uint256 assetId, uint256 amount) external",
  "function burn(address from, uint256 assetId, uint256 amount) external",
];

function getContract() {
  if (!CHAIN_RPC_URL || !PRIVATE_KEY || !CONTRACT_ADDRESS) return null;
  try {
    const provider = new JsonRpcProvider(CHAIN_RPC_URL);
    const signer = new Wallet(PRIVATE_KEY, provider);
    return new Contract(CONTRACT_ADDRESS, ORIONA_FRAGMENTS_ABI, signer);
  } catch (e) {
    console.error("[BLOCKCHAIN] getContract error:", e.message);
    return null;
  }
}

/**
 * Get user's linked wallet address (if any).
 * @param {number} userId - Oriona user id
 * @returns {Promise<string|null>} - Ethereum address or null
 */
async function getUserWallet(userId) {
  return userModel.getWalletAddress(userId);
}

/**
 * Called after a successful buy. When blockchain is enabled and user has a wallet, mint on-chain.
 * @param {number} userId - Oriona user id
 * @param {number} assetId - Oriona asset id
 * @param {number} quantity - Fragments bought
 */
async function afterBuy(userId, assetId, quantity) {
  if (!BLOCKCHAIN_ENABLED || !CONTRACT_ADDRESS) return;
  const wallet = await getUserWallet(userId);
  if (!wallet) return;
  const contract = getContract();
  if (!contract) return;
  try {
    const tx = await contract.mint(wallet, BigInt(assetId), BigInt(quantity));
    await tx.wait();
  } catch (e) {
    console.error("[BLOCKCHAIN] afterBuy error:", e.message);
    throw e;
  }
}

/**
 * Called after a successful sell. When blockchain is enabled and user has a wallet, burn on-chain.
 * @param {number} userId - Oriona user id
 * @param {number} assetId - Oriona asset id
 * @param {number} quantity - Fragments sold
 */
async function afterSell(userId, assetId, quantity) {
  if (!BLOCKCHAIN_ENABLED || !CONTRACT_ADDRESS) return;
  const wallet = await getUserWallet(userId);
  if (!wallet) return;
  const contract = getContract();
  if (!contract) return;
  try {
    const tx = await contract.burn(wallet, BigInt(assetId), BigInt(quantity));
    await tx.wait();
  } catch (e) {
    console.error("[BLOCKCHAIN] afterSell error:", e.message);
    throw e;
  }
}

module.exports = {
  BLOCKCHAIN_ENABLED,
  afterBuy,
  afterSell,
  getUserWallet,
};
