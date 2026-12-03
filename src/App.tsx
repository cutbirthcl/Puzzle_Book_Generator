import React, { useEffect, useMemo, useState } from 'react';
import { FolderOpen, Layers, Plus, RefreshCw } from 'lucide-react';
import { BookletSpecsPanel } from './components/BookletSpecsPanel';
import { GameBlockCard } from './components/GameBlockCard';
import { ImpositionPreview } from './components/ImpositionPreview';
import { PuzzleVaultDrawer } from './components/PuzzleVaultDrawer';
import {
  createDefaultBookletPage,
  DEFAULT_PRINT_SPECS,
  INITIAL_BOOKLET_PAGES,
  PAGE_TYPE_META,
} from './data/presets';
import { buildSeededVaultItems } from './data/seededVault';
import {
  BookletPage,
  PageType,
  PrintSpecs,
  UploadLogEntry,
  VaultItem,
} from './types/booklet';
import {
  checkBackendHealth,
  deleteBackendVaultItem,
  fetchBackendVault,
  generateBookletPdfFromBackend,
  resetBackendVault,
  uploadFileToBackend,
} from './services/api';
import { shortHash } from './utils/hash';
import { buildExportManifest, compileBooklet } from './utils/imposition';
import { generateImposedPdfBytes } from './utils/pdfGenerator';
import { parseUploadedPuzzleFile } from './utils/puzParser';

const STORAGE_UPLOADS_KEY = 'pocket_puzzle_press_uploads_v1';
const STORAGE_LOGS_KEY = 'pocket_puzzle_press_upload_logs_v1';

const QUICK_ADD_PAGE_TYPES: PageType[] = [
  'sudoku',
  'kakuro',
  'calcudoku',
  'crossword',
  'line-art',
  'note-page',
];

function reindexPages(list: BookletPage[]): BookletPage[] {
  return list.map((p, idx) =>
    p.pageIndex === idx ? p : { ...p, pageIndex: idx }
  );
}

