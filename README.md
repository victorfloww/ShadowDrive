# ShadowDrive

ShadowDrive is a privacy-forward file registry that stores encrypted file references on-chain using Zama FHEVM. Users
upload a file locally, receive a pseudo IPFS hash, encrypt that hash with a random 6-digit key, and store the encrypted
data plus a fully homomorphic encrypted key on-chain for later retrieval and decryption.

## Why ShadowDrive

Centralized file registries expose sensitive metadata and are hard to audit. ShadowDrive solves this by:
- Keeping decryption keys encrypted on-chain with FHE.
- Storing only encrypted IPFS references instead of plaintext locations.
- Providing an auditable, user-controlled record of file metadata.

## Problems Solved

- Privacy leakage from plaintext file references.
- Unverifiable, off-chain file lists that can be altered or deleted.
- Key management complexity for end users; a simple 6-digit key is generated and protected with FHE.
- Lack of a clear audit trail for file ownership and access history.

## Key Advantages

- On-chain confidentiality for the decryption key using Zama FHEVM.
- Simple user flow: select file, upload (pseudo), store, and decrypt on demand.
- Deterministic, verifiable file registry with clear ownership.
- Clean separation of concerns: UI, crypto, and chain storage.
- No reliance on localstorage or frontend environment variables.

## End-to-End Workflow

1. User selects a local file in the UI.
2. The app performs a pseudo upload and generates a random IPFS-like hash.
3. A random 6-digit number A is created locally.
4. The IPFS hash is encrypted with A to produce an encrypted hash.
5. A is encrypted using Zama FHE and submitted on-chain.
6. The contract stores: filename, encrypted hash, encrypted A.
7. The UI lists all files for a user. On decrypt:
   - A is homomorphically decrypted.
   - The IPFS hash is decrypted using A.

## Architecture Overview

- Frontend: React + Vite UI for file selection, upload, list, and decrypt.
- Chain storage: Solidity contracts on FHEVM-compatible networks.
- Crypto flow: Local symmetric encryption for the hash; FHE encryption for the key.

## Smart Contract Design Notes

- View methods accept explicit addresses and do not depend on `msg.sender`.
- Only encrypted keys are stored on-chain; plaintext keys never leave the client.
- Contract state contains filename, encrypted hash, and encrypted A.

## Frontend Implementation Notes

- Contract reads use `viem`; writes use `ethers`.
- No localhost network is used in the frontend.
- No localstorage usage.
- No frontend environment variables.
- No `.json` files are imported or created in the frontend.

## Technology Stack

- Smart contracts: Solidity + Hardhat
- FHEVM: Zama FHEVM contracts and relayer flow
- Frontend: React + Vite
- Wallet connection: Rainbow
- Reads: viem
- Writes: ethers
- Package management: npm

## Project Structure

```
contracts/    Smart contract source files
deploy/       Deployment scripts
tasks/        Hardhat tasks
test/         Contract tests
src/          Frontend application
```

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Install Dependencies

```bash
npm install
```

### Build and Test

```bash
npm run compile
npm run test
```

### Local Development Deployment

```bash
npx hardhat node
npx hardhat deploy --network localhost
```

### Sepolia Deployment

Deployment uses a private key and an Infura API key set in `.env`:

```
PRIVATE_KEY=...
INFURA_API_KEY=...
```

Then deploy:

```bash
npx hardhat deploy --network sepolia
```

## Security and Privacy Considerations

- The IPFS hash is not stored in plaintext; it is encrypted with A.
- A is only stored on-chain in encrypted form using FHE.
- Filenames are stored in plaintext and may reveal metadata.
- The 6-digit key is intentionally simple; it is protected by FHE but could be strengthened in future versions.
- Pseudo IPFS upload is not a real file storage layer; it is a deterministic placeholder for now.

## Future Roadmap

- Replace pseudo IPFS upload with real IPFS pinning.
- Strengthen key derivation (e.g., larger entropy and KDF).
- Add optional metadata encryption and filename obfuscation.
- Implement access control for shared file records.
- Add file indexing and search with privacy-preserving filters.
- Improve gas efficiency and add contract-level events for analytics.
- UX improvements for bulk uploads and file history auditing.
- Security audit and formal verification for contract logic.

## License

BSD-3-Clause-Clear. See `LICENSE`.
