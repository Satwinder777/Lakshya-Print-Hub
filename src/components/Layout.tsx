import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  FolderLock,
  Camera,
  CreditCard,
  FileText,
  Printer,
  Maximize2,
  Mail,
  Briefcase,
  ReceiptIndianRupee,
  Palette,
  ClipboardList,
  ShieldCheck,
  BookOpen,
  History,
  Cloud,
  Menu,
  X,
  Plus,
  Lock,
  AlertTriangle,
  Search,
  RefreshCw,
} from 'lucide-react';
import type { PageId } from '../types';
import type { AutoSyncSnapshot } from '../utils/autoSync';

export interface NavItem {
  id: PageId;
  label: string;
  sub: string;
  icon: ReactNode;
  group: 'main' | 'studio' | 'office' | 'system';
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', sub: 'Aaj ka panel', icon: <LayoutDashboard className="w-5 h-5" />, group: 'main' },
  { id: 'vault', label: 'Doc Vault', sub: 'Dastavez save', icon: <FolderLock className="w-5 h-5" />, group: 'main' },
  { id: 'records', label: 'Record Register', sub: 'Job & CSV', icon: <ClipboardList className="w-5 h-5" />, group: 'main' },
  { id: 'print-queue', label: 'Print Queue', sub: 'Pending print', icon: <Printer className="w-5 h-5" />, group: 'main' },
  { id: 'history', label: 'Recent History', sub: 'Har kaam ka log', icon: <History className="w-5 h-5" />, group: 'main' },

  { id: 'photo-studio', label: 'Photo Studio', sub: 'Passport & 4×6', icon: <Camera className="w-5 h-5" />, group: 'studio' },
  { id: 'id-copy', label: 'ID Copy', sub: 'Aage-peeche A4', icon: <CreditCard className="w-5 h-5" />, group: 'studio' },
  { id: 'pdf-tools', label: 'PDF Tools', sub: 'Jodein/Chhota', icon: <FileText className="w-5 h-5" />, group: 'studio' },
  { id: 'form-tools', label: 'Image / Sign Tool', sub: 'KB, JPG & Sign', icon: <Maximize2 className="w-5 h-5" />, group: 'studio' },

  { id: 'letters', label: 'Letters', sub: 'Hindi/English', icon: <Mail className="w-5 h-5" />, group: 'office' },
  { id: 'resume', label: 'Resume & Cover', sub: 'Job aur padhai', icon: <Briefcase className="w-5 h-5" />, group: 'office' },
  { id: 'business', label: 'Business & Bill', sub: 'Rate & kamai', icon: <ReceiptIndianRupee className="w-5 h-5" />, group: 'office' },
  { id: 'design', label: 'Design Studio', sub: 'Poster & Card', icon: <Palette className="w-5 h-5" />, group: 'office' },

  { id: 'backup', label: 'Backup & Lock', sub: 'Suraksha', icon: <ShieldCheck className="w-5 h-5" />, group: 'system' },
  { id: 'cloud-sync', label: 'Cloud Sync', sub: 'CF D1 / Firebase', icon: <Cloud className="w-5 h-5" />, group: 'system' },
  { id: 'guide', label: 'Guide (Hinglish)', sub: 'HP 670 setup', icon: <BookOpen className="w-5 h-5" />, group: 'system' },
];

const GROUP_LABELS: Record<NavItem['group'], string> = {
  main: 'Mukhya (Core)',
  studio: 'Photo & PDF Studio',
  office: 'Letters & Business',
  system: 'Suraksha & Madad',
};

const MOBILE_TABS: Array<{ id: PageId; label: string; icon: ReactNode }> = [
  { id: 'dashboard', label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
  { id: 'vault', label: 'Vault', icon: <FolderLock className="w-5 h-5" /> },
  { id: 'photo-studio', label: 'Photo', icon: <Camera className="w-5 h-5" /> },
  { id: 'records', label: 'Records', icon: <ClipboardList className="w-5 h-5" /> },
  { id: 'history', label: 'History', icon: <History className="w-5 h-5" /> },
];

interface LayoutProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
  onAddEntry: () => void;
  onOpenSearch: () => void;
  pendingPrintCount: number;
  backupDueDays: number | null;
  hasPin: boolean;
  onLock: () => void;
  syncStatus: AutoSyncSnapshot;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  children: ReactNode;
}

