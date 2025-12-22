import { useMemo, useRef, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount } from 'wagmi';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { SHADOWDRIVE_ABI } from '../config/shadowDrive';
import { encryptToBase64, generateSixDigitKey } from '../utils/textCipher';
import { pseudoUploadToIpfs } from '../utils/ipfs';
import '../styles/FileUpload.css';

type Props = {
  contractAddress: string;
  onStored?: () => void;
};

type UploadPhase = 'idle' | 'uploading' | 'ready' | 'signing' | 'confirming' | 'done' | 'error';

export function FileUpload({ contractAddress, onStored }: Props) {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [customName, setCustomName] = useState<string>('');
  const [cid, setCid] = useState<string>('');
  const [encryptedCid, setEncryptedCid] = useState<string>('');
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [txHash, setTxHash] = useState<string>('');

  const displayName = useMemo(() => {
    if (customName.trim()) return customName.trim();
    return file?.name ?? '';
  }, [customName, file?.name]);

  const canUpload = !!file && phase !== 'uploading';
  const canStore =
    !!file &&
    !!cid &&
    !!contractAddress &&
    !!address &&
    !!instance &&
    !!signerPromise &&
    !zamaLoading &&
    phase !== 'signing' &&
    phase !== 'confirming';

  function reset() {
    setFile(null);
    setCustomName('');
    setCid('');
    setEncryptedCid('');
    setPhase('idle');
    setStatusMessage('');
    setTxHash('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSelectFile(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    setCid('');
    setEncryptedCid('');
    setTxHash('');
    setPhase('idle');
    setStatusMessage('');
  }

  async function handleUpload() {
    if (!file) return;
    setPhase('uploading');
    setStatusMessage('Uploading to IPFS (pseudo)…');

    try {
      const generatedCid = await pseudoUploadToIpfs(file);
      setCid(generatedCid);
      setPhase('ready');
      setStatusMessage('IPFS CID generated.');
    } catch (e) {
      console.error(e);
      setPhase('error');
      setStatusMessage(e instanceof Error ? e.message : 'Failed to upload to IPFS.');
    }
  }

  async function handleStore() {
    if (!instance || !address || !file || !cid || !signerPromise) return;
    if (!contractAddress) {
      setPhase('error');
      setStatusMessage('Please set a contract address first.');
      return;
    }

    setPhase('signing');
    setStatusMessage('Encrypting key with Zama and sending transaction…');
    setTxHash('');

    try {
      const key = generateSixDigitKey();
      const encryptedIpfsHash = encryptToBase64(cid, key);
      setEncryptedCid(encryptedIpfsHash);

      const input = instance.createEncryptedInput(contractAddress, address);
      input.add32(key);
      const encryptedInput = await input.encrypt();

      const signer = await signerPromise;
      if (!signer) throw new Error('Wallet signer not available');

      const contract = new Contract(contractAddress, SHADOWDRIVE_ABI, signer);

      setPhase('confirming');
      const tx = await contract.storeFile(displayName || file.name, encryptedIpfsHash, encryptedInput.handles[0], encryptedInput.inputProof);
      setTxHash(tx.hash as string);
      setStatusMessage('Waiting for confirmation…');
      await tx.wait();

      setPhase('done');
      setStatusMessage('Stored on-chain. You can decrypt it in “My Files”.');
      onStored?.();
    } catch (e) {
      console.error(e);
      setPhase('error');
      setStatusMessage(e instanceof Error ? e.message : 'Failed to store file on-chain.');
    }
  }

  return (
    <section className="upload-card">
      <div className="upload-header">
        <div>
          <h2 className="upload-title">Upload a file</h2>
          <p className="upload-subtitle">
            The file stays local. A pseudo IPFS CID is generated, encrypted locally with a random 6-digit key, and the key is stored on-chain as FHE ciphertext.
          </p>
        </div>
        <button type="button" className="upload-secondary" onClick={reset} disabled={phase === 'uploading' || phase === 'signing' || phase === 'confirming'}>
          Reset
        </button>
      </div>

      {!address && (
        <div className="upload-warning">
          <p className="upload-warningTitle">Connect your wallet</p>
          <p className="upload-warningText">You need a wallet connection to encrypt and store the key on-chain.</p>
        </div>
      )}

      {zamaError && (
        <div className="upload-warning">
          <p className="upload-warningTitle">Encryption service error</p>
          <p className="upload-warningText">{zamaError}</p>
        </div>
      )}

      <div className="upload-form">
        <div className="upload-field">
          <label className="upload-label" htmlFor="fileInput">
            Local file
          </label>
          <input ref={fileInputRef} id="fileInput" type="file" className="upload-inputFile" onChange={handleSelectFile} />
          {file && (
            <p className="upload-hint">
              Selected: <span className="upload-mono">{file.name}</span> ({Math.ceil(file.size / 1024)} KB)
            </p>
          )}
        </div>

        <div className="upload-field">
          <label className="upload-label" htmlFor="customName">
            File name on-chain (optional)
          </label>
          <input
            id="customName"
            className="upload-input"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={file?.name ?? 'example.pdf'}
          />
        </div>

        <div className="upload-actions">
          <button type="button" className="upload-primary" onClick={handleUpload} disabled={!canUpload}>
            {phase === 'uploading' ? 'Uploading…' : cid ? 'Re-upload CID' : 'Upload to IPFS (pseudo)'}
          </button>

          <button type="button" className="upload-primary" onClick={handleStore} disabled={!canStore}>
            {phase === 'signing' || phase === 'confirming' ? 'Storing…' : 'Encrypt & Store on-chain'}
          </button>
        </div>

        {(cid || encryptedCid) && (
          <div className="upload-results">
            {cid && (
              <div className="upload-resultRow">
                <span className="upload-resultLabel">IPFS CID</span>
                <span className="upload-mono">{cid}</span>
              </div>
            )}
            {encryptedCid && (
              <div className="upload-resultRow">
                <span className="upload-resultLabel">Encrypted CID</span>
                <span className="upload-mono">{encryptedCid}</span>
              </div>
            )}
          </div>
        )}

        {(statusMessage || txHash) && (
          <div className={`upload-status ${phase === 'error' ? 'upload-status--error' : 'upload-status--ok'}`}>
            {statusMessage && <p className="upload-statusText">{statusMessage}</p>}
            {txHash && (
              <p className="upload-statusText">
                Tx: <span className="upload-mono">{txHash}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

