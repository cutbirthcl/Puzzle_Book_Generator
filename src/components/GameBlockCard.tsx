import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  Trash2,
} from 'lucide-react';
import { PAGE_TYPE_META } from '../data/presets';
import {
  BookletPage,
  CalcudokuSize,
  CrosswordPack,
  CrosswordSource,
  DifficultyLevel,
  LineArtTheme,
  LineWeight,
  PageLayout,
  PageType,
  PaperStyle,
  TracingLineStyle,
  VaultItem,
} from '../types/booklet';

interface GameBlockCardProps {
  page: BookletPage;
  index: number;
  bookletPageNumber: number;
  totalPages: number;
  isSelected: boolean;
  isDragTarget: boolean;
  vaultItems: VaultItem[];
  uploadedCrosswordCount: number;
  uploadedSvgCount: number;
  onSelect: () => void;
  onUpdate: (updated: BookletPage) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}

const PAGE_TYPES: PageType[] = [
  'sudoku',
  'kakuro',
  'calcudoku',
  'crossword',
  'line-art',
  'note-page',
];

const DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard', 'Expert'];

export const GameBlockCard: React.FC<GameBlockCardProps> = ({
  page,
  index,
  bookletPageNumber,
  totalPages,
  isSelected,
  isDragTarget,
  vaultItems,
  uploadedCrosswordCount,
  uploadedSvgCount,
  onSelect,
  onUpdate,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onRemove,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}) => {
  const meta = PAGE_TYPE_META[page.type];
  const isLogicGrid =
    page.type === 'sudoku' ||
    page.type === 'kakuro' ||
    page.type === 'calcudoku';

  const crosswordVaultOptions = vaultItems.filter(
    (v) => v.gameType === 'crossword' && Boolean(v.crosswordData)
  );
  const lineArtVaultOptions = vaultItems.filter(
    (v) => v.gameType === 'line-art' && Boolean(v.illustrationData)
  );

  const handleTypeChange = (nextType: PageType) => {
    const nextMeta = PAGE_TYPE_META[nextType];
    const nextTheme =
      nextType === 'line-art'
        ? page.type === 'line-art' && page.theme
          ? page.theme
          : 'Botanical Engravings'
        : nextType === 'crossword'
        ? page.crosswordPack ?? 'Everyday'
        : undefined;

    onUpdate({
      ...page,
      type: nextType,
      layout: nextMeta.supportsStackedLayout ? page.layout : '1-per-page',
      theme: nextTheme,
      vaultItemId: nextType === page.type ? page.vaultItemId : undefined,
      customTitle:
        nextType === 'note-page'
          ? page.customTitle?.trim() || 'Field Notes'
          : page.type === 'note-page'
          ? undefined
          : page.customTitle,
    });
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`bg-[#111113] border p-3.5 space-y-3 transition-colors cursor-pointer ${
        isDragTarget
          ? 'border-[#F43F5E] border-dashed bg-[#18181B]'
          : isSelected
          ? 'border-[#F43F5E] shadow-[inset_3px_0_0_0_#F43F5E]'
          : 'border-[#27272A] hover:border-[#3F3F46]'
      }`}
    >
      {/* Row Header: Drag Grip + Exact Booklet Page Badge + Type Selector + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            title="Drag to reorder page"
            className="text-[#71717A] hover:text-[#E4E4E7] cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </span>

          <span
            className={`px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.06em] border tabular-nums shrink-0 ${
              isSelected
                ? 'bg-[#F43F5E] border-[#F43F5E] text-white'
                : 'bg-[#18181B] border-[#3F3F46] text-[#E4E4E7]'
            }`}
          >
            Page {bookletPageNumber}
          </span>

          <select
            aria-label={`Page ${bookletPageNumber} Type`}
            value={page.type}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => handleTypeChange(e.target.value as PageType)}
            className="min-w-[190px] max-w-full px-2.5 py-1.5 text-xs font-mono font-medium bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E] cursor-pointer"
          >
            {PAGE_TYPES.map((pt) => (
              <option key={pt} value={pt}>
                {PAGE_TYPE_META[pt].label}
              </option>
            ))}
          </select>

          <span className="hidden md:inline text-[11px] text-[#A1A1AA] font-mono uppercase tracking-[0.05em] truncate">
            {page.type === 'note-page'
              ? page.notePaperStyle
                ? page.notePaperStyle.replace('-', ' ')
                : 'Booklet Default'
              : meta.supportsStackedLayout
              ? page.layout === '2-per-page'
                ? '2 puzzles'
                : '1 puzzle'
              : '1 item'}
          </span>
        </div>

        {/* Action controls */}
        <div
          className="flex items-center gap-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onMoveUp}
            disabled={index === 0}
            title="Move page earlier"
            aria-label={`Move Page ${bookletPageNumber} up`}
            className="p-1.5 border border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#E4E4E7] hover:border-[#52525B] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={index === totalPages - 1}
            title="Move page later"
            aria-label={`Move Page ${bookletPageNumber} down`}
            className="p-1.5 border border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#E4E4E7] hover:border-[#52525B] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate this page"
            aria-label={`Duplicate Page ${bookletPageNumber}`}
            className="p-1.5 border border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#E4E4E7] hover:border-[#52525B] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={totalPages <= 1}
            title="Remove this page"
            aria-label={`Remove Page ${bookletPageNumber}`}
            className="p-1.5 border border-[#27272A] bg-[#18181B] text-[#FB7185] hover:border-[#F43F5E] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Per-Page Controls */}
      <div
        className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {/* Logic Grids: Sudoku, Kakuro, Calcudoku */}
        {isLogicGrid && (
          <>
            <div className="sm:col-span-4">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Difficulty
              </label>
              <select
                value={page.difficulty}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    difficulty: e.target.value as DifficultyLevel,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Page Layout
              </label>
              <select
                value={page.layout}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    layout: e.target.value as PageLayout,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="1-per-page">1 Puzzle (Large)</option>
                <option value="2-per-page">2 Puzzles (Stacked)</option>
              </select>
            </div>

            {page.type === 'calcudoku' ? (
              <div className="sm:col-span-3">
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                  Grid Size
                </label>
                <select
                  value={page.calcudokuSize ?? '6x6'}
                  onChange={(e) =>
                    onUpdate({
                      ...page,
                      calcudokuSize: e.target.value as CalcudokuSize,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
                >
                  <option value="4x4">4×4</option>
                  <option value="6x6">6×6</option>
                  <option value="8x8">8×8</option>
                </select>
              </div>
            ) : (
              <div className="sm:col-span-3">
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                  Header Label
                </label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder={meta.shortLabel}
                  value={page.customTitle ?? ''}
                  onChange={(e) =>
                    onUpdate({ ...page, customTitle: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] placeholder:text-[#52525B] focus:outline-none focus:border-[#F43F5E]"
                />
              </div>
            )}
          </>
        )}

        {/* Crossword (.puz) */}
        {page.type === 'crossword' && (
          <>
            <div className="sm:col-span-4">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Puzzle Source
              </label>
              <select
                value={page.crosswordSource ?? 'Seeded Library'}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    crosswordSource: e.target.value as CrosswordSource,
                    vaultItemId: undefined,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="Seeded Library">Seeded Library</option>
                <option value="Uploaded .puz Files">
                  Uploaded .puz ({uploadedCrosswordCount})
                </option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Theme / Pack
              </label>
              <select
                value={page.crosswordPack ?? 'Everyday'}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    crosswordPack: e.target.value as CrosswordPack,
                    theme: e.target.value,
                    vaultItemId: undefined,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="Everyday">Everyday</option>
                <option value="Mini 5x5">Mini 5×5</option>
                <option value="Cryptic/Tough">Cryptic/Tough</option>
                <option value="Custom Upload">Custom Upload</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Specific File (Optional)
              </label>
              <select
                value={page.vaultItemId ?? ''}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    vaultItemId: e.target.value || undefined,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="">Auto (Cycle Pack)</option>
                {crosswordVaultOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.source === 'uploaded' ? '[Upload] ' : ''}
                    {item.filename}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* Line Art / Ink Tracing */}
        {page.type === 'line-art' && (
          <>
            <div className="sm:col-span-4">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Illustration Set
              </label>
              <select
                value={(page.theme as LineArtTheme) ?? 'Botanical Engravings'}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    theme: e.target.value,
                    vaultItemId: undefined,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="Botanical Engravings">Botanical Engravings</option>
                <option value="Natural History & Shells">
                  Natural History &amp; Shells
                </option>
                <option value="Architectural Plates">Architectural Plates</option>
                <option value="Celestial & Geometric">
                  Celestial &amp; Geometric
                </option>
                <option value="Uploaded SVG Plates">
                  Uploaded Plates ({uploadedSvgCount})
                </option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Specific Plate (Optional)
              </label>
              <select
                value={page.vaultItemId ?? ''}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    vaultItemId: e.target.value || undefined,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="">Auto (Cycle Set)</option>
                {lineArtVaultOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.source === 'uploaded' ? '[Upload] ' : ''}
                    {item.illustrationData?.title || item.filename}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Line Style
              </label>
              <select
                value={page.inkStyle ?? 'light-solid'}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    inkStyle: e.target.value as TracingLineStyle,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="light-solid">Light Solid</option>
                <option value="faint-dashed">Dashed</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Weight
              </label>
              <select
                value={page.lineWeight ?? 'Fine'}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    lineWeight: e.target.value as LineWeight,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="Fine">Fine</option>
                <option value="Medium">Medium</option>
              </select>
            </div>
          </>
        )}

        {/* Note / Sketch Page */}
        {page.type === 'note-page' && (
          <>
            <div className="sm:col-span-5">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Paper Ruling
              </label>
              <select
                value={page.notePaperStyle ?? ''}
                onChange={(e) =>
                  onUpdate({
                    ...page,
                    notePaperStyle: e.target.value
                      ? (e.target.value as PaperStyle)
                      : undefined,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] focus:outline-none focus:border-[#F43F5E]"
              >
                <option value="">Booklet Default</option>
                <option value="clean-white">Clean White (Blank)</option>
                <option value="dot-grid">Dot Grid (5mm)</option>
                <option value="graph-grid">Graph Grid (5mm)</option>
              </select>
            </div>

            <div className="sm:col-span-7">
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA] mb-1">
                Page Heading
              </label>
              <input
                type="text"
                maxLength={40}
                placeholder="Notes"
                value={page.customTitle ?? ''}
                onChange={(e) =>
                  onUpdate({ ...page, customTitle: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#18181B] border border-[#27272A] text-[#E4E4E7] placeholder:text-[#52525B] focus:outline-none focus:border-[#F43F5E]"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
