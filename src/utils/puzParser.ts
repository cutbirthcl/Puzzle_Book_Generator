import { CrosswordParsedData, PublicDomainIllustrationData, VaultItem } from '../types/booklet';
import { sha256HexFromBytes } from './hash';
import { normalizeLineArtRasterFile } from './imageProcessor';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
const RASTER_EXT_RE = /\.(png|jpe?g|webp)$/i;

function readNullTerminatedStrings(
  bytes: Uint8Array,
  startOffset: number,
  count: number
): string[] {
  const decoder = new TextDecoder('iso-8859-1');
  const results: string[] = [];
  let offset = startOffset;

  for (let i = 0; i < count && offset < bytes.length; i++) {
    let end = offset;
    while (end < bytes.length && bytes[end] !== 0) {
      end++;
    }
    results.push(decoder.decode(bytes.slice(offset, end)).trim());
    offset = end + 1;
  }

  return results;
}

/**
 * Parses an Across Lite binary .puz file into a structured CrosswordParsedData.
 */
export function parsePuzBinary(
  bytes: Uint8Array,
  fallbackFilename: string
): CrosswordParsedData {
  if (bytes.length < 52) {
    throw new Error('File is too small to be a valid .puz crossword.');
  }

  const magic = new TextDecoder('ascii').decode(bytes.slice(2, 13));
  if (magic !== 'ACROSS&DOWN') {
    throw new Error('Missing ACROSS&DOWN header signature.');
  }

  const width = bytes[0x2c];
  const height = bytes[0x2d];
  const clueCount = bytes[0x2e] | (bytes[0x2f] << 8);

  if (!width || !height || width > 25 || height > 25) {
    throw new Error(`Invalid crossword grid dimensions (${width}x${height}).`);
  }

  const gridSize = width * height;
  const solutionOffset = 0x34;
  const stringsOffset = solutionOffset + gridSize * 2;

  if (stringsOffset > bytes.length) {
    throw new Error('Truncated .puz payload.');
  }

  const decoder = new TextDecoder('iso-8859-1');
  const solutionFlat = decoder.decode(
    bytes.slice(solutionOffset, solutionOffset + gridSize)
  );

  const solutionGrid: string[][] = [];
  for (let r = 0; r < height; r++) {
    const row: string[] = [];
    for (let c = 0; c < width; c++) {
      const ch = solutionFlat[r * width + c] ?? '.';
      row.push(ch === '.' || ch === ':' ? '.' : ch.toUpperCase());
    }
    solutionGrid.push(row);
  }

  const strings = readNullTerminatedStrings(bytes, stringsOffset, 3 + clueCount);
  const title = strings[0] || fallbackFilename.replace(/\.puz$/i, '');
  const author = strings[1] || 'Independent Constructor';
  const copyright = strings[2] || '';
  const rawClues = strings.slice(3);

  const acrossClues: Array<{ number: number; clue: string; answer: string }> = [];
  const downClues: Array<{ number: number; clue: string; answer: string }> = [];

  let clueCursor = 0;
  let cellNum = 1;

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (solutionGrid[r][c] === '.') continue;

      const startsAcross =
        (c === 0 || solutionGrid[r][c - 1] === '.') &&
        c + 1 < width &&
        solutionGrid[r][c + 1] !== '.';
      const startsDown =
        (r === 0 || solutionGrid[r - 1][c] === '.') &&
        r + 1 < height &&
        solutionGrid[r + 1][c] !== '.';

      if (startsAcross || startsDown) {
        if (startsAcross) {
          let ans = '';
          let cc = c;
          while (cc < width && solutionGrid[r][cc] !== '.') {
            ans += solutionGrid[r][cc];
            cc++;
          }
          acrossClues.push({
            number: cellNum,
            clue: rawClues[clueCursor] || `Across ${cellNum}`,
            answer: ans,
          });
          clueCursor++;
        }
        if (startsDown) {
          let ans = '';
          let rr = r;
          while (rr < height && solutionGrid[rr][c] !== '.') {
            ans += solutionGrid[rr][c];
            rr++;
          }
          downClues.push({
            number: cellNum,
            clue: rawClues[clueCursor] || `Down ${cellNum}`,
            answer: ans,
          });
          clueCursor++;
        }
        cellNum++;
      }
    }
  }

  return {
    title,
    author,
    copyright,
    width,
    height,
    solutionGrid,
    acrossClues,
    downClues,
  };
}

