import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { expect } from "chai";
import { deployments, ethers, fhevm } from "hardhat";

type Signers = {
  alice: HardhatEthersSigner;
};

describe("ShadowDriveSepolia", function () {
  let signers: Signers;
  let contractAddress: string;
  let contract: any;
  let step = 0;
  let steps = 0;

  function progress(message: string) {
    console.log(`${++step}/${steps} ${message}`);
  }

  before(async function () {
    if (fhevm.isMock) {
      console.warn(`This hardhat test suite can only run on Sepolia Testnet`);
      this.skip();
    }

    try {
      const deployment = await deployments.get("ShadowDrive");
      contractAddress = deployment.address;
      contract = await ethers.getContractAt("ShadowDrive", deployment.address);
    } catch (e) {
      (e as Error).message += ". Call 'npx hardhat deploy --network sepolia'";
      throw e;
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { alice: ethSigners[0] };
  });

  beforeEach(async () => {
    step = 0;
    steps = 0;
  });

  it("stores a record and decrypts the key", async function () {
    steps = 12;
    this.timeout(4 * 40000);

    const fileName = "sepolia.txt";
    const encryptedIpfsHash = "c2Vwb2xpYV9lbmNyeXB0ZWRfaGFzaA==";
    const clearKey = 654321;

    progress("Encrypting key...");
    const encryptedInput = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .add32(clearKey)
      .encrypt();

    progress("Calling storeFile(...)...");
    const tx = await contract
      .connect(signers.alice)
      .storeFile(fileName, encryptedIpfsHash, encryptedInput.handles[0], encryptedInput.inputProof);
    await tx.wait();

    progress("Reading getFileCount(...)...");
    const count = await contract.getFileCount(signers.alice.address);
    expect(count).to.not.eq(0);

    progress("Reading getFile(...)...");
    const [storedName, storedEncryptedHash, storedEncryptedKey] = await contract.getFile(signers.alice.address, 0);
    expect(storedName).to.eq(fileName);
    expect(storedEncryptedHash).to.eq(encryptedIpfsHash);

    progress("User-decrypting key...");
    const decryptedKey = await fhevm.userDecryptEuint(FhevmType.euint32, storedEncryptedKey, contractAddress, signers.alice);
    expect(decryptedKey).to.eq(clearKey);
  });
});

