import { useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { Header } from './Header';
import { FileUpload } from './FileUpload';
import { MyFiles } from './MyFiles';
import { DEFAULT_SHADOWDRIVE_ADDRESS } from '../config/shadowDrive';
import '../styles/ShadowDriveApp.css';

type Tab = 'upload' | 'files';

export function ShadowDriveApp() {
  const { address } = useAccount();
  const [activeTab, setActiveTab] = useState<Tab>('upload');
  const [contractAddress, setContractAddress] = useState<string>(DEFAULT_SHADOWDRIVE_ADDRESS);

  const normalizedContractAddress = useMemo(() => {
    const trimmed = contractAddress.trim();
    if (!trimmed) return '';
    return trimmed;
  }, [contractAddress]);

  return (
    <div className="shadowdrive-app">
      <Header />
      <main className="shadowdrive-main">
        <div className="shadowdrive-shell">
          <section className="shadowdrive-card shadowdrive-card--tight">
            <div className="shadowdrive-row">
              <div>
                <h2 className="shadowdrive-title">Contract</h2>
                <p className="shadowdrive-subtitle">
                  Set the deployed ShadowDrive address on Sepolia. No local storage is used.
                </p>
              </div>
            </div>
            <div className="shadowdrive-row shadowdrive-row--stack">
              <label className="shadowdrive-label" htmlFor="contractAddress">
                ShadowDrive address
              </label>
              <input
                id="contractAddress"
                className="shadowdrive-input"
                value={contractAddress}
                onChange={(e) => setContractAddress(e.target.value)}
                placeholder={DEFAULT_SHADOWDRIVE_ADDRESS}
                spellCheck={false}
              />
              <p className="shadowdrive-hint">
                Default is a placeholder. Deploy on Sepolia and paste the address here.
              </p>
            </div>
          </section>

          <section className="shadowdrive-tabs">
            <nav className="shadowdrive-tabNav">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`shadowdrive-tab ${activeTab === 'upload' ? 'active' : 'inactive'}`}
              >
                Upload & Store
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('files')}
                className={`shadowdrive-tab ${activeTab === 'files' ? 'active' : 'inactive'}`}
                disabled={!address}
                title={!address ? 'Connect your wallet to view your files' : undefined}
              >
                My Files
              </button>
            </nav>
          </section>

          {activeTab === 'upload' && (
            <FileUpload contractAddress={normalizedContractAddress} onStored={() => setActiveTab('files')} />
          )}
          {activeTab === 'files' && <MyFiles contractAddress={normalizedContractAddress} />}
        </div>
      </main>
    </div>
  );
}

