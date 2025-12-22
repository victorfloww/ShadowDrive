import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount, usePublicClient } from 'wagmi';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { SHADOWDRIVE_ABI } from '../config/shadowDrive';
import { decryptFromBase64 } from '../utils/textCipher';
import '../styles/MyFiles.css';

type Props = {
  contractAddress: string;
};

type FileRecord = {
  index: number;
  fileName: string;
  encryptedIpfsHash: string;
  encryptedKey: `0x${string}`;
  createdAt: bigint;
  decryptedCid?: string;
};

type DecryptState = {
  [index: number]: { status: 'idle' | 'decrypting' | 'done' | 'error'; error?: string };
};

function formatTimestamp(seconds: bigint): string {
  const ms = Number(seconds) * 1000;
  if (!Number.isFinite(ms) || ms <= 0) return '-';
  return new Date(ms).toLocaleString();
}

export function MyFiles({ contractAddress }: Props) {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [records, setRecords] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>('');
  const [decryptState, setDecryptState] = useState<DecryptState>({});

  const canLoad = useMemo(() => !!address && !!publicClient && !!contractAddress, [address, publicClient, contractAddress]);

  const loadFiles = useCallback(async () => {
    if (!address || !publicClient) return;
    if (!contractAddress) {
      setLoadError('Please set a contract address first.');
      return;
    }

    setLoading(true);
    setLoadError('');

    try {
      const count = (await publicClient.readContract({
        address: contractAddress as `0x${string}`,
        abi: SHADOWDRIVE_ABI,
        functionName: 'getFileCount',
        args: [address],
      })) as bigint;

      const indices = Array.from({ length: Number(count) }, (_, i) => i);
      const rows = await Promise.all(
        indices.map(async (index) => {
          const result = (await publicClient.readContract({
            address: contractAddress as `0x${string}`,
            abi: SHADOWDRIVE_ABI,
            functionName: 'getFile',
            args: [address, BigInt(index)],
          })) as readonly [string, string, `0x${string}`, bigint];

          const [fileName, encryptedIpfsHash, encryptedKey, createdAt] = result;
          return {
            index,
            fileName,
            encryptedIpfsHash,
            encryptedKey,
            createdAt,
          } satisfies FileRecord;
        }),
      );

      setRecords(rows);
    } catch (e) {
      console.error(e);
      setLoadError(e instanceof Error ? e.message : 'Failed to load files.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [address, contractAddress, publicClient]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  async function decryptRecord(record: FileRecord) {
    if (!address || !instance || !signerPromise) return;
    if (!contractAddress) {
      setDecryptState((s) => ({ ...s, [record.index]: { status: 'error', error: 'Missing contract address' } }));
      return;
    }

    setDecryptState((s) => ({ ...s, [record.index]: { status: 'decrypting' } }));

    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [{ handle: record.encryptedKey, contractAddress }];

      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [contractAddress];

      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);

      const signer = await signerPromise;
      if (!signer) throw new Error('Wallet signer not available');

      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const decryptedKey = result[record.encryptedKey] as bigint | number | string | undefined;
      if (decryptedKey === undefined || decryptedKey === null) throw new Error('Missing decrypted key in response');
      const keyNumber = typeof decryptedKey === 'bigint' ? Number(decryptedKey) : Number(decryptedKey);
      if (!Number.isFinite(keyNumber)) throw new Error('Invalid decrypted key');

      const decryptedCid = decryptFromBase64(record.encryptedIpfsHash, keyNumber);

      setRecords((prev) =>
        prev.map((r) => (r.index === record.index ? { ...r, decryptedCid } : r)),
      );
      setDecryptState((s) => ({ ...s, [record.index]: { status: 'done' } }));
    } catch (e) {
      console.error(e);
      setDecryptState((s) => ({
        ...s,
        [record.index]: { status: 'error', error: e instanceof Error ? e.message : 'Failed to decrypt' },
      }));
    }
  }

  return (
    <section className="files-card">
      <div className="files-header">
        <div>
          <h2 className="files-title">My files</h2>
          <p className="files-subtitle">Reads are done with viem. Decryption uses Zama’s relayer user-decrypt flow.</p>
        </div>
        <button type="button" className="files-refresh" onClick={loadFiles} disabled={!canLoad || loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {!address && (
        <div className="files-empty">
          <p className="files-emptyTitle">Connect your wallet</p>
          <p className="files-emptyText">Your saved file records are tied to your address.</p>
        </div>
      )}

      {zamaError && (
        <div className="files-warning">
          <p className="files-warningTitle">Encryption service error</p>
          <p className="files-warningText">{zamaError}</p>
        </div>
      )}

      {loadError && (
        <div className="files-warning">
          <p className="files-warningTitle">Load failed</p>
          <p className="files-warningText">{loadError}</p>
        </div>
      )}

      {address && !loading && records.length === 0 && !loadError && (
        <div className="files-empty">
          <p className="files-emptyTitle">No records yet</p>
          <p className="files-emptyText">Upload a file and store it on-chain to see it here.</p>
        </div>
      )}

      {records.length > 0 && (
        <div className="files-tableWrap">
          <table className="files-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Stored</th>
                <th>Encrypted CID</th>
                <th>Decrypted CID</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {records.map((record) => {
                const state = decryptState[record.index]?.status ?? 'idle';
                const error = decryptState[record.index]?.error;
                const isDecrypting = state === 'decrypting' || zamaLoading;
                const canDecrypt = !!instance && !!signerPromise && !!address && !!contractAddress && !isDecrypting;

                return (
                  <tr key={record.index}>
                    <td className="files-mono">{record.index}</td>
                    <td>{record.fileName}</td>
                    <td className="files-mono">{formatTimestamp(record.createdAt)}</td>
                    <td className="files-mono files-clip" title={record.encryptedIpfsHash}>
                      {record.encryptedIpfsHash}
                    </td>
                    <td className="files-mono files-clip" title={record.decryptedCid ?? ''}>
                      {record.decryptedCid ?? '—'}
                    </td>
                    <td className="files-actionsCell">
                      <button
                        type="button"
                        className="files-action"
                        onClick={() => decryptRecord(record)}
                        disabled={!canDecrypt}
                        title={!contractAddress ? 'Set a contract address first' : undefined}
                      >
                        {isDecrypting ? 'Decrypting…' : 'Decrypt'}
                      </button>
                      {state === 'error' && error && <div className="files-error">{error}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

