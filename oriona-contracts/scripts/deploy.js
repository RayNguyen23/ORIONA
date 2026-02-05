const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying OrionaFragments with account:", deployer.address);

  const OrionaFragments = await hre.ethers.getContractFactory("OrionaFragments");
  const contract = await OrionaFragments.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log("OrionaFragments deployed to:", address);
  console.log("Minter (backend):", deployer.address);
  console.log("\nAdd to oriona-server .env:");
  console.log("BLOCKCHAIN_ENABLED=1");
  console.log("ORIONA_CONTRACT_ADDRESS=" + address);
  console.log("ORIONA_CHAIN_RPC_URL=<your RPC URL>");
  console.log("ORIONA_BLOCKCHAIN_PRIVATE_KEY=<deployer private key for mint/burn>");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
