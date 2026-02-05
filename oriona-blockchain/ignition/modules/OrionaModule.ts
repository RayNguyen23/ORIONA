import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const OrionaModule = buildModule("OrionaModule", (m) => {
  // We use a default base URI for your metadata
  const baseUri = m.getParameter("baseUri", "https://api.oriona.com/metadata/");

  // This tells Hardhat to deploy the OrionaRWA contract
  const oriona = m.contract("OrionaRWA", [baseUri]);

  return { oriona };
});

export default OrionaModule;