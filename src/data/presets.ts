import {
  BookletPage,
  GameBlock,
  GameType,
  PageType,
  PaperStyle,
  PrintSpecs,
  SizePreset,
} from '../types/booklet';

export const SIZE_PRESETS: SizePreset[] = [
  {
    id: 'pocket-mini',
    label: 'Pocket Mini',
    widthIn: 3.0,
    heightIn: 4.25,
    panelsPerSheetSide: 4,
    description: '4 panels per US Letter sheet (quarter-cut saddle-stitch)',
  },
  {
    id: 'field-notes',
    label: 'Field Notes',
    widthIn: 3.5,
    heightIn: 5.5,
    panelsPerSheetSide: 2,
    description: '2-up booklet spread per US Letter sheet',
  },
  {
    id: 'passport-tn',
    label: 'Passport TN',
    widthIn: 3.5,
    heightIn: 4.88,
    panelsPerSheetSide: 2,
    description: '2-up booklet spread per US Letter sheet',
  },
  {
    id: 'a6-standard',
    label: 'A6 Standard',
    widthIn: 4.13,
    heightIn: 5.83,
    panelsPerSheetSide: 2,
    description: '2-up booklet spread per US Letter sheet',
  },
  {
    id: 'custom-pocket',
    label: 'Custom Pocket',
    widthIn: 3.25,
    heightIn: 5.0,
    panelsPerSheetSide: 2,
    description: 'Editable trim dimensions with bleed & margin control',
  },
];

export const PAPER_STYLE_OPTIONS: Array<{
  id: PaperStyle;
  label: string;
  spec: string;
}> = [
  { id: 'clean-white', label: 'Clean White', spec: 'Plain Blank' },
  { id: 'dot-grid', label: 'Dot Grid', spec: '5mm Dots' },
  { id: 'graph-grid', label: 'Graph Grid', spec: '5mm Squares' },
];

export const GAME_TYPE_META: Record<
  GameType,
  {
    label: string;
    shortLabel: string;
    subtitle: string;
    isProceduralOnTheFly: boolean;
  }
> = {
  sudoku: {
    label: 'Sudoku (9×9)',
    shortLabel: 'Sudoku',
    subtitle: 'Auto-generated · Classic 9×9 number grid',
    isProceduralOnTheFly: true,
  },
  kakuro: {
    label: 'Kakuro (Cross-Sums)',
    shortLabel: 'Kakuro',
    subtitle: 'Auto-generated · Number crossword sums',
    isProceduralOnTheFly: true,
  },
  calcudoku: {
    label: 'Calcudoku / KenKen',
    shortLabel: 'Calcudoku',
    subtitle: 'Auto-generated · Math cage puzzles',
    isProceduralOnTheFly: true,
  },
  crossword: {
    label: 'Crossword (.puz)',
    shortLabel: 'Crossword',
    subtitle: 'Built-in or uploaded .puz puzzles',
    isProceduralOnTheFly: false,
  },
  'line-art': {
    label: 'Ink Tracing (Line Art)',
    shortLabel: 'Ink Tracing',
    subtitle: 'Light-line public domain illustrations',
    isProceduralOnTheFly: false,
  },
};

export const PAGE_TYPE_META: Record<
  PageType,
  {
    label: string;
    shortLabel: string;
    quickAddLabel: string;
    subtitle: string;
    supportsStackedLayout: boolean;
    isProceduralOnTheFly: boolean;
  }
> = {
  sudoku: {
    ...GAME_TYPE_META.sudoku,
    quickAddLabel: '+ Sudoku',
    supportsStackedLayout: true,
  },
  kakuro: {
    ...GAME_TYPE_META.kakuro,
    quickAddLabel: '+ Kakuro',
    supportsStackedLayout: true,
  },
  calcudoku: {
    ...GAME_TYPE_META.calcudoku,
    quickAddLabel: '+ Calcudoku',
    supportsStackedLayout: true,
  },
  crossword: {
    ...GAME_TYPE_META.crossword,
    quickAddLabel: '+ Crossword',
    supportsStackedLayout: false,
  },
  'line-art': {
    ...GAME_TYPE_META['line-art'],
    quickAddLabel: '+ Line Art',
    supportsStackedLayout: false,
  },
  'note-page': {
    label: 'Note / Sketch Page',
    shortLabel: 'Notes',
    quickAddLabel: '+ Note Page',
    subtitle: 'Blank, dot-grid, or graph-grid page for notes & sketches',
    supportsStackedLayout: false,
    isProceduralOnTheFly: false,
  },
};

