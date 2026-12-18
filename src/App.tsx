import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Search,
  RefreshCw,
  Plus,
  UploadCloud,
  RotateCcw,
  LogOut,
  ExternalLink,
  FolderSync,
  Download,
  X,
  Columns3,
  Eye,
  Trash2,
} from 'lucide-react';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  AuthExpiredError,
  createCollabSpreadsheet,
  deleteSheetRows,
  detectSheetDateOrder,
  fetchSheetValues,
  fetchSpreadsheetMetadata,
  formatTimestamp,
  initializeSheetHeaders,
  parseTimestampMonthYear,
  syncBatchChangesToSheet,
} from './services/googleSheetsApi';
import {
  appsScriptDeleteRows,
  appsScriptInitHeaders,
  appsScriptSyncBatch,
  fetchAppsScriptSheet,
} from './services/appsScriptApi';
import {
  ColumnKey,
  EMPTY_ROW_VALUES,
  SHEET_COLUMNS,
  SheetRow,
  SpreadsheetInfo,
  getRowChangedKeys,
  isRowDirty,
} from './types/sheet';
import { PRODUCT_GROUPS } from './data/productCatalog';
import { SignedOutLanding } from './components/SignedOutLanding';
import {
  RecentSheetEntry,
  SpreadsheetConnectPanel,
} from './components/SpreadsheetConnectPanel';
import { SpreadsheetGrid } from './components/SpreadsheetGrid';
import {
  ConfirmActionModal,
  ConfirmDialogDetail,
} from './components/ConfirmActionModal';
import { TrackingPreviewModal } from './components/TrackingPreviewModal';

const RECENT_SHEETS_STORAGE_KEY = 'collabsheet_recent_v1';
const ACTIVE_SHEET_STORAGE_KEY = 'collabsheet_active_id_v1';
const APPS_SCRIPT_URL_STORAGE_KEY = 'collabsheet_apps_script_url_v1';
const HIDDEN_COLUMNS_STORAGE_KEY = 'collabsheet_hidden_cols_v1';

