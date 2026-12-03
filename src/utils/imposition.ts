import { normalizeLegacyBlocksToPages, PAGE_TYPE_META } from '../data/presets';
import { generatePuzzleForPage } from '../data/puzzleGenerators';
import {
  BookletBuildManifest,
  BookletPage,
  CompiledBookletPage,
  GameBlock,
  ImpositionSheet,
  ImpositionSpread,
  PageType,
  PrintSpecs,
  RenderedPuzzleItem,
  SignatureStats,
  VaultItem,
} from '../types/booklet';

export interface BookletCompilation {
  pages: CompiledBookletPage[];
  sheets: ImpositionSheet[];
  stats: SignatureStats;
}

export function compileBooklet(
  specs: PrintSpecs,
  pageItems: Array<BookletPage | GameBlock>,
  vaultItems: VaultItem[],
  generationSeed = 202611
): BookletCompilation {
  const normalizedPages = normalizeLegacyBlocksToPages(pageItems);
  const interiorPages: CompiledBookletPage[] = [];
  const allPuzzlesWithMeta: Array<{
    puzzleNumber: number;
    label: string;
    puzzle: RenderedPuzzleItem;
  }> = [];

  let globalPuzzleNumber = 1;
  const perTypeCounts = new Map<PageType, number>();
  let puzzlePageCount = 0;
  let notePageCount = 0;

  for (const page of normalizedPages) {
    if (page.type === 'note-page') {
      notePageCount++;
      interiorPages.push({
        pageNumber: 0,
        kind: 'note-page',
        sourcePageId: page.id,
        pageType: 'note-page',
        paperStyle: page.notePaperStyle ?? specs.paperStyle,
        headerLabel: page.customTitle?.trim() || 'Notes',
      });
      continue;
    }

    puzzlePageCount++;
    const meta = PAGE_TYPE_META[page.type];
    const perPage =
      meta.supportsStackedLayout && page.layout === '2-per-page' ? 2 : 1;

    const pagePuzzles: RenderedPuzzleItem[] = [];
    const startNum = globalPuzzleNumber;
    let answerCountForPage = 0;

    for (let slot = 1; slot <= perPage; slot++) {
      const nextSeq = (perTypeCounts.get(page.type) ?? 0) + 1;
      perTypeCounts.set(page.type, nextSeq);

      const puzzle = generatePuzzleForPage(
        page,
        nextSeq,
        slot,
        vaultItems,
        generationSeed
      );
      pagePuzzles.push(puzzle);

      if (puzzle.kind !== 'line-art') {
        allPuzzlesWithMeta.push({
          puzzleNumber: globalPuzzleNumber,
          label: `${meta.shortLabel} #${globalPuzzleNumber}`,
          puzzle,
        });
        globalPuzzleNumber++;
        answerCountForPage++;
      }
    }

    const defaultHeader =
      page.type === 'line-art'
        ? meta.shortLabel
        : answerCountForPage === 2
        ? `${meta.shortLabel} · #${startNum}–#${startNum + 1}`
        : `${meta.shortLabel} · #${startNum}`;

    interiorPages.push({
      pageNumber: 0,
      kind: 'puzzle',
      sourcePageId: page.id,
      pageType: page.type,
      headerLabel: page.customTitle?.trim() || defaultHeader,
      puzzles: pagePuzzles,
    });
  }

  const answerPagesList: CompiledBookletPage[] = [];
  if (specs.includeAnswerKey && allPuzzlesWithMeta.length > 0) {
    const answersPerPage = 4;
    for (let i = 0; i < allPuzzlesWithMeta.length; i += answersPerPage) {
      answerPagesList.push({
        pageNumber: 0,
        kind: 'answer-key',
        headerLabel: 'Answer Key',
        answerEntries: allPuzzlesWithMeta.slice(i, i + answersPerPage),
      });
    }
  }

  const coverPages = 1;
  const backCoverPages = 1;
  const rawPages =
    coverPages + interiorPages.length + answerPagesList.length + backCoverPages;
  const paddedTotalPages = Math.max(4, Math.ceil(rawPages / 4) * 4);
  const fillerCount = paddedTotalPages - rawPages;

  const fillerPages: CompiledBookletPage[] = Array.from({ length: fillerCount }, () => ({
    pageNumber: 0,
    kind: 'dot-grid-filler',
    headerLabel: 'Field Notes',
  }));

  const rawOrderedPages: CompiledBookletPage[] = [
    { pageNumber: 1, kind: 'front-cover', headerLabel: specs.coverTitle },
    ...interiorPages,
    ...answerPagesList,
    ...fillerPages,
    { pageNumber: paddedTotalPages, kind: 'back-cover', headerLabel: 'Colophon' },
  ];

  const orderedPages: CompiledBookletPage[] = rawOrderedPages.map((page, idx) => ({
    ...page,
    pageNumber: idx + 1,
  }));

  const logicalSpreadsCount = paddedTotalPages / 4;
  const logicalFrontSpreads: ImpositionSpread[] = [];
  const logicalBackSpreads: ImpositionSpread[] = [];

  for (let s = 0; s < logicalSpreadsCount; s++) {
    const frontLeft = orderedPages[paddedTotalPages - 1 - 2 * s];
    const frontRight = orderedPages[2 * s];
    const backLeft = orderedPages[2 * s + 1];
    const backRight = orderedPages[paddedTotalPages - 2 - 2 * s];

    logicalFrontSpreads.push({
      leftPage: frontLeft,
      rightPage: frontRight,
      label: `p.${frontLeft.pageNumber} / p.${frontRight.pageNumber}`,
    });
    logicalBackSpreads.push({
      leftPage: backLeft,
      rightPage: backRight,
      label: `p.${backLeft.pageNumber} / p.${backRight.pageNumber}`,
    });
  }

  const sheets: ImpositionSheet[] = [];
  if (specs.panelsPerSheetSide === 4) {
    const physicalCount = Math.ceil(logicalSpreadsCount / 2);
    for (let k = 0; k < physicalCount; k++) {
      const idx1 = 2 * k;
      const idx2 = 2 * k + 1;
      const frontSpreads = [logicalFrontSpreads[idx1]];
      const backSpreads = [logicalBackSpreads[idx1]];
      if (idx2 < logicalSpreadsCount) {
        frontSpreads.push(logicalFrontSpreads[idx2]);
        backSpreads.push(logicalBackSpreads[idx2]);
      }
      sheets.push({
        sheetNumber: k + 1,
        frontSpreads,
        backSpreads,
      });
    }
  } else {
    for (let s = 0; s < logicalSpreadsCount; s++) {
      sheets.push({
        sheetNumber: s + 1,
        frontSpreads: [logicalFrontSpreads[s]],
        backSpreads: [logicalBackSpreads[s]],
      });
    }
  }

  const stats: SignatureStats = {
    coverPages,
    puzzlePages: puzzlePageCount,
    notePages: notePageCount,
    totalPuzzles:
      allPuzzlesWithMeta.length +
      interiorPages.filter((p) => p.pageType === 'line-art').length,
    answerPages: answerPagesList.length,
    backCoverPages,
    rawPages,
    paddedTotalPages,
    fillerPages: fillerCount,
    duplexSheets: sheets.length,
    panelsPerSheetSide: specs.panelsPerSheetSide,
  };

  return { pages: orderedPages, sheets, stats };
}

