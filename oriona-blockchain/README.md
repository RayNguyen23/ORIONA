# Oriona Blockchain (OrionaRWA)

ERC1155 contract **OrionaRWA** for RWA (real-world asset) fragment metadata and ownership. Optional; the ORIONA server’s buy/sell sync uses **OrionaFragments** from **oriona-contracts/** only.

**Part of ORIONA (one repo).** For the full stack and how to run everything together, see the repo root [README](../README.md) and [INTEGRATION.md](../INTEGRATION.md).

---

## Contract: OrionaRWA

- **ERC1155** with name "Oriona RWA Fragments", symbol ORWA.
- **Owner** can mint, mintBatch, setURI per token ID.
- Deploy when you need RWA metadata/ownership on-chain; server does not use this contract for buy/sell.

---

## Setup & run

- **Env:** Copy `.env.example` to `.env`. Set `ORIONA_CHAIN_RPC_URL` and `ORIONA_BLOCKCHAIN_PRIVATE_KEY` (same as **server/** and **oriona-contracts/** so one wallet works).
- **Compile:** `npm run compile` (or `npx hardhat build`).
- **Deploy:** `npm run deploy` (or `npx hardhat ignition deploy ignition/modules/OrionaModule.ts --network polygon`).

---

## Tech

- Hardhat 3, TypeScript, Ignition, OpenZeppelin Contracts v5.
- Solidity 0.8.20.