export default function App() {
  const [specs, setSpecs] = useState<PrintSpecs>(DEFAULT_PRINT_SPECS);
  const [pages, setPages] = useState<BookletPage[]>(INITIAL_BOOKLET_PAGES);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(
    INITIAL_BOOKLET_PAGES[0]?.id ?? null
  );
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkType, setBulkType] = useState<PageType>('sudoku');
  const [bulkCount, setBulkCount] = useState<number>(4);
  const [generationSeed, setGenerationSeed] = useState<number>(202611);

  const [seededVault, setSeededVault] = useState<VaultItem[]>([]);
  const [uploadedVault, setUploadedVault] = useState<VaultItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_UPLOADS_KEY);
      const parsed = raw ? (JSON.parse(raw) as VaultItem[]) : [];
      return Array.isArray(parsed)
        ? parsed.filter(
            (it) =>
              it &&
              (it as { gameType?: string }).gameType !== 'word-grid' &&
              !String(it.sha256 || '').startsWith('00000000')
          )
        : [];
    } catch {
      return [];
    }
  });
  const [uploadLogs, setUploadLogs] = useState<UploadLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LOGS_KEY);
      const parsed = raw ? (JSON.parse(raw) as UploadLogEntry[]) : [];
      return Array.isArray(parsed)
        ? parsed.filter(
            (lg) =>
              lg &&
              lg.status === 'accepted' &&
              !String(lg.sha256 || '').startsWith('00000000')
          )
        : [];
    } catch {
      return [];
    }
  });
  const [uploadErrors, setUploadErrors] = useState<
    Array<{ filename: string; reason: string }>
  >([]);

  const [backendOnline, setBackendOnline] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    void buildSeededVaultItems().then((items) => {
      setSeededVault(items);
    });
  }, []);

  useEffect(() => {
    let active = true;
    void checkBackendHealth().then(async (online) => {
      if (!active || !online) return;
      setBackendOnline(true);
      try {
        const remote = await fetchBackendVault();
        if (!active) return;
        setUploadedVault(
          remote.items.filter(
            (it) =>
              (it as { gameType?: string }).gameType !== 'word-grid' &&
              !String(it.sha256 || '').startsWith('00000000')
          )
        );
        setUploadLogs(
          remote.logs.filter(
            (lg) =>
              lg.status === 'accepted' &&
              !String(lg.sha256 || '').startsWith('00000000')
          )
        );
      } catch {
        // Keep current vault state if remote sync fails
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (backendOnline) return;
    try {
      localStorage.setItem(STORAGE_UPLOADS_KEY, JSON.stringify(uploadedVault));
    } catch {
      // Ignore storage quota errors
    }
  }, [uploadedVault, backendOnline]);

  useEffect(() => {
    if (backendOnline) return;
    try {
      localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(uploadLogs));
    } catch {
      // Ignore storage quota errors
    }
  }, [uploadLogs, backendOnline]);

  const vaultItems = useMemo(
    () => [...uploadedVault, ...seededVault],
    [uploadedVault, seededVault]
  );

  const compilation = useMemo(
    () => compileBooklet(specs, pages, vaultItems, generationSeed),
    [specs, pages, vaultItems, generationSeed]
  );

  const uploadedCrosswordCount = useMemo(
    () =>
      uploadedVault.filter(
        (v) => v.gameType === 'crossword' && Boolean(v.crosswordData)
      ).length,
    [uploadedVault]
  );

  const uploadedSvgCount = useMemo(
    () =>
      uploadedVault.filter(
        (v) => v.gameType === 'line-art' && Boolean(v.illustrationData)
      ).length,
    [uploadedVault]
  );

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleRegeneratePuzzles = () => {
    const nextSeed = Math.floor(100000 + Math.random() * 899999);
    setGenerationSeed(nextSeed);
    showNotice(
      `Created new Sudoku, Kakuro & Calcudoku puzzles (Variation #${nextSeed}).`
    );
  };

  // Single-page queue handlers
  const handleAddSinglePage = (type: PageType) => {
    const newPage = createDefaultBookletPage(type, pages.length);
    setPages((prev) => reindexPages([...prev, newPage]));
    setSelectedPageId(newPage.id);
  };

  const handleAddMultiplePages = () => {
    const count = Math.max(1, Math.min(24, bulkCount));
    const created: BookletPage[] = [];
    for (let i = 0; i < count; i++) {
      created.push(
        createDefaultBookletPage(
          bulkType,
          pages.length + i,
          `${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`
        )
      );
    }
    setPages((prev) => reindexPages([...prev, ...created]));
    if (created[0]) {
      setSelectedPageId(created[0].id);
    }
    setShowBulkAdd(false);
    showNotice(
      `Added ${count} ${PAGE_TYPE_META[bulkType].shortLabel} page${count > 1 ? 's' : ''} to the booklet.`
    );
  };

  const handleUpdatePage = (id: string, updated: BookletPage) => {
    setPages((prev) =>
      prev.map((p, idx) => (p.id === id ? { ...updated, pageIndex: idx } : p))
    );
  };

  const handleMovePage = (index: number, delta: -1 | 1) => {
    setPages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return reindexPages(copy);
    });
  };

  const handleReorderPage = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setPages((prev) => {
      if (fromIndex >= prev.length || toIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return reindexPages(copy);
    });
  };

  const handleDuplicatePage = (index: number) => {
    const source = pages[index];
    if (!source) return;
    const clone: BookletPage = {
      ...source,
      id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setPages((prev) => {
      const copy = [...prev];
      copy.splice(index + 1, 0, clone);
      return reindexPages(copy);
    });
    setSelectedPageId(clone.id);
  };

  const handleRemovePage = (id: string) => {
    setPages((prev) => {
      if (prev.length <= 1) return prev;
      const idx = prev.findIndex((p) => p.id === id);
      const next = reindexPages(prev.filter((p) => p.id !== id));
      if (selectedPageId === id) {
        const fallback = next[Math.min(Math.max(0, idx), next.length - 1)];
        setSelectedPageId(fallback?.id ?? null);
      }
      return next;
    });
  };

  // Drag-and-drop handlers
  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    index: number
  ) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    index: number
  ) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (
    e: React.DragEvent<HTMLDivElement>,
    toIndex: number
  ) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('text/plain');
    const fromIndex = draggedIndex !== null ? draggedIndex : Number(raw);
    if (!Number.isNaN(fromIndex) && fromIndex !== toIndex) {
      handleReorderPage(fromIndex, toIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Vault upload with SHA-256 duplicate rejection (backend or local fallback)
  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const currentByHash = new Map<string, VaultItem>();
    for (const item of vaultItems) {
      currentByHash.set(item.sha256, item);
    }

    const newlyAccepted: VaultItem[] = [];
    const acceptedLogs: UploadLogEntry[] = [];
    const batchRejections: Array<{ filename: string; reason: string }> = [];

    if (backendOnline) {
      for (const file of fileArray) {
        try {
          const result = await uploadFileToBackend(file);
          if (result.status === 'accepted' && result.item) {
            newlyAccepted.push(result.item);
            acceptedLogs.push(result.log);
          } else {
            const dupName = result.log?.duplicateOf || 'existing upload';
            batchRejections.push({
              filename: file.name,
              reason: `Duplicate of ${dupName} (sha256:${shortHash(result.log?.sha256 || '')})`,
            });
          }
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Unable to upload file';
          batchRejections.push({ filename: file.name, reason: message });
        }
      }
    } else {
      for (const file of fileArray) {
        try {
          const { item, sha256 } = await parseUploadedPuzzleFile(file);
          const existing = currentByHash.get(sha256);
          if (existing) {
            batchRejections.push({
              filename: file.name,
              reason: `Duplicate of ${existing.filename} (sha256:${shortHash(sha256)})`,
            });
          } else {
            const fullItem: VaultItem = {
              ...item,
              id: `upl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              addedAt: new Date().toISOString(),
            };
            currentByHash.set(sha256, fullItem);
            newlyAccepted.push(fullItem);
            acceptedLogs.push({
              id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              filename: file.name,
              status: 'accepted',
              sha256,
              reason: item.summary,
              timestamp: new Date().toISOString(),
            });
          }
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Unable to parse file';
          batchRejections.push({ filename: file.name, reason: message });
        }
      }
    }

    setUploadErrors(batchRejections);

    if (newlyAccepted.length > 0) {
      setUploadedVault((prev) => [...newlyAccepted, ...prev]);
    }
    if (acceptedLogs.length > 0) {
      setUploadLogs((prev) => [...acceptedLogs, ...prev].slice(0, 25));
    }

    if (batchRejections.length > 0 && newlyAccepted.length === 0) {
      const first = batchRejections[0];
      showNotice(
        batchRejections.length === 1
          ? `Rejected ${first.filename}: ${first.reason}`
          : `${batchRejections.length} files rejected. First: ${first.filename} (${first.reason})`
      );
    } else if (batchRejections.length > 0) {
      showNotice(
        `Upload complete: ${newlyAccepted.length} accepted, ${batchRejections.length} rejected (${batchRejections[0].reason}).`
      );
    } else if (newlyAccepted.length > 0) {
      showNotice(
        `Uploaded ${newlyAccepted.length} file${newlyAccepted.length > 1 ? 's' : ''} cleanly.`
      );
    }
  };

  const handleDeleteUploadedItem = (id: string) => {
    setUploadedVault((prev) => prev.filter((item) => item.id !== id));
    if (backendOnline) {
      void deleteBackendVaultItem(id);
    }
  };

  const handleResetVault = () => {
    setUploadedVault([]);
    setUploadLogs([]);
    localStorage.removeItem(STORAGE_UPLOADS_KEY);
    localStorage.removeItem(STORAGE_LOGS_KEY);
    if (backendOnline) {
      void resetBackendVault();
    }
    showNotice(
      'Uploaded files cleared; built-in drawings & puzzle packs restored.'
    );
  };

  // Exports (Backend ReportLab when online, seamless client pdf-lib fallback when offline)
  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const slug = (specs.coverTitle || 'pocket-puzzle-booklet')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const filename = `${slug || 'pocket-puzzle-booklet'}-${compilation.stats.paddedTotalPages}pp.pdf`;

      let blob: Blob | null = null;
      if (backendOnline) {
        try {
          blob = await generateBookletPdfFromBackend({
            specs,
            pages,
            generationSeed,
            vaultItems,
          });
        } catch {
          blob = null;
        }
      }

      if (!blob) {
        const bytes = await generateImposedPdfBytes(specs, compilation);
        const buffer = new Uint8Array(bytes.byteLength);
        buffer.set(bytes);
        blob = new Blob([buffer.buffer], { type: 'application/pdf' });
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showNotice(
        `Exported ${compilation.stats.duplexSheets}-sheet printable PDF (${compilation.stats.paddedTotalPages} pages).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF generation failed';
      showNotice(`Export error: ${msg}`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadManifest = () => {
    const manifest = buildExportManifest(
      specs,
      pages,
      vaultItems,
      compilation,
      generationSeed
    );
    const blob = new Blob([JSON.stringify(manifest, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const slug = (specs.coverTitle || 'booklet-manifest')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'booklet'}-manifest.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Exported FastAPI-ready build manifest JSON.');
  };

  return (
    <div className="min-h-screen flex flex-col dot-grid-canvas text-[#E4E4E7]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-[#111113]/95 border-b-2 border-[#27272A] px-6 py-4 sticky top-0 z-30 backdrop-blur-xs">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#booklet-specs"
            className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-[-0.04em] text-[#E4E4E7] whitespace-nowrap shrink-0"
          >
            Puzzle Book Generator
          </a>

          <nav
            aria-label="Workspace sections"
            className="hidden md:flex items-center gap-6 text-xs font-mono font-medium text-[#A1A1AA]"
          >
            <a
              href="#booklet-specs"
              className="hover:text-[#E4E4E7] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Booklet Configuration
            </a>
            <a
              href="#game-queue"
              className="hover:text-[#E4E4E7] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Puzzle Layout
            </a>
            <button
              type="button"
              onClick={() => setIsVaultOpen(true)}
              className="hover:text-[#E4E4E7] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Puzzle Library
            </button>
            <a
              href="#sheet-inspector"
              className="hover:text-[#E4E4E7] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Print Preview
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 text-xs font-mono font-bold uppercase tracking-[0.04em] text-[#111113] bg-[#E4E4E7] hover:bg-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isExportingPdf ? 'Rendering...' : 'Download PDF'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Industrial Prepress Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 lg:py-8">
        {statusNotice && (
          <div
            role="status"
            className="mb-5 px-4 py-2.5 bg-[#18181B] border border-[#F43F5E]/50 text-xs font-mono text-[#E4E4E7] flex items-center justify-between gap-4"
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-[#A1A1AA] hover:text-[#E4E4E7] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (60% -> 7/12): Format Specs, Page-by-Page Puzzle Layout, Source Vault */}
          <div className="lg:col-span-7 space-y-6">
            <BookletSpecsPanel specs={specs} onChange={setSpecs} />

            {/* Page-by-Page Puzzle Layout */}
            <section
              id="game-queue"
              className="bg-[#18181B] border border-[#27272A] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#27272A] pb-4">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A1A1AA]">
                    02. Interior Page Sequence
                  </div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#E4E4E7] mt-1">
                    Puzzle Layout
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-1">
                    Each card is 1 exact interior page (Front Cover is Page 1).
                    Click or drag pages to reorder · Variation{' '}
                    <span className="font-mono text-[#E4E4E7] tabular-nums">
                      #{generationSeed}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                    {pages.length} interior page{pages.length !== 1 ? 's' : ''} ·{' '}
                    {compilation.stats.totalPuzzles} puzzle
                    {compilation.stats.totalPuzzles !== 1 ? 's' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleRegeneratePuzzles}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium bg-[#111113] border border-[#E4E4E7] text-[#E4E4E7] hover:bg-[#27272A] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#F43F5E]" />
                    <span>New Puzzles</span>
                  </button>
                </div>
              </div>

              {/* Single-Page Quick-Add Toolbar + Compact Add Multiple */}
              <div className="bg-[#111113] border border-[#27272A] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A1A1AA]">
                    Append Single Page
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowBulkAdd((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono border border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#E4E4E7] hover:border-[#52525B] cursor-pointer"
                  >
                    <Layers className="w-3 h-3 text-[#F43F5E]" />
                    <span>{showBulkAdd ? 'Close Bulk Add' : 'Add Multiple...'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ADD_PAGE_TYPES.map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => handleAddSinglePage(pt)}
                      className="px-2.5 py-1.5 text-xs font-mono font-medium bg-[#18181B] border border-[#27272A] text-[#E4E4E7] hover:border-[#F43F5E] hover:bg-[#27272A] transition-colors cursor-pointer"
                    >
                      {PAGE_TYPE_META[pt].quickAddLabel}
                    </button>
                  ))}
                </div>

                {showBulkAdd && (
                  <div className="pt-2.5 border-t border-[#27272A] flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Bulk add page type"
                      value={bulkType}
                      onChange={(e) => setBulkType(e.target.value as PageType)}
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
                    >
                      {QUICK_ADD_PAGE_TYPES.map((pt) => (
                        <option key={pt} value={pt}>
                          {PAGE_TYPE_META[pt].label}
                        </option>
                      ))}
                    </select>
                    <label className="font-mono text-[11px] text-[#A1A1AA] flex items-center gap-1.5">
                      <span>Count</span>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={bulkCount}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (!Number.isNaN(v)) {
                            setBulkCount(Math.max(1, Math.min(24, v)));
                          }
                        }}
                        className="w-14 px-2 py-1 text-xs font-mono text-center bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E] tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleAddMultiplePages}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-mono font-bold uppercase tracking-[0.04em] bg-[#F43F5E] text-white hover:bg-[#E11D48] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Insert {bulkCount} Pages</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Ordered Interior Page List */}
              <div className="space-y-2.5">
                {pages.map((page, idx) => (
                  <GameBlockCard
                    key={page.id}
                    page={page}
                    index={idx}
                    bookletPageNumber={idx + 2}
                    totalPages={pages.length}
                    isSelected={selectedPageId === page.id}
                    isDragTarget={
                      dragOverIndex === idx && draggedIndex !== idx
                    }
                    vaultItems={vaultItems}
                    uploadedCrosswordCount={uploadedCrosswordCount}
                    uploadedSvgCount={uploadedSvgCount}
                    onSelect={() => setSelectedPageId(page.id)}
                    onUpdate={(updated) => handleUpdatePage(page.id, updated)}
                    onMoveUp={() => handleMovePage(idx, -1)}
                    onMoveDown={() => handleMovePage(idx, 1)}
                    onDuplicate={() => handleDuplicatePage(idx)}
                    onRemove={() => handleRemovePage(page.id)}
                    onDragStart={(e) => handleDragStart(e, idx)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDrop={(e) => handleDrop(e, idx)}
                    onDragEnd={handleDragEnd}
                  />
                ))}
              </div>
            </section>

            {/* Puzzle Library & Uploads Summary Card */}
            <section className="bg-[#18181B] border border-[#27272A] p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A1A1AA]">
                    03. Custom Files
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#E4E4E7] mt-1">
                    Puzzle Library &amp; Uploads
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA] mt-1.5">
                    <span className="font-mono tabular-nums">
                      {seededVault.length} built-in files
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {uploadedVault.length} uploaded files (.puz / .svg / .png / .jpg)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Duplicate check enabled</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsVaultOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-mono font-medium bg-[#111113] border border-[#E4E4E7] text-[#E4E4E7] hover:bg-[#27272A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#F43F5E]" />
                  <span>Manage Files</span>
                </button>
              </div>

              {uploadLogs.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[#27272A] flex items-center justify-between text-xs text-[#A1A1AA]">
                  <span className="truncate">
                    Latest import:{' '}
                    <span className="font-mono text-[#E4E4E7]">
                      {uploadLogs[0].filename}
                    </span>{' '}
                    —{' '}
                    {uploadLogs[0].status === 'accepted'
                      ? 'Accepted (Unique)'
                      : uploadLogs[0].duplicateOf
                      ? `Skipped Duplicate (${uploadLogs[0].duplicateOf})`
                      : `Rejected (${uploadLogs[0].reason})`}
                  </span>
                  <span className="font-mono text-[11px] shrink-0 ml-3">
                    {shortHash(uploadLogs[0].sha256)}
                  </span>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN (40% -> 5/12): Live Imposition Sheet Preview & Exports */}
          <div className="lg:col-span-5">
            <ImpositionPreview
              specs={specs}
              compilation={compilation}
              selectedPageId={selectedPageId}
              onSelectPageId={setSelectedPageId}
              isExportingPdf={isExportingPdf}
              onDownloadPdf={() => void handleDownloadPdf()}
              onDownloadManifest={handleDownloadManifest}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-[#27272A] bg-[#111113] px-6 py-4 mt-8">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] text-[#A1A1AA]">
          <span>PUZZLE BOOK GENERATOR · FOLD-AND-STAPLE BOOKLET MAKER</span>
          <span>PRINT DOUBLE-SIDED · FLIP ON SHORT EDGE · FOLD &amp; STAPLE AT CENTER</span>
        </div>
      </footer>

      <PuzzleVaultDrawer
        isOpen={isVaultOpen}
        onClose={() => setIsVaultOpen(false)}
        vaultItems={vaultItems}
        uploadLogs={uploadLogs}
        uploadErrors={uploadErrors}
        onDismissUploadErrors={() => setUploadErrors([])}
        onUploadFiles={handleUploadFiles}
        onDeleteUploadedItem={handleDeleteUploadedItem}
        onResetVault={handleResetVault}
      />
    </div>
  );
}
