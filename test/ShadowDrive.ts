import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = await ethers.getContractFactory("ShadowDrive");
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();
  return { contract, contractAddress };
}

describe("ShadowDrive", function () {
  let signers: Signers;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    // This suite relies on the FHEVM mock environment and cannot run on Sepolia.
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }
  });

  it("stores a file record and lets the owner decrypt the key", async function () {
    const { contract, contractAddress } = await deployFixture();

    const fileName = "hello.txt";
    const encryptedIpfsHash = "bW9ja19lbmNyeXB0ZWRfaGFzaA==";
    const clearKey = 123456;

    const encryptedInput = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .add32(clearKey)
      .encrypt();

    const tx = await contract
      .connect(signers.alice)
      .storeFile(fileName, encryptedIpfsHash, encryptedInput.handles[0], encryptedInput.inputProof);
    await tx.wait();

    expect(await contract.getFileCount(signers.alice.address)).to.eq(1);

    const [storedName, storedEncryptedHash, storedEncryptedKey, createdAt] = await contract.getFile(
      signers.alice.address,
      0,
    );

    expect(storedName).to.eq(fileName);
    expect(storedEncryptedHash).to.eq(encryptedIpfsHash);
    expect(storedEncryptedKey).to.not.eq(ethers.ZeroHash);
    expect(createdAt).to.be.greaterThan(0);

    const decryptedKey = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      storedEncryptedKey,
      contractAddress,
      signers.alice,
    );
    expect(decryptedKey).to.eq(clearKey);
  });

  it("reverts when reading an out-of-bounds record", async function () {
    const { contract } = await deployFixture();
    await expect(contract.getFile(signers.alice.address, 0))
      .to.be.revertedWithCustomError(contract, "FileIndexOutOfBounds")
      .withArgs(signers.alice.address, 0);
  });
});

