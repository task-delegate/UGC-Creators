import {
  EMPTY_ROW_VALUES,
  SHEET_COLUMNS,
  SheetRow,
  SpreadsheetInfo,
} from '../types/sheet';
import { rowValuesToArray } from './googleSheetsApi';

export const APPS_SCRIPT_CODE = `const COLUMNS = [
  'Timestamp', 'NAME', 'CONTACT', 'ADDRESS', 'INSTAGRAM HANDLE',
  'EMAIL ID', 'COLLAB TYPE/ PAY', 'PRODUCT', 'Color Name',
  'SIZE', 'CONFIRMATION MAIL RECEVIED', 'Tracking details'
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheets = ss.getSheets();
    const requestedTab = (e && e.parameter && e.parameter.tab) || '';
    const sheet = requestedTab ? ss.getSheetByName(requestedTab) : sheets[0];
    if (!sheet) return jsonResponse({ error: 'Tab not found' });

    const lastRow = sheet.getLastRow();
    const values = lastRow > 0
      ? sheet.getRange(1, 1, lastRow, 12).getDisplayValues()
      : [];

    return jsonResponse({
      spreadsheetId: ss.getId(),
      title: ss.getName(),
      activeTab: sheet.getName(),
      tabs: sheets.map(function(s, idx) {
        return { sheetId: s.getSheetId(), title: s.getName(), index: idx };
      }),
      values: values
    });
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = payload.tab ? ss.getSheetByName(payload.tab) : ss.getSheets()[0];
    if (!sheet) return jsonResponse({ error: 'Tab not found' });

    if (payload.action === 'initHeaders') {
      sheet.getRange(1, 1, 1, 12).setValues([COLUMNS]);
      return jsonResponse({ ok: true });
    }

    if (payload.action === 'sync') {
      if (Array.isArray(payload.updates)) {
        payload.updates.forEach(function(item) {
          sheet.getRange(item.rowNumber, 1, 1, 12).setValues([item.values]);
        });
      }
      if (Array.isArray(payload.appends) && payload.appends.length > 0) {
        const startRow = Math.max(2, sheet.getLastRow() + 1);
        sheet.getRange(startRow, 1, payload.appends.length, 12).setValues(payload.appends);
      }
      return jsonResponse({ ok: true });
    }

    if (payload.action === 'deleteRows') {
      const sorted = (payload.rowNumbers || []).slice().sort(function(a, b) { return b - a; });
      sorted.forEach(function(r) {
        if (r >= 2) sheet.deleteRow(r);
      });
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  }
}`;

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec/.test(
    trimmed
  );
}

interface AppsScriptGetResponse {
  spreadsheetId: string;
  title: string;
  activeTab: string;
  tabs: Array<{ sheetId: number; title: string; index: number }>;
  values: string[][];
  error?: string;
}

export async function fetchAppsScriptSheet(
  webAppUrl: string,
  tabTitle?: string
): Promise<{
  info: SpreadsheetInfo;
  activeTab: string;
  hasHeaders: boolean;
  rows: SheetRow[];
}> {
  const separator = webAppUrl.includes('?') ? '&' : '?';
  const url = tabTitle
    ? `${webAppUrl}${separator}tab=${encodeURIComponent(tabTitle)}`
    : webAppUrl;

  const res = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(`Apps Script request failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as AppsScriptGetResponse;
  if (data.error) {
    throw new Error(data.error);
  }

  const allValues = data.values || [];
  const firstRow = allValues[0] || [];
  const hasHeaders = firstRow.some((cell) => String(cell ?? '').trim() !== '');
  const dataRows = allValues.slice(1);

  const parsedRows: SheetRow[] = [];
  dataRows.forEach((rawRow, idx) => {
    const sheetRowNumber = idx + 2;
    const values = EMPTY_ROW_VALUES();
    SHEET_COLUMNS.forEach((col, colIdx) => {
      values[col.key] = String(rawRow[colIdx] ?? '');
    });
    const hasAny = Object.values(values).some((v) => v.trim() !== '');
    if (hasAny) {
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
    info: {
      spreadsheetId: data.spreadsheetId,
      title: data.title || 'Google Sheet',
      tabs: data.tabs || [],
    },
    activeTab: data.activeTab || (data.tabs?.[0]?.title ?? 'Sheet1'),
    hasHeaders,
    rows: parsedRows,
  };
}

async function postToAppsScript(
  webAppUrl: string,
  payload: Record<string, unknown>
): Promise<void> {
  const res = await fetch(webAppUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Apps Script sync failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
}

export async function appsScriptInitHeaders(
  webAppUrl: string,
  tabTitle: string
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'initHeaders',
    tab: tabTitle,
  });
}

export async function appsScriptSyncBatch(
  webAppUrl: string,
  tabTitle: string,
  updatedRows: SheetRow[],
  newRows: SheetRow[]
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'sync',
    tab: tabTitle,
    updates: updatedRows
      .filter((r) => r.sheetRowNumber !== null)
      .map((r) => ({
        rowNumber: r.sheetRowNumber,
        values: rowValuesToArray(r.values),
      })),
    appends: newRows.map((r) => rowValuesToArray(r.values)),
  });
}

export async function appsScriptDeleteRows(
  webAppUrl: string,
  tabTitle: string,
  rowNumbers: number[]
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'deleteRows',
    tab: tabTitle,
    rowNumbers,
  });
}
