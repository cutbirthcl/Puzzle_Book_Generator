export type SizePresetId =
  | 'pocket-mini'
  | 'field-notes'
  | 'passport-tn'
  | 'a6-standard'
  | 'custom-pocket';

export type PaperStyle =
  | 'clean-white'
  | 'dot-grid'
  | 'graph-grid';

export type GameType =
  | 'sudoku'
  | 'kakuro'
  | 'calcudoku'
  | 'crossword'
  | 'line-art';

export type PageType = GameType | 'note-page';
export type PageLayout = '1-per-page' | '2-per-page';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard' | 'Expert';
export type PuzzlesPerPage = 1 | 2;
export type CalcudokuSize = '4x4' | '6x6' | '8x8';

export type CrosswordSource = 'Seeded Library' | 'Uploaded .puz Files';
export type CrosswordPack = 'Everyday' | 'Mini 5x5' | 'Cryptic/Tough' | 'Custom Upload';

export type LineArtTheme =
  | 'Botanical Engravings'
  | 'Natural History & Shells'
  | 'Architectural Plates'
  | 'Celestial & Geometric'
  | 'Uploaded SVG Plates';
export type LineWeight = 'Fine' | 'Medium';
export type TracingLineStyle = 'light-solid' | 'faint-dashed';

export interface SizePreset {
  id: SizePresetId;
  label: string;
  widthIn: number;
  heightIn: number;
  panelsPerSheetSide: 2 | 4;
  description: string;
}

export interface CoverImageAsset {
  filename: string;
  dataUrl: string;
  originalDataUrl: string;
  grayscale: boolean;
  width: number;
  height: number;
}

export interface PrintSpecs {
  presetId: SizePresetId;
  widthIn: number;
  heightIn: number;
  bleedIn: number;
  marginIn: number;
  panelsPerSheetSide: 2 | 4;
  coverTitle: string;
  coverSubtitle: string;
  editionString: string;
  coverImage?: CoverImageAsset;
  paperStyle: PaperStyle;
  cropMarks: boolean;
  centerFoldGuides: boolean;
  includeAnswerKey: boolean;
}

export interface BookletPage {
  id: string;
  pageIndex: number; // 0-indexed position in interior booklet sequence
  type: PageType;
  difficulty: DifficultyLevel;
  layout: PageLayout;
  vaultItemId?: string;
  theme?: string;
  inkStyle?: TracingLineStyle;
  customTitle?: string;
  // Additional game-specific fields
  calcudokuSize?: CalcudokuSize;
  crosswordSource?: CrosswordSource;
  crosswordPack?: CrosswordPack;
  lineWeight?: LineWeight;
  notePaperStyle?: PaperStyle; // undefined inherits booklet specs.paperStyle
}

/** Legacy grouped block shape supported for backward-compatible imports/APIs */
export interface GameBlock {
  id: string;
  gameType: GameType;
  pageCount: number; // 1 to 32
  difficulty: DifficultyLevel;
  puzzlesPerPage: PuzzlesPerPage;
  calcudokuSize: CalcudokuSize;
  crosswordSource: CrosswordSource;
  crosswordPack: CrosswordPack;
  lineArtTheme: LineArtTheme;
  lineWeight: LineWeight;
  tracingLineStyle: TracingLineStyle;
}

export interface CrosswordParsedData {
  title: string;
  author: string;
  copyright?: string;
  width: number;
  height: number;
  solutionGrid: string[][]; // '.' for black square, A-Z for letter
  acrossClues: Array<{ number: number; clue: string; answer: string }>;
  downClues: Array<{ number: number; clue: string; answer: string }>;
}

export interface PublicDomainIllustrationData {
  title: string;
  attribution: string;
  year: string;
  viewBoxSize: number; // normalized square viewBox, e.g. 100
  paths: string[]; // SVG path d strings
  imageDataUrl?: string; // normalized high-contrast grayscale PNG data URL for raster uploads
  imageWidth?: number;
  imageHeight?: number;
}

export interface VaultItem {
  id: string;
  filename: string;
  gameType: GameType;
  source: 'seeded' | 'uploaded';
  packOrTheme: string;
  format: 'puz' | 'json' | 'svg' | 'png' | 'jpg' | 'webp' | 'seed';
  sha256: string;
  addedAt: string;
  summary: string;
  crosswordData?: CrosswordParsedData;
  illustrationData?: PublicDomainIllustrationData;
  rawNotes?: string;
}