export function buildExportManifest(
  specs: PrintSpecs,
  pages: BookletPage[],
  vaultItems: VaultItem[],
  compilation: BookletCompilation,
  generationSeed: number
): BookletBuildManifest {
  const sanitizedPrintSpecs: PrintSpecs = specs.coverImage
    ? {
        ...specs,
        coverImage: {
          ...specs.coverImage,
          dataUrl: `[embedded-png:${specs.coverImage.filename}]`,
          originalDataUrl: `[omitted]`,
        },
      }
    : specs;

  return {
    schemaVersion: '2.0.0',
    generator: 'Pocket Puzzle Press Client Imposition Engine',
    generatedAt: new Date().toISOString(),
    generationSeed,
    targetEndpoint: '/api/generate-booklet',
    printSpecs: sanitizedPrintSpecs,
    signatureStats: compilation.stats,
    pages: pages.map((p, idx) => {
      const settings: Record<string, string | number | undefined> = {};
      if (p.type === 'sudoku' || p.type === 'kakuro') {
        settings.difficulty = p.difficulty;
      } else if (p.type === 'calcudoku') {
        settings.difficulty = p.difficulty;
        settings.gridSize = p.calcudokuSize ?? '6x6';
      } else if (p.type === 'crossword') {
        settings.source = p.crosswordSource;
        settings.pack = p.crosswordPack ?? p.theme;
        settings.vaultItemId = p.vaultItemId;
      } else if (p.type === 'line-art') {
        settings.theme = p.theme;
        settings.lineWeight = p.lineWeight;
        settings.inkStyle = p.inkStyle;
        settings.vaultItemId = p.vaultItemId;
      } else if (p.type === 'note-page') {
        settings.paperStyle = p.notePaperStyle ?? specs.paperStyle;
        settings.customTitle = p.customTitle;
      }

      return {
        pageIndex: idx,
        bookletPageNumber: idx + 2,
        id: p.id,
        type: p.type,
        generationMode:
          p.type === 'note-page'
            ? 'note-ruling'
            : PAGE_TYPE_META[p.type].isProceduralOnTheFly
            ? 'procedural-on-the-fly'
            : 'vault-or-pack',
        layout: p.layout,
        settings,
      };
    }),
    vaultSources: vaultItems.map((v) => ({
      id: v.id,
      filename: v.filename,
      gameType: v.gameType,
      source: v.source,
      sha256: v.sha256,
    })),
    impositionPlan: compilation.sheets.map((sheet) => ({
      sheetNumber: sheet.sheetNumber,
      front: sheet.frontSpreads.map((sp) => ({
        leftPage: sp.leftPage.pageNumber,
        rightPage: sp.rightPage.pageNumber,
      })),
      back: sheet.backSpreads.map((sp) => ({
        leftPage: sp.leftPage.pageNumber,
        rightPage: sp.rightPage.pageNumber,
      })),
    })),
  };
}

