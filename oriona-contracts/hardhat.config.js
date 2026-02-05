require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// Same env vars as server: ORIONA_CHAIN_RPC_URL, ORIONA_BLOCKCHAIN_PRIVATE_KEY
const RPC_URL = process.env.ORIONA_CHAIN_RPC_URL || process.env.RPC_URL || "";
const PRIVATE_KEY = process.env.ORIONA_BLOCKCHAIN_PRIVATE_KEY
  ? [process.env.ORIONA_BLOCKCHAIN_PRIVATE_KEY]
  : process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [];

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.20",
  networks: {
    hardhat: {},
    polygon: {
      url: RPC_URL,
      accounts: PRIVATE_KEY,
    },
    sepolia: {
      url: RPC_URL || process.env.SEPOLIA_RPC_URL || "",
      accounts: PRIVATE_KEY,
    },
    polygonAmoy: {
      url: process.env.RPC_URL || "https://rpc-amoy.polygon.technology",
      accounts: PRIVATE_KEY,
    },
  },
};