export const DEFAULT_PRINT_SPECS: PrintSpecs = {
  presetId: 'field-notes',
  widthIn: 3.5,
  heightIn: 5.5,
  bleedIn: 0.125,
  marginIn: 0.25,
  panelsPerSheetSide: 2,
  coverTitle: 'Autumn Commuter Edition',
  coverSubtitle: 'Procedural Logic, Crosswords & Public Domain Ink Studies',
  editionString: 'Vol. IV · Press Run No. 12',
  paperStyle: 'clean-white',
  cropMarks: true,
  centerFoldGuides: true,
  includeAnswerKey: true,
};

export function createDefaultBookletPage(
  type: PageType,
  pageIndex = 0,
  idSuffix?: string
): BookletPage {
  const id = `pg_${Date.now().toString(36)}_${idSuffix ?? Math.random().toString(36).slice(2, 7)}`;
  const supportsStacked =
    type === 'sudoku' || type === 'kakuro' || type === 'calcudoku';

  const defaultTheme =
    type === 'line-art'
      ? 'Botanical Engravings'
      : type === 'crossword'
      ? 'Everyday'
      : undefined;

  return {
    id,
    pageIndex,
    type,
    difficulty: 'Medium',
    layout: supportsStacked ? '2-per-page' : '1-per-page',
    theme: defaultTheme,
    inkStyle: 'light-solid',
    customTitle: type === 'note-page' ? 'Field Notes' : undefined,
    calcudokuSize: '6x6',
    crosswordSource: 'Seeded Library',
    crosswordPack: 'Everyday',
    lineWeight: 'Fine',
    notePaperStyle: undefined,
  };
}

export function normalizeLegacyBlocksToPages(
  items: Array<BookletPage | GameBlock>
): BookletPage[] {
  const result: BookletPage[] = [];
  for (const raw of items) {
    if ('type' in raw && !('pageCount' in raw)) {
      if ((raw as { type: string }).type === 'word-grid') continue;
      result.push({
        ...raw,
        pageIndex: result.length,
        layout: raw.layout === '2-per-page' ? '2-per-page' : '1-per-page',
      });
      continue;
    }

    const blk = raw as GameBlock;
    if ((blk as { gameType: string }).gameType === 'word-grid') continue;
    const count = Math.max(1, Math.min(32, blk.pageCount || 1));
    const layout = blk.puzzlesPerPage === 2 ? '2-per-page' : '1-per-page';
    const theme =
      blk.gameType === 'line-art'
        ? blk.lineArtTheme
        : blk.gameType === 'crossword'
        ? blk.crosswordPack
        : undefined;

    for (let i = 0; i < count; i++) {
      result.push({
        id: `${blk.id}_p${i + 1}`,
        pageIndex: result.length,
        type: blk.gameType,
        difficulty: blk.difficulty ?? 'Medium',
        layout,
        theme,
        inkStyle: blk.tracingLineStyle ?? 'light-solid',
        calcudokuSize: blk.calcudokuSize ?? '6x6',
        crosswordSource: blk.crosswordSource ?? 'Seeded Library',
        crosswordPack: blk.crosswordPack ?? 'Everyday',
        lineWeight: blk.lineWeight ?? 'Fine',
      });
    }
  }
  return result;
}

export const INITIAL_BOOKLET_PAGES: BookletPage[] = [
  {
    ...createDefaultBookletPage('sudoku', 0, 'init1'),
    difficulty: 'Medium',
    layout: '2-per-page',
  },
  {
    ...createDefaultBookletPage('sudoku', 1, 'init2'),
    difficulty: 'Hard',
    layout: '2-per-page',
  },
  {
    ...createDefaultBookletPage('kakuro', 2, 'init3'),
    difficulty: 'Medium',
    layout: '2-per-page',
  },
  {
    ...createDefaultBookletPage('calcudoku', 3, 'init4'),
    difficulty: 'Medium',
    layout: '2-per-page',
    calcudokuSize: '6x6',
  },
  {
    ...createDefaultBookletPage('line-art', 4, 'init5'),
    theme: 'Botanical Engravings',
    lineWeight: 'Fine',
    inkStyle: 'light-solid',
    layout: '1-per-page',
  },
  {
    ...createDefaultBookletPage('note-page', 5, 'init6'),
    customTitle: 'Field Notes',
    notePaperStyle: 'dot-grid',
    layout: '1-per-page',
  },
];