export function Layout({
  page,
  onNavigate,
  onAddEntry,
  onOpenSearch,
  pendingPrintCount,
  backupDueDays,
  hasPin,
  onLock,
  syncStatus,
  isSignedIn,
  onOpenAuth,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === page) ?? NAV_ITEMS[0];

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const renderNavGroups = () => (
    <nav className="space-y-2.5 px-2.5 py-2 overflow-y-auto flex-1">
      {(['main', 'studio', 'office', 'system'] as const).map((group) => (
        <div key={group}>
          <p className="px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            {GROUP_LABELS[group]}
          </p>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
              const active = item.id === page;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left transition cursor-pointer relative ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/22 via-blue-500/12 to-transparent border border-cyan-400/40 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.14)]'
                      : 'text-slate-300 hover:bg-slate-800/60 border border-transparent hover:text-white'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
                  )}
                  <span className={`shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`}>{item.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium leading-tight truncate">{item.label}</div>
                    <div className="text-[10px] text-slate-500 leading-tight truncate">{item.sub}</div>
                  </div>
                  {item.id === 'print-queue' && pendingPrintCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/35">
                      {pendingPrintCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-slate-800/80 bg-[#060b16]/95 backdrop-blur-xl no-print">
        <button
          onClick={() => handleNav('dashboard')}
          className="px-4 py-4 border-b border-slate-800/80 flex items-center gap-3 text-left hover:bg-slate-900/50 transition cursor-pointer"
        >
          <img src="/icons/icon.svg" alt="Lakshya Print Hub" className="w-10 h-10 rounded-xl shadow-[0_0_16px_rgba(34,211,238,0.25)]" />
          <div className="min-w-0">
            <h1 className="text-base font-bold text-white font-display leading-tight truncate">Lakshya Print Hub</h1>
            <p className="text-[11px] text-cyan-300/85 leading-tight">Doc Panel · Local Only</p>
          </div>
        </button>
        {renderNavGroups()}
        <div className="p-3 border-t border-slate-800/80 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Browser Storage</span>
          <span className="text-emerald-400 font-medium">● Offline Ready</span>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[84vw] h-full flex flex-col bg-[#060b16] border-r border-cyan-500/25">
            <div className="px-4 py-4 border-b border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/icons/icon.svg" alt="Lakshya Print Hub" className="w-9 h-9 rounded-xl" />
                <div>
                  <div className="text-sm font-bold text-white font-display">Lakshya Print Hub</div>
                  <div className="text-[10px] text-cyan-300/80">Doc Panel aur Print Hub</div>
                </div>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="Menu band karein"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavGroups()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#050912]/85 backdrop-blur-xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-200 cursor-pointer"
              aria-label="Menu kholein"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white font-display leading-tight truncate">
                {currentNav.label}
              </h2>
              <p className="text-xs text-slate-400 truncate">{currentNav.sub}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Live Auto-Sync / Login Status Pill */}
            <button
              onClick={() => (isSignedIn ? onNavigate('cloud-sync') : onOpenAuth())}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                !isSignedIn
                  ? 'bg-amber-500/12 border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                  : syncStatus.state === 'syncing' || syncStatus.state === 'pending'
                    ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                    : syncStatus.state === 'error'
                      ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                      : syncStatus.state === 'locked'
                        ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
                        : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
              }`}
              title={syncStatus.lastError || syncStatus.lastReason || 'Cloud Sync Status'}
            >
              {syncStatus.state === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span>
                {!isSignedIn
                  ? 'Login to Sync'
                  : syncStatus.state === 'syncing'
                    ? syncStatus.progressLabel || 'Syncing...'
                    : syncStatus.state === 'pending'
                      ? 'Saving...'
                      : syncStatus.state === 'error'
                        ? 'Sync Error'
                        : syncStatus.state === 'locked'
                          ? 'Unlock Sync'
                          : 'Auto-Synced'}
              </span>
            </button>

            <button
              onClick={onOpenSearch}
              className="btn-secondary !px-3 text-xs text-slate-300"
              title="Quick Search (Ctrl+K)"
              aria-label="Quick Search"
            >
              <Search className="w-4 h-4 text-cyan-300" />
              <span className="hidden md:inline">Search...</span>
              <kbd className="hidden md:inline ml-1 px-1.5 py-0.5 text-[10px] rounded bg-slate-900 border border-slate-700 text-slate-400">
                ⌘K
              </kbd>
            </button>
            {hasPin && (
              <button
                onClick={onLock}
                className="btn-secondary !px-3"
                title="Panel Lock karein"
                aria-label="Lock"
              >
                <Lock className="w-4 h-4 text-cyan-300" />
              </button>
            )}
            <button onClick={onAddEntry} className="btn-primary !px-3.5 sm:!px-4 text-sm">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Entry</span>
            </button>
          </div>
        </header>

        {/* 7-day backup reminder banner */}
        {backupDueDays !== null && backupDueDays >= 7 && page !== 'backup' && (
          <div className="mx-4 sm:mx-6 mt-4 px-4 py-3 rounded-xl bg-amber-500/12 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2.5 text-sm text-amber-100">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                {backupDueDays >= 999
                  ? 'Abhi tak koi backup nahi liya gaya. Browser data saaf hone se bachne ke liye backup download karein.'
                  : `Pichhle backup ko ${backupDueDays} din ho gaye hain. Har hafte backup lena zaroori hai.`}
              </span>
            </div>
            <button onClick={() => onNavigate('backup')} className="btn-secondary !min-h-[36px] !py-1.5 text-xs">
              Abhi Backup Lein
            </button>
          </div>
        )}

        <main key={page} className="flex-1 px-4 sm:px-6 py-5 max-w-[1440px] w-full mx-auto pb-24 lg:pb-8 animate-page-in">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-[#060b16]/95 backdrop-blur-xl px-1 py-1.5 grid grid-cols-5 gap-1 no-print">
        {MOBILE_TABS.map((t) => {
          const active = page === t.id;
          return (
            <button
              key={t.id}
              onClick={() => handleNav(t.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                active ? 'text-cyan-300 bg-cyan-500/12' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.icon}
              <span className="mt-0.5 leading-none">{t.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