const KNOWN_SVG_ENTITIES: Record<string, string> = {
  ns_svg: 'http://www.w3.org/2000/svg',
  ns_xlink: 'http://www.w3.org/1999/xlink',
  ns_ai: 'http://ns.adobe.com/AdobeIllustrator/10.0/',
  ns_graphs: 'http://ns.adobe.com/Graphs/1.0/',
  ns_vars: 'http://ns.adobe.com/Variables/1.0/',
  ns_imrep: 'http://ns.adobe.com/ImageReplacement/1.0/',
  ns_sfw: 'http://ns.adobe.com/SaveForWeb/1.0/',
  ns_custom: 'http://ns.adobe.com/GenericCustomNamespace/1.0/',
  ns_flows: 'http://ns.adobe.com/Flows/1.0/',
};
const STD_XML_ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

function sanitizeSvgMarkup(svgText: string): string {
  let cleaned = svgText.replace(/^\uFEFF/, '').trim();
  for (const [name, val] of Object.entries(KNOWN_SVG_ENTITIES)) {
    cleaned = cleaned.replace(new RegExp(`&${name};`, 'g'), val);
  }
  cleaned = cleaned
    .replace(/<!DOCTYPE\b[^>]*?\[[\s\S]*?\]\s*>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<!ELEMENT[\s\S]*?>/gi, '')
    .replace(/<!ATTLIST[\s\S]*?>/gi, '')
    .replace(/<!NOTATION[\s\S]*?>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '');

  cleaned = cleaned.replace(
    /&([A-Za-z_][A-Za-z0-9._-]*|#[0-9]+|#x[0-9A-Fa-f]+);/g,
    (full, name: string) => {
      if (STD_XML_ENTITIES.has(name) || name.startsWith('#')) return full;
      return '';
    }
  );
  return cleaned.trim();
}

function parseSvgNumber(raw: string | null, fallback = 0): number {
  if (!raw) return fallback;
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function shapeElementToPath(el: Element): string | null {
  const tag = el.tagName.split(':').pop()?.toLowerCase() ?? '';
  if (tag === 'path') {
    const d = el.getAttribute('d')?.trim();
    return d || null;
  }
  if (tag === 'line') {
    const x1 = parseSvgNumber(el.getAttribute('x1'));
    const y1 = parseSvgNumber(el.getAttribute('y1'));
    const x2 = parseSvgNumber(el.getAttribute('x2'));
    const y2 = parseSvgNumber(el.getAttribute('y2'));
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  if (tag === 'rect') {
    const x = parseSvgNumber(el.getAttribute('x'));
    const y = parseSvgNumber(el.getAttribute('y'));
    const w = parseSvgNumber(el.getAttribute('width'));
    const h = parseSvgNumber(el.getAttribute('height'));
    if (w <= 0 || h <= 0) return null;
    return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  }
  if (tag === 'circle') {
    const cx = parseSvgNumber(el.getAttribute('cx'));
    const cy = parseSvgNumber(el.getAttribute('cy'));
    const r = parseSvgNumber(el.getAttribute('r'));
    if (r <= 0) return null;
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
  }
  if (tag === 'ellipse') {
    const cx = parseSvgNumber(el.getAttribute('cx'));
    const cy = parseSvgNumber(el.getAttribute('cy'));
    const rx = parseSvgNumber(el.getAttribute('rx'));
    const ry = parseSvgNumber(el.getAttribute('ry'));
    if (rx <= 0 || ry <= 0) return null;
    return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
  }
  if (tag === 'polygon' || tag === 'polyline') {
    const ptsRaw = el.getAttribute('points') ?? '';
    const nums = ptsRaw.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g);
    if (!nums || nums.length < 4) return null;
    const cmds = [`M ${nums[0]} ${nums[1]}`];
    for (let i = 2; i < nums.length - 1; i += 2) {
      cmds.push(`L ${nums[i]} ${nums[i + 1]}`);
    }
    if (tag === 'polygon') cmds.push('Z');
    return cmds.join(' ');
  }
  return null;
}

function parseSvgIllustration(
  svgText: string,
  filename: string
): PublicDomainIllustrationData {
  const sanitized = sanitizeSvgMarkup(svgText);
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl || doc.querySelector('parsererror')) {
    throw new Error('Invalid SVG document.');
  }

  const viewBoxAttr = svgEl.getAttribute('viewBox');
  let vbSize = 100;
  if (viewBoxAttr) {
    const parts = viewBoxAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      vbSize = Math.max(parts[2], parts[3]);
    }
  } else {
    const wAttr = parseSvgNumber(svgEl.getAttribute('width'));
    const hAttr = parseSvgNumber(svgEl.getAttribute('height'));
    if (wAttr > 0 && hAttr > 0) {
      vbSize = Math.max(wAttr, hAttr);
    }
  }

  const paths: string[] = [];
  svgEl.querySelectorAll('path, line, rect, circle, ellipse, polygon, polyline').forEach((el) => {
    const d = shapeElementToPath(el);
    if (d) paths.push(d);
  });

  if (paths.length === 0) {
    throw new Error('SVG contains no vector strokes or shapes for tracing.');
  }

  return {
    title: filename.replace(/\.svg$/i, '').replace(/[_-]+/g, ' '),
    attribution: 'Custom Public Domain SVG Upload',
    year: 'Uploaded',
    viewBoxSize: vbSize,
    paths,
  };
}