const MONTH_OPTIONS = [
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

type PendingModalAction =
  | { kind: 'sync_changes' }
  | { kind: 'delete_rows'; rowIds: string[] }
  | { kind: 'create_sheet'; title: string }
  | { kind: 'init_headers' }
  | { kind: 'discard_changes' };

function loadRecentSheets(): RecentSheetEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_SHEETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecentSheet(info: SpreadsheetInfo): RecentSheetEntry[] {
  const existing = loadRecentSheets().filter(
    (item) => item.spreadsheetId !== info.spreadsheetId
  );
  const updated: RecentSheetEntry[] = [
    {
      spreadsheetId: info.spreadsheetId,
      title: info.title,
      lastOpenedAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, 6);
  try {
    localStorage.setItem(RECENT_SHEETS_STORAGE_KEY, JSON.stringify(updated));
    localStorage.setItem(ACTIVE_SHEET_STORAGE_KEY, info.spreadsheetId);
  } catch {
    // Ignore storage quota issues
  }
  return updated;
}

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [appsScriptUrl, setAppsScriptUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(APPS_SCRIPT_URL_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [isConnectingAppsScript, setIsConnectingAppsScript] = useState(false);
  const [appsScriptError, setAppsScriptError] = useState<string | null>(null);

  const [recentSheets, setRecentSheets] = useState<RecentSheetEntry[]>(() =>
    loadRecentSheets()
  );
  const [spreadsheetInfo, setSpreadsheetInfo] = useState<SpreadsheetInfo | null>(
    null
  );
  const [activeTabTitle, setActiveTabTitle] = useState<string>('');
  const [showConnectSwitcher, setShowConnectSwitcher] = useState(false);

  const [rows, setRows] = useState<SheetRow[]>([]);
  const [hasHeaders, setHasHeaders] = useState(true);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isSyncingPull, setIsSyncingPull] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);

  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [recentlySyncedRowIds, setRecentlySyncedRowIds] = useState<Set<string>>(
    new Set()
  );

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [confirmationFilter, setConfirmationFilter] = useState('all');

  // Column visibility, fit trigger & centered link preview
  const [hiddenColumns, setHiddenColumns] = useState<Set<ColumnKey>>(() => {
    try {
      const raw = localStorage.getItem(HIDDEN_COLUMNS_STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set();
      const validKeys = new Set(SHEET_COLUMNS.map((c) => c.key));
      const filtered = parsed.filter((k): k is ColumnKey => validKeys.has(k));
      if (filtered.length >= SHEET_COLUMNS.length) return new Set();
      return new Set(filtered);
    } catch {
      return new Set();
    }
  });
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [fitColumnsTrigger, setFitColumnsTrigger] = useState(0);
  const [trackingPreviewUrl, setTrackingPreviewUrl] = useState<string | null>(
    null
  );

  // Confirmation modal
  const [modalAction, setModalAction] = useState<PendingModalAction | null>(null);
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);

  const rowsRef = useRef<SheetRow[]>(rows);
  rowsRef.current = rows;
  const hasAttemptedAutoConnectRef = useRef(false);
  const columnsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        HIDDEN_COLUMNS_STORAGE_KEY,
        JSON.stringify(Array.from(hiddenColumns))
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [hiddenColumns]);

  useEffect(() => {
    if (!showColumnsMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(e.target as Node)
      ) {
        setShowColumnsMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [showColumnsMenu]);

  const handleAuthExpired = useCallback(() => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice('Your Google Sheets session expired. Please sign in again.');
  }, []);

  const mergeRemoteRows = useCallback(
    (fetchedRows: SheetRow[], isBackgroundPoll: boolean) => {
      const changedFromRemoteIds = new Set<string>();

      setRows((prevRows) => {
        const prevBySheetRow = new Map<number, SheetRow>();
        prevRows.forEach((r) => {
          if (r.sheetRowNumber !== null) {
            prevBySheetRow.set(r.sheetRowNumber, r);
          }
        });

        const mergedRemoteRows: SheetRow[] = fetchedRows.map((remoteRow) => {
          const existing =
            remoteRow.sheetRowNumber !== null
              ? prevBySheetRow.get(remoteRow.sheetRowNumber)
              : undefined;

          if (!existing) {
            if (isBackgroundPoll) {
              changedFromRemoteIds.add(remoteRow.clientId);
            }
            return remoteRow;
          }

          const mergedValues = { ...existing.values };
          let rowUpdatedFromRemote = false;

          SHEET_COLUMNS.forEach((col) => {
            const key = col.key;
            const hadLocalEdit =
              existing.values[key] !== existing.remoteValues[key];
            const remoteChanged =
              remoteRow.values[key] !== existing.remoteValues[key];

            if (!hadLocalEdit) {
              mergedValues[key] = remoteRow.values[key];
              if (remoteChanged && isBackgroundPoll) {
                rowUpdatedFromRemote = true;
              }
            }
          });

          if (rowUpdatedFromRemote) {
            changedFromRemoteIds.add(existing.clientId);
          }

          return {
            clientId: existing.clientId,
            sheetRowNumber: remoteRow.sheetRowNumber,
            values: mergedValues,
            remoteValues: { ...remoteRow.values },
            isNew: false,
          };
        });

        const localNewRows = prevRows.filter((r) => r.isNew);
        return [...mergedRemoteRows, ...localNewRows];
      });

      if (changedFromRemoteIds.size > 0) {
        setRecentlySyncedRowIds(changedFromRemoteIds);
        setTimeout(() => {
          setRecentlySyncedRowIds(new Set());
        }, 1800);
      }

      setLastSyncedAt(new Date());
    },
    []
  );

  const loadTabData = useCallback(
    async (
      accessToken: string | null,
      spreadsheetId: string,
      tabTitle: string,
      isBackgroundPoll = false,
      scriptUrlOverride?: string | null
    ) => {
      const activeScriptUrl =
        scriptUrlOverride !== undefined ? scriptUrlOverride : appsScriptUrl;

      if (isBackgroundPoll) {
        setIsSyncingPull(true);
      } else {
        setIsLoadingSheet(true);
      }
      setSheetError(null);

      try {
        if (activeScriptUrl && !accessToken) {
          const fetched = await fetchAppsScriptSheet(activeScriptUrl, tabTitle);
          setHasHeaders(fetched.hasHeaders);
          mergeRemoteRows(fetched.rows, isBackgroundPoll);
        } else if (accessToken) {
          const fetched = await fetchSheetValues(accessToken, spreadsheetId, tabTitle);
          setHasHeaders(fetched.hasHeaders);
          mergeRemoteRows(fetched.rows, isBackgroundPoll);
        } else {
          handleAuthExpired();
        }
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          handleAuthExpired();
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : 'Failed to load data from Google Sheets.';
          setSheetError(msg);
        }
      } finally {
        setIsLoadingSheet(false);
        setIsSyncingPull(false);
      }
    },
    [appsScriptUrl, handleAuthExpired, mergeRemoteRows]
  );

  const connectToSpreadsheet = useCallback(
    async (spreadsheetId: string, explicitToken?: string) => {
      const activeToken = explicitToken || token || (await getAccessToken());
      if (!activeToken) {
        handleAuthExpired();
        return;
      }

      setIsLoadingSheet(true);
      setSheetError(null);

      try {
        const meta = await fetchSpreadsheetMetadata(activeToken, spreadsheetId);
        if (meta.tabs.length === 0) {
          throw new Error('This spreadsheet has no tabs.');
        }
        const firstTab = meta.tabs[0].title;
        setSpreadsheetInfo(meta);
        setActiveTabTitle(firstTab);
        setShowConnectSwitcher(false);
        setRows([]);
        setSelectedRowIds(new Set());
        setRecentSheets(saveRecentSheet(meta));
        await loadTabData(activeToken, meta.spreadsheetId, firstTab, false);
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          handleAuthExpired();
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : 'Unable to open that Google Sheet. Check the URL and permissions.';
          setSheetError(msg);
          setIsLoadingSheet(false);
        }
      }
    },
    [token, handleAuthExpired, loadTabData]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const connectToAppsScript = useCallback(async (webAppUrl: string) => {
    setIsConnectingAppsScript(true);
    setAppsScriptError(null);
    setSheetError(null);
    try {
      const fetched = await fetchAppsScriptSheet(webAppUrl);
      try {
        localStorage.setItem(APPS_SCRIPT_URL_STORAGE_KEY, webAppUrl);
      } catch {
        // Ignore storage errors
      }
      setAppsScriptUrl(webAppUrl);
      setSpreadsheetInfo(fetched.info);
      setActiveTabTitle(fetched.activeTab);
      setHasHeaders(fetched.hasHeaders);
      setRows(fetched.rows);
      setSelectedRowIds(new Set());
      setShowConnectSwitcher(false);
      setLastSyncedAt(new Date());
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not connect to Apps Script Web App URL. Check that access is set to "Anyone".';
      setAppsScriptError(msg);
    } finally {
      setIsConnectingAppsScript(false);
    }
  }, []);

  // Auto-connect saved Apps Script URL on startup (OAuth users choose/create on Connect Your Google Sheet)
  useEffect(() => {
    if (
      !spreadsheetInfo &&
      !showConnectSwitcher &&
      !hasAttemptedAutoConnectRef.current &&
      appsScriptUrl &&
      !token
    ) {
      hasAttemptedAutoConnectRef.current = true;
      connectToAppsScript(appsScriptUrl);
    }
  }, [
    token,
    appsScriptUrl,
    spreadsheetInfo,
    showConnectSwitcher,
    connectToAppsScript,
  ]);

  // Real-time two-way background polling from Google Sheets (every 5s)
  useEffect(() => {
    const hasConnection = Boolean(token || appsScriptUrl);
    if (
      !hasConnection ||
      !spreadsheetInfo ||
      !activeTabTitle ||
      !autoSyncEnabled ||
      showConnectSwitcher
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      if (!isSubmittingModal) {
        loadTabData(
          token,
          spreadsheetInfo.spreadsheetId,
          activeTabTitle,
          true,
          appsScriptUrl
        );
      }
    }, 5000);

    return () => window.clearInterval(timer);
  }, [
    token,
    appsScriptUrl,
    spreadsheetInfo,
    activeTabTitle,
    autoSyncEnabled,
    showConnectSwitcher,
    isSubmittingModal,
    loadTabData,
  ]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result.status === 'success') {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      } else if (result.reason === 'popup-blocked') {
        setAuthNotice(
          'Sign-in pop-up was blocked by your browser. Please allow pop-ups or use Direct Sheet Link on the right.'
        );
      } else if (result.reason === 'popup-closed') {
        setAuthNotice(
          'Google Sign-In did not finish. You can retry Sign in with Google or use Direct Sheet Link on the right.'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Sign-in could not be completed. Please try again.';
      setAuthNotice(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (appsScriptUrl && !token) {
      try {
        localStorage.removeItem(APPS_SCRIPT_URL_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      hasAttemptedAutoConnectRef.current = false;
      setAppsScriptUrl(null);
      setSpreadsheetInfo(null);
      setRows([]);
      return;
    }

    await logout();
    hasAttemptedAutoConnectRef.current = false;
    setSpreadsheetInfo(null);
    setRows([]);
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
  };

  const handleSwitchTab = (tabTitle: string) => {
    if (!spreadsheetInfo || (!token && !appsScriptUrl) || tabTitle === activeTabTitle) {
      return;
    }
    setActiveTabTitle(tabTitle);
    setSelectedRowIds(new Set());
    loadTabData(token, spreadsheetInfo.spreadsheetId, tabTitle, false, appsScriptUrl);
  };

  const handleUpdateCell = useCallback(
    (clientId: string, colKey: ColumnKey, value: string) => {
      setRows((prev) =>
        prev.map((row) => {
          if (row.clientId !== clientId) return row;
          const nextValues = { ...row.values, [colKey]: value };
          if (!nextValues.timestamp.trim() && colKey !== 'timestamp' && value.trim()) {
            nextValues.timestamp = formatTimestamp();
          }
          return { ...row, values: nextValues };
        })
      );
    },
    []
  );

  const handleUpdateMultipleCells = useCallback(
    (clientId: string, patch: Partial<Record<ColumnKey, string>>) => {
      setRows((prev) =>
        prev.map((row) => {
          if (row.clientId !== clientId) return row;
          const nextValues = { ...row.values, ...patch };
          const hasNonEmptyPatch = Object.values(patch).some(
            (v) => v && v.trim() !== ''
          );
          if (!nextValues.timestamp.trim() && hasNonEmptyPatch) {
            nextValues.timestamp = formatTimestamp();
          }
          return { ...row, values: nextValues };
        })
      );
    },
    []
  );

  const handleAddRow = () => {
    const newId = `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const values = EMPTY_ROW_VALUES();
    values.timestamp = formatTimestamp();
    setRows((prev) => [
      ...prev,
      {
        clientId: newId,
        sheetRowNumber: null,
        values,
        remoteValues: EMPTY_ROW_VALUES(),
        isNew: true,
      },
    ]);
  };

  const handleToggleRowSelect = (clientId: string) => {
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  };

  const toggleColumnVisibility = useCallback((colKey: ColumnKey) => {
    setHiddenColumns((prev) => {
      const next = new Set(prev);
      if (next.has(colKey)) {
        next.delete(colKey);
      } else {
        if (SHEET_COLUMNS.length - next.size <= 1) return prev;
        next.add(colKey);
      }
      return next;
    });
  }, []);

  const handleHideColumn = useCallback((colKey: ColumnKey) => {
    setHiddenColumns((prev) => {
      if (prev.has(colKey) || SHEET_COLUMNS.length - prev.size <= 1) {
        return prev;
      }
      const next = new Set(prev);
      next.add(colKey);
      return next;
    });
  }, []);

  const showAllColumns = useCallback(() => {
    setHiddenColumns(new Set());
  }, []);

  const dirtyRows = useMemo(() => rows.filter((r) => isRowDirty(r)), [rows]);

  const sheetDateOrder = useMemo(
    () => detectSheetDateOrder(rows.map((r) => r.values.timestamp)),
    [rows]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    rows.forEach((r) => {
      const parsed = parseTimestampMonthYear(r.values.timestamp, sheetDateOrder);
      if (parsed) years.add(parsed.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [rows, sheetDateOrder]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    monthFilter !== 'all' ||
    yearFilter !== 'all' ||
    productFilter !== 'all' ||
    confirmationFilter !== 'all';

  const clearAllFilters = () => {
    setSearchQuery('');
    setMonthFilter('all');
    setYearFilter('all');
    setProductFilter('all');
    setConfirmationFilter('all');
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return rows.filter((row) => {
      // Keep unsaved brand-new rows visible while editing unless actively searching
      if (monthFilter !== 'all' || yearFilter !== 'all') {
        const parsed = parseTimestampMonthYear(
          row.values.timestamp,
          sheetDateOrder
        );
        if (!parsed) {
          if (!row.isNew) return false;
        } else {
          if (monthFilter !== 'all' && parsed.month !== Number(monthFilter)) {
            return false;
          }
          if (yearFilter !== 'all' && parsed.year !== Number(yearFilter)) {
            return false;
          }
        }
      }

      if (
        productFilter !== 'all' &&
        row.values.product.toLowerCase() !== productFilter.toLowerCase()
      ) {
        return false;
      }

      if (confirmationFilter !== 'all') {
        const norm = row.values.confirmationMailReceived.trim().toLowerCase();
        if (confirmationFilter === 'blank') {
          if (norm !== '') return false;
        } else if (norm !== confirmationFilter) {
          return false;
        }
      }

      if (q) {
        const haystack = SHEET_COLUMNS.map((c) => row.values[c.key])
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    rows,
    sheetDateOrder,
    searchQuery,
    monthFilter,
    yearFilter,
    productFilter,
    confirmationFilter,
  ]);

  const handleToggleSelectAllVisible = () => {
    if (filteredRows.length === 0) return;
    const allSelected = filteredRows.every((r) => selectedRowIds.has(r.clientId));
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filteredRows.forEach((r) => next.delete(r.clientId));
      } else {
        filteredRows.forEach((r) => next.add(r.clientId));
      }
      return next;
    });
  };

  // Keyboard shortcut Ctrl+S / Cmd+S to trigger Save & Sync confirmation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirtyRows.length > 0 && spreadsheetInfo && !modalAction) {
          setModalAction({ kind: 'sync_changes' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dirtyRows.length, spreadsheetInfo, modalAction]);

  const handleExportCsv = () => {
    const escapeCsv = (val: string) => {
      const s = val ?? '';
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const headerLine = SHEET_COLUMNS.map((c) => escapeCsv(c.label)).join(',');
    const bodyLines = filteredRows.map((row) =>
      SHEET_COLUMNS.map((c) => escapeCsv(row.values[c.key])).join(',')
    );
    const csvContent = [headerLine, ...bodyLines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(spreadsheetInfo?.title || 'collab-sheet')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Build Confirmation Modal content dynamically
  const modalConfig = useMemo(() => {
    if (!modalAction) return null;

    if (modalAction.kind === 'create_sheet') {
      return {
        title: 'Create New Google Sheet?',
        description: `This will create a new Google Sheet named "${modalAction.title}" in your Google Drive with Row 1 headers (Timestamp through Tracking details).`,
        confirmLabel: 'Create Google Sheet',
        variant: 'primary' as const,
        details: [
          { label: 'Title', detail: modalAction.title },
          { label: 'Tab', detail: 'Collab Tracker (Columns A–L)' },
        ],
      };
    }

    if (modalAction.kind === 'init_headers') {
      return {
        title: 'Write Column Headers to Row 1?',
        description: `This will write the 12 standard headers (Timestamp, NAME, CONTACT, ADDRESS, INSTAGRAM HANDLE, EMAIL ID, COLLAB TYPE/ PAY, PRODUCT, Color Name, SIZE, CONFIRMATION MAIL RECEVIED, Tracking details) into Row 1 of "${activeTabTitle}".`,
        confirmLabel: 'Write Headers',
        variant: 'primary' as const,
        details: [
          {
            label: 'Range',
            detail: `${activeTabTitle}!A1:L1`,
          },
        ],
      };
    }

    if (modalAction.kind === 'sync_changes') {
      const details: ConfirmDialogDetail[] = [];
      dirtyRows.forEach((row) => {
        if (row.isNew) {
          const summary =
            [
              row.values.name,
              row.values.product,
              row.values.colorName,
              row.values.size,
            ]
              .filter(Boolean)
              .join(' · ') || 'New entry';
          details.push({
            label: 'Append Row',
            detail: summary,
          });
        } else {
          const changedKeys = getRowChangedKeys(row);
          changedKeys.forEach((key) => {
            const col = SHEET_COLUMNS.find((c) => c.key === key);
            details.push({
              label: `Row ${row.sheetRowNumber} · ${col?.letter}`,
              detail: `${col?.label}: "${row.remoteValues[key] || '—'}" → "${
                row.values[key] || '—'
              }"`,
            });
          });
        }
      });

      return {
        title: `Save ${dirtyRows.length} Modified Row(s) to Google Sheets?`,
        description: `Your edits will be written to "${spreadsheetInfo?.title}" (${activeTabTitle}).`,
        confirmLabel: 'Confirm & Sync to Sheet',
        variant: 'primary' as const,
        details: details.slice(0, 25),
      };
    }

    if (modalAction.kind === 'delete_rows') {
      const targetRows = rows.filter((r) => modalAction.rowIds.includes(r.clientId));
      const details: ConfirmDialogDetail[] = targetRows.map((r) => ({
        label: r.sheetRowNumber ? `Row ${r.sheetRowNumber}` : 'Unsaved Row',
        detail:
          [r.values.name, r.values.instagramHandle, r.values.product]
            .filter(Boolean)
            .join(' · ') || 'Empty row',
      }));

      return {
        title: `Delete ${targetRows.length} Selected Row(s)?`,
        description:
          'Synced rows will be permanently deleted from your Google Sheet. This action cannot be undone.',
        confirmLabel: 'Delete Permanently',
        variant: 'danger' as const,
        details,
      };
    }

    if (modalAction.kind === 'discard_changes') {
      return {
        title: 'Discard Unsaved Local Changes?',
        description: `You have ${dirtyRows.length} unsaved row(s). Discarding will revert all cells to the latest values from Google Sheets.`,
        confirmLabel: 'Discard Changes',
        variant: 'danger' as const,
        details: [],
      };
    }

    return null;
  }, [modalAction, activeTabTitle, dirtyRows, spreadsheetInfo, rows]);

  const executeModalAction = async () => {
    if (!modalAction) return;

    if (modalAction.kind === 'discard_changes') {
      setRows((prev) =>
        prev
          .filter((r) => !r.isNew)
          .map((r) => ({ ...r, values: { ...r.remoteValues } }))
      );
      setModalAction(null);
      return;
    }

    const activeToken = token || (await getAccessToken());
    const usingAppsScript = Boolean(appsScriptUrl && !activeToken);

    if (!activeToken && !usingAppsScript) {
      setModalAction(null);
      handleAuthExpired();
      return;
    }

    setIsSubmittingModal(true);
    setSheetError(null);

    try {
      if (modalAction.kind === 'create_sheet' && activeToken) {
        const created = await createCollabSpreadsheet(
          activeToken,
          modalAction.title
        );
        setSpreadsheetInfo(created);
        setActiveTabTitle(created.tabs[0].title);
        setShowConnectSwitcher(false);
        setRecentSheets(saveRecentSheet(created));
        await loadTabData(
          activeToken,
          created.spreadsheetId,
          created.tabs[0].title,
          false
        );
      } else if (modalAction.kind === 'init_headers' && spreadsheetInfo) {
        if (usingAppsScript && appsScriptUrl) {
          await appsScriptInitHeaders(appsScriptUrl, activeTabTitle);
        } else if (activeToken) {
          await initializeSheetHeaders(
            activeToken,
            spreadsheetInfo.spreadsheetId,
            activeTabTitle
          );
        }
        await loadTabData(
          activeToken,
          spreadsheetInfo.spreadsheetId,
          activeTabTitle,
          false,
          appsScriptUrl
        );
      } else if (modalAction.kind === 'sync_changes' && spreadsheetInfo) {
        const updatedRows = dirtyRows.filter((r) => !r.isNew);
        const newRows = dirtyRows.filter((r) => r.isNew);

        if (usingAppsScript && appsScriptUrl) {
          await appsScriptSyncBatch(
            appsScriptUrl,
            activeTabTitle,
            updatedRows,
            newRows
          );
        } else if (activeToken) {
          await syncBatchChangesToSheet(
            activeToken,
            spreadsheetInfo.spreadsheetId,
            activeTabTitle,
            updatedRows,
            newRows
          );
        }

        setRows((prev) => prev.filter((r) => !r.isNew));
        await loadTabData(
          activeToken,
          spreadsheetInfo.spreadsheetId,
          activeTabTitle,
          false,
          appsScriptUrl
        );
      } else if (modalAction.kind === 'delete_rows' && spreadsheetInfo) {
        const targetSet = new Set(modalAction.rowIds);
        const targetRows = rowsRef.current.filter((r) => targetSet.has(r.clientId));
        const remoteRowNumbers = targetRows
          .map((r) => r.sheetRowNumber)
          .filter((n): n is number => n !== null);

        if (remoteRowNumbers.length > 0) {
          if (usingAppsScript && appsScriptUrl) {
            await appsScriptDeleteRows(
              appsScriptUrl,
              activeTabTitle,
              remoteRowNumbers
            );
          } else if (activeToken) {
            const activeTab = spreadsheetInfo.tabs.find(
              (t) => t.title === activeTabTitle
            );
            if (!activeTab) {
              throw new Error('Could not find sheet tab ID for deletion.');
            }
            await deleteSheetRows(
              activeToken,
              spreadsheetInfo.spreadsheetId,
              activeTab.sheetId,
              remoteRowNumbers
            );
          }
        }

        setRows((prev) => prev.filter((r) => !targetSet.has(r.clientId)));
        setSelectedRowIds(new Set());

        if (remoteRowNumbers.length > 0) {
          await loadTabData(
            activeToken,
            spreadsheetInfo.spreadsheetId,
            activeTabTitle,
            false,
            appsScriptUrl
          );
        }
      }

      setModalAction(null);
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        setModalAction(null);
        handleAuthExpired();
      } else {
        setSheetError(
          err instanceof Error ? err.message : 'Google Sheets sync failed.'
        );
        setModalAction(null);
      }
    } finally {
      setIsSubmittingModal(false);
    }
  };

  if (isCheckingAuth && !appsScriptUrl) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Checking Google session...</span>
        </div>
      </div>
    );
  }

  if (appsScriptUrl && !token && !spreadsheetInfo && isConnectingAppsScript) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Connecting to your Google Sheet...</span>
        </div>
      </div>
    );
  }

  if (needsAuth && (!appsScriptUrl || (Boolean(appsScriptError) && !spreadsheetInfo))) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        onConnectAppsScript={connectToAppsScript}
        isConnectingAppsScript={isConnectingAppsScript}
        appsScriptError={appsScriptError}
      />
    );
  }

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* Top Bar (3 zones: Brand Logo/Sheet · Sync Status · Actions) */}
      <header className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/hektorindia_logo-removebg-preview_f57469c5.png"
            alt="Brand Logo"
            className="h-8 w-auto object-contain shrink-0"
          />
          {spreadsheetInfo && (
            <div className="min-w-0 flex items-center gap-2.5">
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span
                className="text-sm font-semibold text-slate-800 truncate max-w-[260px]"
                title={spreadsheetInfo.title}
              >
                {spreadsheetInfo.title}
              </span>
            </div>
          )}
        </div>

        <div className="hidden lg:flex items-center gap-3 text-xs text-slate-500 whitespace-nowrap shrink-0">
          {spreadsheetInfo && (
            <>
              <span>
                {isSyncingPull
                  ? 'Syncing with Google Sheets...'
                  : lastSyncedAt
                  ? `Synced ${lastSyncedAt.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}`
                  : 'Connected'}
              </span>
              <span aria-hidden="true">·</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={autoSyncEnabled}
                  onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                />
                <span>Live Sync (5s)</span>
              </label>
              <span aria-hidden="true">·</span>
              <a
                href={`https://docs.google.com/spreadsheets/d/${spreadsheetInfo.spreadsheetId}/edit`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium"
              >
                <span>Open in Google Sheets</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {spreadsheetInfo && !appsScriptUrl && (
            <button
              type="button"
              onClick={() => setShowConnectSwitcher((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderSync className="w-3.5 h-3.5 text-slate-500" />
              <span>Switch Sheet</span>
            </button>
          )}

          <span className="hidden sm:inline text-xs text-slate-500 truncate max-w-[160px]">
            {user?.email || (appsScriptUrl ? 'Apps Script Sync' : '')}
          </span>

          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>{appsScriptUrl && !token ? 'Disconnect' : 'Sign out'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {!spreadsheetInfo || showConnectSwitcher ? (
        <main className="flex-1 overflow-y-auto">
          <SpreadsheetConnectPanel
            recentSheets={recentSheets}
            isConnecting={isLoadingSheet}
            errorMessage={sheetError}
            onConnectSpreadsheetId={(id) => connectToSpreadsheet(id)}
            onRequestCreateSheet={(title) =>
              setModalAction({ kind: 'create_sheet', title })
            }
            onCancel={
              spreadsheetInfo ? () => setShowConnectSwitcher(false) : undefined
            }
          />
        </main>
      ) : (
        <>
          {/* Filter & Search Toolbar */}
          <section className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[210px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, handle, product, tracking..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Month Filter */}
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label="Filter by month"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-emerald-600"
              >
                <option value="all">All Months</option>
                {MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              {/* Year Filter */}
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter by year"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-mono-tabular focus:outline-none focus:border-emerald-600"
              >
                <option value="all">All Years</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>

              {/* Product Filter */}
              <select
                value={productFilter}
                onChange={(e) => setProductFilter(e.target.value)}
                aria-label="Filter by product"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 max-w-[180px] focus:outline-none focus:border-emerald-600"
              >
                <option value="all">All Products</option>
                {PRODUCT_GROUPS.map((g) => (
                  <option key={g.styleCode} value={g.product}>
                    {g.product} ({g.styleCode})
                  </option>
                ))}
              </select>

              {/* Confirmation Mail Filter */}
              <select
                value={confirmationFilter}
                onChange={(e) => setConfirmationFilter(e.target.value)}
                aria-label="Filter by confirmation mail"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-emerald-600"
              >
                <option value="all">Mail: All</option>
                <option value="yes">Mail: Yes</option>
                <option value="no">Mail: No</option>
                <option value="blank">Mail: Empty</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 underline whitespace-nowrap shrink-0"
                >
                  Clear filters
                </button>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedRowIds.size > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setModalAction({
                      kind: 'delete_rows',
                      rowIds: Array.from(selectedRowIds),
                    })
                  }
                  className="px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete ({selectedRowIds.size})</span>
                </button>
              )}

              {/* Hide / Show Columns Menu */}
              <div className="relative" ref={columnsMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowColumnsMenu((v) => !v)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    hiddenColumns.size > 0
                      ? 'text-emerald-800 bg-emerald-50 border-emerald-300 hover:bg-emerald-100'
                      : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Columns3 className="w-3.5 h-3.5" />
                  <span>
                    Columns
                    {hiddenColumns.size > 0
                      ? ` (${hiddenColumns.size} hidden)`
                      : ''}
                  </span>
                </button>

                {showColumnsMenu && (
                  <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-2">
                    <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Visible Columns
                      </span>
                      {hiddenColumns.size > 0 && (
                        <button
                          type="button"
                          onClick={showAllColumns}
                          className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Show All</span>
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto py-1">
                      {SHEET_COLUMNS.map((col) => {
                        const isVisible = !hiddenColumns.has(col.key);
                        const isLastVisible =
                          isVisible &&
                          SHEET_COLUMNS.length - hiddenColumns.size <= 1;
                        return (
                          <label
                            key={col.key}
                            className={`px-3 py-1.5 flex items-center gap-2.5 text-xs select-none ${
                              isLastVisible
                                ? 'text-slate-400 cursor-not-allowed'
                                : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isVisible}
                              disabled={isLastVisible}
                              onChange={() => toggleColumnVisibility(col.key)}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                            />
                            <span className="font-mono-tabular text-[11px] text-slate-400 w-4">
                              {col.letter}
                            </span>
                            <span className="truncate font-medium">
                              {col.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setFitColumnsTrigger((n) => n + 1)}
                title="Auto-fit all column widths to content"
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Fit Columns
              </button>

              <button
                type="button"
                onClick={() =>
                  (token || appsScriptUrl) &&
                  loadTabData(
                    token,
                    spreadsheetInfo.spreadsheetId,
                    activeTabTitle,
                    false,
                    appsScriptUrl
                  )
                }
                disabled={isLoadingSheet}
                title="Fetch latest changes from Google Sheets"
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>

              {dirtyRows.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setModalAction({ kind: 'discard_changes' })}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalAction({ kind: 'sync_changes' })}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Save &amp; Sync ({dirtyRows.length})</span>
                  </button>
                </>
              )}
            </div>
          </section>

          {sheetError && (
            <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-4 text-xs text-rose-800 shrink-0">
              <span>{sheetError}</span>
              <button
                type="button"
                onClick={() =>
                  (token || appsScriptUrl) &&
                  loadTabData(
                    token,
                    spreadsheetInfo.spreadsheetId,
                    activeTabTitle,
                    false,
                    appsScriptUrl
                  )
                }
                className="font-semibold underline whitespace-nowrap shrink-0"
              >
                Retry Sync
              </button>
            </div>
          )}

          {/* Main Spreadsheet Grid */}
          <SpreadsheetGrid
            rows={filteredRows}
            totalRowCount={rows.length}
            isLoading={isLoadingSheet}
            hasHeaders={hasHeaders}
            hiddenColumns={hiddenColumns}
            fitColumnsTrigger={fitColumnsTrigger}
            selectedRowIds={selectedRowIds}
            recentlySyncedRowIds={recentlySyncedRowIds}
            onToggleRowSelect={handleToggleRowSelect}
            onToggleSelectAllVisible={handleToggleSelectAllVisible}
            onUpdateCell={handleUpdateCell}
            onUpdateMultipleCells={handleUpdateMultipleCells}
            onAddRow={handleAddRow}
            onHideColumn={handleHideColumn}
            onOpenTrackingLink={(url) => setTrackingPreviewUrl(url)}
            onInitializeHeaders={() => setModalAction({ kind: 'init_headers' })}
            onClearFilters={clearAllFilters}
            hasActiveFilters={hasActiveFilters}
          />

          {/* Bottom Google Sheets Primary Tab & Count Bar */}
          <footer className="bg-slate-100 border-t border-slate-300 px-4 py-1.5 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto">
              {spreadsheetInfo.tabs.slice(0, 1).map((tab) => {
                const isActive = tab.title === activeTabTitle;
                return (
                  <button
                    key={tab.sheetId}
                    type="button"
                    onClick={() => handleSwitchTab(tab.title)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white text-emerald-800 font-semibold border border-slate-300'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.title}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600 font-mono-tabular whitespace-nowrap shrink-0">
              <span>
                Showing {filteredRows.length} of {rows.length} rows
              </span>
              {dirtyRows.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-semibold">
                    {dirtyRows.length} unsaved edit(s)
                  </span>
                </>
              )}
            </div>
          </footer>
        </>
      )}

      {/* Explicit Confirmation Modal for all Google Sheets mutations */}
      {modalConfig && (
        <ConfirmActionModal
          isOpen={Boolean(modalAction)}
          title={modalConfig.title}
          description={modalConfig.description}
          confirmLabel={modalConfig.confirmLabel}
          variant={modalConfig.variant}
          details={modalConfig.details}
          isSubmitting={isSubmittingModal}
          onConfirm={executeModalAction}
          onCancel={() => !isSubmittingModal && setModalAction(null)}
        />
      )}

      {/* Centered In-Page Preview Modal for Tracking Links */}
      <TrackingPreviewModal
        url={trackingPreviewUrl}
        onClose={() => setTrackingPreviewUrl(null)}
      />
    </div>
  );
}
