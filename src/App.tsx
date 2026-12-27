import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureSeedData, getSetting } from './db/database';
import type { PageId } from './types';
import { daysSince } from './utils/format';
import { LAST_BACKUP_KEY } from './utils/backup';
import { Layout } from './components/Layout';
import { PinLock } from './components/PinLock';
import { RecordEntryModal } from './components/RecordEntryModal';
import { CommandPalette } from './components/CommandPalette';
import { ToastProvider } from './components/Toast';
import { Dashboard } from './pages/Dashboard';
import { Vault } from './pages/Vault';
import { PhotoStudio } from './pages/PhotoStudio';
import { IdCopy } from './pages/IdCopy';
import { PdfTools } from './pages/PdfTools';
import { PrintQueue } from './pages/PrintQueue';
import { FormTools } from './pages/FormTools';
import { Letters } from './pages/Letters';
import { ResumeBuilder } from './pages/ResumeBuilder';
import { Business } from './pages/Business';
import { DesignStudio } from './pages/DesignStudio';
import { Records } from './pages/Records';
import { HistoryPage } from './pages/History';
import { CloudSyncPage } from './pages/CloudSync';
import { Backup, PIN_HASH_KEY } from './pages/Backup';
import { Guide } from './pages/Guide';

function AppInner() {
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState<PageId>('dashboard');
  const [addEntryOpen, setAddEntryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pinHash, setPinHash] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  const pendingPrintCount =
    useLiveQuery(() => db.printQueue.where('status').equals('Queued').count(), []) ?? 0;
  const lastBackup = useLiveQuery(() => getSetting(LAST_BACKUP_KEY), []);
  const recordsCount = useLiveQuery(() => db.records.count(), []) ?? 0;
  const docsCount = useLiveQuery(() => db.documents.count(), []) ?? 0;

  const refreshPin = useCallback(async () => {
    const h = await getSetting(PIN_HASH_KEY);
    setPinHash(h);
    if (!h) setUnlocked(true);
  }, []);

  useEffect(() => {
    (async () => {
      await ensureSeedData();
      const h = await getSetting(PIN_HASH_KEY);
      setPinHash(h);
      setUnlocked(!h);
      setReady(true);
    })();
  }, []);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const hasData = recordsCount > 0 || docsCount > 0;
  const backupDueDays = hasData
    ? lastBackup
      ? daysSince(lastBackup)
      : 999
    : null;

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050912] text-cyan-300">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium">Lakshya Print Hub load ho raha hai...</p>
        </div>
      </div>
    );
  }

  if (pinHash && !unlocked) {
    return <PinLock expectedHash={pinHash} onUnlock={() => setUnlocked(true)} />;
  }

  const renderPage = () => {
    switch (page) {
      case 'dashboard':
        return <Dashboard onNavigate={setPage} onAddEntry={() => setAddEntryOpen(true)} />;
      case 'vault':
        return <Vault />;
      case 'photo-studio':
        return <PhotoStudio />;
      case 'id-copy':
        return <IdCopy />;
      case 'pdf-tools':
        return <PdfTools />;
      case 'print-queue':
        return <PrintQueue />;
      case 'form-tools':
        return <FormTools />;
      case 'letters':
        return <Letters />;
      case 'resume':
        return <ResumeBuilder />;
      case 'business':
        return <Business />;
      case 'design':
        return <DesignStudio />;
      case 'records':
        return <Records />;
      case 'history':
        return <HistoryPage onNavigate={setPage} />;
      case 'cloud-sync':
        return <CloudSyncPage />;
      case 'backup':
        return <Backup onPinChanged={refreshPin} />;
      case 'guide':
        return <Guide />;
      default:
        return <Dashboard onNavigate={setPage} onAddEntry={() => setAddEntryOpen(true)} />;
    }
  };

  return (
    <Layout
      page={page}
      onNavigate={setPage}
      onAddEntry={() => setAddEntryOpen(true)}
      onOpenSearch={() => setSearchOpen(true)}
      pendingPrintCount={pendingPrintCount}
      backupDueDays={backupDueDays}
      hasPin={Boolean(pinHash)}
      onLock={() => setUnlocked(false)}
    >
      {renderPage()}
      <RecordEntryModal
        open={addEntryOpen}
        onClose={() => setAddEntryOpen(false)}
        defaultSource="Claude"
      />
      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={setPage}
        onAddEntry={() => setAddEntryOpen(true)}
      />
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  );
}
