import { getMaxTankForLevel, normalizeLevel } from '../data/starterVocab';
import { MeaningItem } from '../types/vocab';

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c !== ''));
}

export async function decodeCsvFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  // If replacement characters appear, retry with Shift_JIS (common in Japanese Excel exports)
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('shift_jis', { fatal: false }).decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

export interface CsvParseResult {
  items: MeaningItem[];
  wordCount: number;
  skippedRows: number;
}

export function parseLeapCsv(csvText: string): CsvParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    throw new Error('CSVファイルが空です。');
  }

  // Locate header row matching expected columns
  let headerIdx = -1;
  let colIndex: Record<string, number> = {};

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const normalizedHeaders = rows[i].map((h) => h.toLowerCase().trim());
    if (
      normalizedHeaders.includes('number') &&
      normalizedHeaders.includes('word') &&
      normalizedHeaders.includes('order') &&
      normalizedHeaders.includes('meaning')
    ) {
      headerIdx = i;
      normalizedHeaders.forEach((h, idx) => {
        if (h) colIndex[h] = idx;
      });
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error(
      'ヘッダー行（number, word, order, level, meaning ...）が見つかりませんでした。一覧CSVを選択してください。'
    );
  }

  const items: MeaningItem[] = [];
  const seenIds = new Set<string>();
  const wordSet = new Set<string>();
  let skippedRows = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const numRaw = r[colIndex['number']] ?? '';
    const word = (r[colIndex['word']] ?? '').trim();
    const orderRaw = r[colIndex['order']] ?? '';
    const meaning = (r[colIndex['meaning']] ?? '').trim();

    const number = Number.parseInt(numRaw, 10);
    const order = Number.parseInt(orderRaw, 10);

    if (!Number.isFinite(number) || !Number.isFinite(order) || !word || !meaning) {
      skippedRows++;
      continue;
    }

    const id = `${number}_${order}`;
    if (seenIds.has(id)) {
      skippedRows++;
      continue;
    }
    seenIds.add(id);

    const level = normalizeLevel(order);
    const maxTank = getMaxTankForLevel(level);

    const tankRaw = colIndex['tank_count'] !== undefined ? r[colIndex['tank_count']] : '0';
    const parsedTank = Number.parseInt(tankRaw ?? '0', 10);
    const tankCount = Number.isFinite(parsedTank)
      ? Math.max(0, Math.min(maxTank, parsedTank))
      : 0;

    const masteredRaw =
      colIndex['is_mastered'] !== undefined
        ? (r[colIndex['is_mastered']] ?? '').toLowerCase()
        : '';
    const isMastered =
      masteredRaw === 'true' ||
      masteredRaw === '1' ||
      masteredRaw === 'yes' ||
      masteredRaw === '済' ||
      masteredRaw === '完了' ||
      tankCount >= maxTank;

    const finalTank = isMastered ? maxTank : tankCount;
    const wordId = `leap_${number}`;
    wordSet.add(wordId);

    items.push({
      id,
      wordId,
      number,
      word,
      order,
      level,
      meaning,
      max_tank: maxTank,
      tank_count: finalTank,
      is_mastered: isMastered,
      next_review_at: null,
      last_reviewed_at: null,
    });
  }

  if (items.length === 0) {
    throw new Error('有効な単語データが見つかりませんでした。');
  }

  return {
    items,
    wordCount: wordSet.size,
    skippedRows,
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportItemsToCsv(items: MeaningItem[]): string {
  const header = [
    'number',
    'word',
    'order',
    'level',
    'meaning',
    'max_tank',
    'miss_rule',
    'tank_count',
    'is_mastered',
  ].join(',');

  const lines = items.map((item) => {
    const missRule =
      item.level === 'NORMAL' ? '0にリセット' : '-1（0未満にならない）';
    return [
      escapeCsvCell(item.number),
      escapeCsvCell(item.word),
      escapeCsvCell(item.order),
      escapeCsvCell(item.level),
      escapeCsvCell(item.meaning),
      escapeCsvCell(item.max_tank),
      escapeCsvCell(missRule),
      escapeCsvCell(item.tank_count),
      escapeCsvCell(item.is_mastered),
    ].join(',');
  });

  return '\uFEFF' + [header, ...lines].join('\r\n');
}
