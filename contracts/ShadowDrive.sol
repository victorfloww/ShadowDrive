// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ShadowDrive
/// @notice Stores file metadata where the IPFS CID is encrypted client-side and the encryption key is stored on-chain as an FHE ciphertext.
/// @dev The contract never decrypts the key on-chain. Users can user-decrypt it through Zama's relayer once permissions are granted.
contract ShadowDrive is ZamaEthereumConfig {
    struct FileRecord {
        string fileName;
        string encryptedIpfsHash;
        euint32 encryptedKey;
        uint256 createdAt;
    }

    error EmptyFileName();
    error EmptyEncryptedHash();
    error FileIndexOutOfBounds(address owner, uint256 index);

    event FileStored(
        address indexed owner,
        uint256 indexed index,
        string fileName,
        string encryptedIpfsHash,
        euint32 encryptedKey,
        uint256 createdAt
    );

    mapping(address owner => FileRecord[] files) private _filesByOwner;

    /// @notice Stores a new file record for the caller.
    /// @param fileName The original file name.
    /// @param encryptedIpfsHash The IPFS CID encrypted client-side with a 6-digit key.
    /// @param encryptedKey The FHE-encrypted 6-digit key.
    /// @param inputProof Zama input proof for the encrypted key.
    /// @return index The index of the stored record for the caller.
    function storeFile(
        string calldata fileName,
        string calldata encryptedIpfsHash,
        externalEuint32 encryptedKey,
        bytes calldata inputProof
    ) external returns (uint256 index) {
        if (bytes(fileName).length == 0) revert EmptyFileName();
        if (bytes(encryptedIpfsHash).length == 0) revert EmptyEncryptedHash();

        euint32 validatedKey = FHE.fromExternal(encryptedKey, inputProof);

        index = _filesByOwner[msg.sender].length;
        _filesByOwner[msg.sender].push(
            FileRecord({
                fileName: fileName,
                encryptedIpfsHash: encryptedIpfsHash,
                encryptedKey: validatedKey,
                createdAt: block.timestamp
            })
        );

        FHE.allowThis(validatedKey);
        FHE.allow(validatedKey, msg.sender);

        emit FileStored(msg.sender, index, fileName, encryptedIpfsHash, validatedKey, block.timestamp);
    }

    /// @notice Returns the number of files stored for `owner`.
    /// @dev View methods must not rely on msg.sender; the caller provides the owner address.
    function getFileCount(address owner) external view returns (uint256) {
        return _filesByOwner[owner].length;
    }

    /// @notice Returns the stored record for `owner` at `index`.
    /// @dev View methods must not rely on msg.sender; the caller provides the owner address.
    function getFile(
        address owner,
        uint256 index
    )
        external
        view
        returns (string memory fileName, string memory encryptedIpfsHash, euint32 encryptedKey, uint256 createdAt)
    {
        if (index >= _filesByOwner[owner].length) revert FileIndexOutOfBounds(owner, index);
        FileRecord storage record = _filesByOwner[owner][index];
        return (record.fileName, record.encryptedIpfsHash, record.encryptedKey, record.createdAt);
    }
}

