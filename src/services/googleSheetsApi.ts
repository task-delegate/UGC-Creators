import {
  ColumnKey,
  EMPTY_ROW_VALUES,
  SHEET_COLUMNS,
  SheetRow,
  SpreadsheetInfo,
} from '../types/sheet';

export class AuthExpiredError extends Error {
  constructor(message = 'Google session expired. Please sign in again.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function formatTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export function parseTimestampMonthYear(ts: string): { month: number; year: number } | null {
  const trimmed = ts.trim();
  if (!trimmed) return null;

  // Handle YYYY-MM-DD or YYYY/MM/DD
  const isoLike = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoLike) {
    const year = Number(isoLike[1]);
    const month = Number(isoLike[2]);
    if (year >= 1990 && year <= 2100 && month >= 1 && month <= 12) {
      return { month, year };
    }
  }

  // Handle DD/MM/YYYY or MM/DD/YYYY (Google Sheets regional formats)
  const slashMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (year >= 1990 && year <= 2100) {
      // If first > 12 it must be DD/MM/YYYY, otherwise assume MM/DD/YYYY (Google Sheets default)
      const month = first > 12 ? second : first;
      if (month >= 1 && month <= 12) {
        return { month, year };
      }
    }
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  }

  return null;
}

function escapeSheetTitle(tabTitle: string): string {
  return `'${tabTitle.replace(/'/g, "''")}'`;
}

async function sheetsFetch<T>(
  url: string,
  token: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new AuthExpiredError();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      data?.error?.message || `Google Sheets API error (HTTP ${res.status})`;
    throw new SheetsApiError(apiMessage, res.status);
  }

  return data as T;
}

interface RawSpreadsheetMetaResponse {
  spreadsheetId: string;
  properties: { title: string };
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      index: number;
    };
  }>;
}

export async function fetchSpreadsheetMetadata(
  token: string,
  spreadsheetId: string
): Promise<SpreadsheetInfo> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title,index))`;

  const meta = await sheetsFetch<RawSpreadsheetMetaResponse>(url, token);

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties?.title || 'Untitled Spreadsheet',
    tabs: (meta.sheets || []).map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      index: s.properties.index,
    })),
  };
}

export async function createCollabSpreadsheet(
  token: string,
  title: string
): Promise<SpreadsheetInfo> {
  const tabTitle = 'Collab Tracker';
  const created = await sheetsFetch<RawSpreadsheetMetaResponse>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: title.trim() || 'Collab & Apparel Tracker' },
        sheets: [
          {
            properties: {
              title: tabTitle,
              gridProperties: {
                frozenRowCount: 1,
                columnCount: 12,
                rowCount: 1000,
              },
            },
          },
        ],
      }),
    }
  );

  await initializeSheetHeaders(token, created.spreadsheetId, tabTitle);

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties.title,
    tabs: created.sheets.map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      index: s.properties.index,
    })),
  };
}

export async function initializeSheetHeaders(
  token: string,
  spreadsheetId: string,
  tabTitle: string
): Promise<void> {
  const range = `${escapeSheetTitle(tabTitle)}!A1:L1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(url, token, {
    method: 'PUT',
    body: JSON.stringify({
      range,
      majorDimension: 'ROWS',
      values: [SHEET_COLUMNS.map((c) => c.label)],
    }),
  });
}

interface RawValuesResponse {
  range: string;
  values?: string[][];
}

export interface FetchedSheetData {
  hasHeaders: boolean;
  headerRow: string[];
  rows: SheetRow[];
}

export async function fetchSheetValues(
  token: string,
  spreadsheetId: string,
  tabTitle: string
): Promise<FetchedSheetData> {
  const range = `${escapeSheetTitle(tabTitle)}!A1:L2000`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;

  const response = await sheetsFetch<RawValuesResponse>(url, token);
  const allValues = response.values || [];

  if (allValues.length === 0) {
    return {
      hasHeaders: false,
      headerRow: [],
      rows: [],
    };
  }

  const firstRow = allValues[0] || [];
  const firstRowNonEmpty = firstRow.some((cell) => String(cell ?? '').trim() !== '');
  // Treat Row 1 as header if it has content (standard spreadsheet table structure)
  const dataRows = allValues.slice(1);

  const parsedRows: SheetRow[] = [];
  dataRows.forEach((rawRow, idx) => {
    const sheetRowNumber = idx + 2; // Row 1 is headers, data starts at Row 2
    const values = EMPTY_ROW_VALUES();
    SHEET_COLUMNS.forEach((col, colIdx) => {
      values[col.key] = String(rawRow[colIdx] ?? '');
    });

    // Include row if it has at least one cell or keep exact sheet row mapping
    const hasAnyValue = Object.values(values).some((v) => v.trim() !== '');
    if (hasAnyValue) {
      parsedRows.push({
        clientId: `row-${sheetRowNumber}`,
        sheetRowNumber,
        values: { ...values },
        remoteValues: { ...values },
        isNew: false,
      });
    }
  });

  return {
    hasHeaders: firstRowNonEmpty,
    headerRow: firstRow.map((c) => String(c ?? '')),
    rows: parsedRows,
  };
}

export function rowValuesToArray(values: Record<ColumnKey, string>): string[] {
  return SHEET_COLUMNS.map((col) => values[col.key] ?? '');
}

export async function syncBatchChangesToSheet(
  token: string,
  spreadsheetId: string,
  tabTitle: string,
  updatedRows: SheetRow[],
  newRows: SheetRow[]
): Promise<void> {
  const escapedTab = escapeSheetTitle(tabTitle);

  // 1. Update existing rows in a single batchUpdate call
  if (updatedRows.length > 0) {
    const data = updatedRows
      .filter((r) => r.sheetRowNumber !== null)
      .map((r) => ({
        range: `${escapedTab}!A${r.sheetRowNumber}:L${r.sheetRowNumber}`,
        majorDimension: 'ROWS',
        values: [rowValuesToArray(r.values)],
      }));

    if (data.length > 0) {
      await sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values:batchUpdate`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data,
          }),
        }
      );
    }
  }

  // 2. Append new rows
  if (newRows.length > 0) {
    const appendRange = `${escapedTab}!A1:L1`;
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(
        appendRange
      )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          range: appendRange,
          majorDimension: 'ROWS',
          values: newRows.map((r) => rowValuesToArray(r.values)),
        }),
      }
    );
  }
}

export async function deleteSheetRows(
  token: string,
  spreadsheetId: string,
  sheetId: number,
  sheetRowNumbers: number[]
): Promise<void> {
  const sortedDescending = [...sheetRowNumbers]
    .filter((n) => n >= 2)
    .sort((a, b) => b - a);

  if (sortedDescending.length === 0) return;

  const requests = sortedDescending.map((rowNumber) => ({
    deleteDimension: {
      range: {
        sheetId,
        dimension: 'ROWS',
        startIndex: rowNumber - 1,
        endIndex: rowNumber,
      },
    },
  }));

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    }
  );
}