export interface UploadLogEntry {
  id: string;
  filename: string;
  status: 'accepted' | 'rejected';
  sha256: string;
  duplicateOf?: string;
  reason: string;
  timestamp: string;
}

// Puzzle Instance Models for Rendering (UI Preview + pdf-lib)
export interface SudokuPuzzleData {
  kind: 'sudoku';
  index: number;
  difficulty: DifficultyLevel;
  puzzle: number[][]; // 0 = empty
  solution: number[][];
}

export interface KakuroCell {
  type: 'black' | 'clue' | 'empty';
  downSum?: number;
  acrossSum?: number;
  solution?: number;
}

export interface KakuroPuzzleData {
  kind: 'kakuro';
  index: number;
  difficulty: DifficultyLevel;
  size: number;
  grid: KakuroCell[][];
}

export interface CalcudokuCage {
  id: number;
  target: number;
  op: '+' | '-' | '×' | '÷' | '';
  cells: Array<[number, number]>;
}

export interface CalcudokuPuzzleData {
  kind: 'calcudoku';
  index: number;
  difficulty: DifficultyLevel;
  size: number;
  cages: CalcudokuCage[];
  solution: number[][];
}

export interface CrosswordPuzzleData {
  kind: 'crossword';
  index: number;
  pack: string;
  sourceLabel: string;
  data: CrosswordParsedData;
}

export interface LineArtPuzzleData {
  kind: 'line-art';
  index: number;
  theme: LineArtTheme;
  lineWeight: LineWeight;
  tracingLineStyle: TracingLineStyle;
  title: string;
  attribution: string;
  viewBoxSize: number;
  paths: string[];
  imageDataUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
}

export type RenderedPuzzleItem =
  | SudokuPuzzleData
  | KakuroPuzzleData
  | CalcudokuPuzzleData
  | CrosswordPuzzleData
  | LineArtPuzzleData;

export type CompiledPageKind =
  | 'front-cover'
  | 'puzzle'
  | 'note-page'
  | 'answer-key'
  | 'dot-grid-filler'
  | 'back-cover';

export interface CompiledBookletPage {
  pageNumber: number; // 1-indexed physical booklet page
  kind: CompiledPageKind;
  sourcePageId?: string;
  pageType?: PageType;
  paperStyle?: PaperStyle;
  headerLabel?: string;
  puzzles?: RenderedPuzzleItem[];
  answerEntries?: Array<{
    puzzleNumber: number;
    label: string;
    puzzle: RenderedPuzzleItem;
  }>;
}

export interface ImpositionSpread {
  leftPage: CompiledBookletPage;
  rightPage: CompiledBookletPage;
  label: string;
}

export interface ImpositionSheet {
  sheetNumber: number;
  frontSpreads: ImpositionSpread[]; // 1 spread for 2-up, 2 spreads for 4-up
  backSpreads: ImpositionSpread[];
}

export interface SignatureStats {
  coverPages: number;
  puzzlePages: number;
  notePages: number;
  totalPuzzles: number;
  answerPages: number;
  backCoverPages: number;
  rawPages: number;
  paddedTotalPages: number;
  fillerPages: number;
  duplexSheets: number;
  panelsPerSheetSide: 2 | 4;
}

export interface BookletBuildManifest {
  schemaVersion: string;
  generator: string;
  generatedAt: string;
  generationSeed: number;
  targetEndpoint: string;
  printSpecs: PrintSpecs;
  signatureStats: SignatureStats;
  pages: Array<{
    pageIndex: number;
    bookletPageNumber: number;
    id: string;
    type: PageType;
    generationMode: 'procedural-on-the-fly' | 'vault-or-pack' | 'note-ruling';
    layout: PageLayout;
    settings: Record<string, string | number | undefined>;
  }>;
  vaultSources: Array<{
    id: string;
    filename: string;
    gameType: GameType;
    source: 'seeded' | 'uploaded';
    sha256: string;
  }>;
  impositionPlan: Array<{
    sheetNumber: number;
    front: Array<{ leftPage: number; rightPage: number }>;
    back: Array<{ leftPage: number; rightPage: number }>;
  }>;
}
