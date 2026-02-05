import { defineConfig } from "hardhat/config";
import hardhatIgnition from "@nomicfoundation/hardhat-ignition";
import hardhatIgnitionEthers from "@nomicfoundation/hardhat-ignition-ethers";
import "dotenv/config";

export default defineConfig({
  plugins: [hardhatIgnition, hardhatIgnitionEthers],
  solidity: "0.8.20",
  networks: {
    polygon: {
      type: "http",
      chainType: "l1",
      url: process.env.ORIONA_CHAIN_RPC_URL || "",
      accounts: process.env.ORIONA_BLOCKCHAIN_PRIVATE_KEY
        ? [process.env.ORIONA_BLOCKCHAIN_PRIVATE_KEY]
        : [],
    },
  },
});