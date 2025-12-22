import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomBase58(length: number): string {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[randomInt(0, alphabet.length - 1)];
  return out;
}

function randomCidV0(): string {
  // Typical CIDv0 length is 46 chars and usually starts with "Qm".
  return `Qm${randomBase58(44)}`;
}

function xorEncryptToBase64(plainText: string, key: number): string {
  const bytes = Buffer.from(plainText, "utf8");
  const out = Buffer.alloc(bytes.length);
  let x = key >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    x = (1103515245 * x + 12345) & 0x7fffffff;
    out[i] = bytes[i] ^ (x & 0xff);
  }
  return out.toString("base64");
}

function xorDecryptFromBase64(cipherTextBase64: string, key: number): string {
  const bytes = Buffer.from(cipherTextBase64, "base64");
  const out = Buffer.alloc(bytes.length);
  let x = key >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    x = (1103515245 * x + 12345) & 0x7fffffff;
    out[i] = bytes[i] ^ (x & 0xff);
  }
  return out.toString("utf8");
}

task("shadowdrive:address", "Prints the ShadowDrive contract address").setAction(
  async function (_taskArguments: TaskArguments, hre) {
    const { deployments } = hre;
    const deployment = await deployments.get("ShadowDrive");
    console.log(`ShadowDrive address is ${deployment.address}`);
  },
);

task("shadowdrive:store", "Stores a new file record in ShadowDrive")
  .addParam("fileName", "The file name to store")
  .addOptionalParam("cid", "Optional IPFS CID (a random CID is generated if omitted)")
  .addOptionalParam("key", "Optional 6-digit key (a random key is generated if omitted)")
  .addOptionalParam("address", "Optional ShadowDrive contract address override")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ShadowDrive");
    console.log(`ShadowDrive: ${deployment.address}`);

    const [signer] = await ethers.getSigners();

    const cid = (taskArguments.cid as string) || randomCidV0();
    const key = taskArguments.key ? parseInt(taskArguments.key as string, 10) : randomInt(100000, 999999);
    if (!Number.isInteger(key) || key < 0 || key > 999999) {
      throw new Error(`--key must be an integer between 0 and 999999`);
    }

    const encryptedCid = xorEncryptToBase64(cid, key);

    const encryptedInput = await fhevm
      .createEncryptedInput(deployment.address, signer.address)
      .add32(key)
      .encrypt();

    const contract = await ethers.getContractAt("ShadowDrive", deployment.address);
    const tx = await contract
      .connect(signer)
      .storeFile(taskArguments.fileName, encryptedCid, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx: ${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);

    console.log(`Stored fileName="${taskArguments.fileName}" cid="${cid}" key=${key}`);
  });

task("shadowdrive:list", "Lists stored file records for an owner address")
  .addOptionalParam("owner", "Owner address (defaults to first signer)")
  .addOptionalParam("address", "Optional ShadowDrive contract address override")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ShadowDrive");
    const contract = await ethers.getContractAt("ShadowDrive", deployment.address);

    const [signer] = await ethers.getSigners();
    const owner = (taskArguments.owner as string) || signer.address;

    const count = await contract.getFileCount(owner);
    console.log(`Owner ${owner} has ${count.toString()} files`);
    for (let i = 0; i < Number(count); i++) {
      const [fileName, encryptedIpfsHash, encryptedKey, createdAt] = await contract.getFile(owner, i);
      console.log(
        `[${i}] name="${fileName}" encryptedHash="${encryptedIpfsHash.slice(0, 12)}..." encryptedKey=${encryptedKey} createdAt=${createdAt}`,
      );
    }
  });

task("shadowdrive:decrypt", "Decrypts the stored key for a given owner/index (and derives the CID locally)")
  .addParam("index", "File index")
  .addOptionalParam("owner", "Owner address (defaults to first signer)")
  .addOptionalParam("address", "Optional ShadowDrive contract address override")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ShadowDrive");
    const contract = await ethers.getContractAt("ShadowDrive", deployment.address);

    const [signer] = await ethers.getSigners();
    const owner = (taskArguments.owner as string) || signer.address;
    const index = parseInt(taskArguments.index as string, 10);
    if (!Number.isInteger(index) || index < 0) throw new Error(`--index must be a non-negative integer`);

    const [fileName, encryptedIpfsHash, encryptedKey] = await contract.getFile(owner, index);
    const clearKey = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedKey, deployment.address, signer);
    const cid = xorDecryptFromBase64(encryptedIpfsHash, Number(clearKey));

    console.log(`fileName="${fileName}"`);
    console.log(`decryptedKey=${clearKey.toString()}`);
    console.log(`cid=${cid}`);
  });