export async function parseUploadedPuzzleFile(file: File): Promise<{
  item: Omit<VaultItem, 'id' | 'addedAt'>;
  sha256: string;
}> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Uploaded file exceeds 50 MB limit.');
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const sha256 = await sha256HexFromBytes(bytes);
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.puz')) {
    const parsed = parsePuzBinary(bytes, file.name);
    return {
      sha256,
      item: {
        filename: file.name,
        gameType: 'crossword',
        source: 'uploaded',
        packOrTheme: 'Custom Upload',
        format: 'puz',
        sha256,
        summary: `${parsed.width}×${parsed.height} crossword · ${parsed.acrossClues.length + parsed.downClues.length} clues · ${parsed.title}`,
        crosswordData: parsed,
      },
    };
  }

  if (RASTER_EXT_RE.test(lower)) {
    const normalized = await normalizeLineArtRasterFile(file, 1800);
    const extMatch = lower.match(/\.(png|jpe?g|webp)$/);
    const rawExt = extMatch ? extMatch[1] : 'png';
    const fmt = (rawExt === 'jpeg' ? 'jpg' : rawExt) as 'png' | 'jpg' | 'webp';
    const cleanTitle = file.name.replace(RASTER_EXT_RE, '').replace(/[_-]+/g, ' ').trim() || 'Uploaded Line Art';
    const ill: PublicDomainIllustrationData = {
      title: cleanTitle,
      attribution: `Custom ${fmt.toUpperCase()} Tracing Image`,
      year: 'Uploaded',
      viewBoxSize: Math.max(normalized.width, normalized.height),
      paths: [],
      imageDataUrl: normalized.dataUrl,
      imageWidth: normalized.width,
      imageHeight: normalized.height,
    };
    return {
      sha256,
      item: {
        filename: file.name,
        gameType: 'line-art',
        source: 'uploaded',
        packOrTheme: 'Uploaded SVG Plates',
        format: fmt,
        sha256,
        summary: `${fmt.toUpperCase()} tracing plate · ${normalized.width}×${normalized.height}px · ${cleanTitle}`,
        illustrationData: ill,
      },
    };
  }

  const text = new TextDecoder('utf-8').decode(bytes).trim();

  if (lower.endsWith('.svg')) {
    const ill = parseSvgIllustration(text, file.name);
    return {
      sha256,
      item: {
        filename: file.name,
        gameType: 'line-art',
        source: 'uploaded',
        packOrTheme: 'Uploaded SVG Plates',
        format: 'svg',
        sha256,
        summary: `SVG tracing plate · ${ill.paths.length} vector paths · ${ill.title}`,
        illustrationData: ill,
      },
    };
  }

  if (lower.endsWith('.json')) {
    const json = JSON.parse(text) as Record<string, unknown>;
    if (Array.isArray(json.solutionGrid) && Array.isArray(json.acrossClues)) {
      const cw = json as unknown as CrosswordParsedData;
      return {
        sha256,
        item: {
          filename: file.name,
          gameType: 'crossword',
          source: 'uploaded',
          packOrTheme: String(json.pack || 'Custom Upload'),
          format: 'json',
          sha256,
          summary: `${cw.width}×${cw.height} JSON crossword · ${cw.title || file.name}`,
          crosswordData: cw,
        },
      };
    }

    throw new Error(
      'JSON puzzle must include solutionGrid and acrossClues for a crossword.'
    );
  }

  throw new Error(
    'Unsupported file type. Upload .puz or .json crosswords, or .svg / .png / .jpg / .webp tracing plates.'
  );
}
