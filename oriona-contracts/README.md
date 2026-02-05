# Oriona Smart Contracts

On-chain fragment ownership for Oriona. **Prices and market logic are off-chain** (ORIONA server in **server/**); this contract only stores ownership.

**Part of ORIONA (one repo).** For the full stack and how to run everything together, see the repo root [README](../README.md) and [INTEGRATION.md](../INTEGRATION.md).

## Contract: `OrionaFragments`

- **assetId** (uint256): Oriona asset id.
- **balance**: Fragments owned by an address for that asset.
- **minter**: Only this address can `mint` and `burn` (Oriona backend).

### Functions

| Function | Who | Description |
|----------|-----|-------------|
| `mint(to, assetId, amount)` | minter | Mint fragments (e.g. after buy). |
| `burn(from, assetId, amount)` | minter | Burn fragments (e.g. after sell). |
| `balanceOf(owner, assetId)` | anyone | View balance. |
| `setMinter(newMinter)` | minter | Change minter (e.g. multisig). |

### Events

- `Mint(to, assetId, amount)`
- `Burn(from, assetId, amount)`
- `TransferSingle(operator, from, to, assetId, amount)`

## Setup

- **Solidity:** 0.8.20+
- **Tooling:** Hardhat or Foundry (see below).

### Hardhat (example)

```bash
npm init -y
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox
npx hardhat init
```

Put `OrionaFragments.sol` in `contracts/`, then:

```bash
npx hardhat compile
npx hardhat test   # add tests in test/
```

### Deploy (testnet / mainnet)

1. Copy `.env.example` to `.env`. Set `ORIONA_CHAIN_RPC_URL` and `ORIONA_BLOCKCHAIN_PRIVATE_KEY` (same keys as server so one wallet works for deploy and mint/burn).
2. Deploy: `npx hardhat run scripts/deploy.js --network polygon` (or `sepolia`, `polygonAmoy`).
3. Add the printed `ORIONA_CONTRACT_ADDRESS` to **server/.env** in this repo with `BLOCKCHAIN_ENABLED=1`, then restart the server.
4. Verify on block explorer (Etherscan / Polygonscan).

### Production

- Use an L2 (e.g. Polygon, Base) for lower gas.
- Keep the minter key only in **server/** `.env` (or KMS); never commit `.env`.

## Server integration

When `BLOCKCHAIN_ENABLED` is true:

- **After buy:** Call `contract.mint(userWallet, assetId, quantity)`.
- **After sell:** Call `contract.burn(userWallet, assetId, quantity)`.

User must have a linked wallet address (DB or auth). If wallet is not set, skip on-chain sync or use custodial flow.

## License

MIT
