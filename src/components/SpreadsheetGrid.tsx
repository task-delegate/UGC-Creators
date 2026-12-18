import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Copy,
  Check,
  Plus,
  Trash2,
  FunctionSquare,
} from 'lucide-react';
import {
  ColumnKey,
  SHEET_COLUMNS,
  SheetColumnDef,
  SheetRow,
} from '../types/sheet';
import {
  CONFIRMATION_OPTIONS,
  findProductGroup,
  getColorsForProduct,
  getSizesForProductAndColor,
  searchProducts,
} from '../data/productCatalog';

interface ActiveCell {
  clientId: string;
  colKey: ColumnKey;
}

interface DropdownAnchor {
  top: number;
  left: number;
  width: number;
}

interface SpreadsheetGridProps {
  rows: SheetRow[];
  totalRowCount: number;
  isLoading: boolean;
  hasHeaders: boolean;
  selectedRowIds: Set<string>;
  recentlySyncedRowIds: Set<string>;
  onToggleRowSelect: (clientId: string) => void;
  onToggleSelectAllVisible: () => void;
  onUpdateCell: (clientId: string, colKey: ColumnKey, value: string) => void;
  onUpdateMultipleCells: (
    clientId: string,
    patch: Partial<Record<ColumnKey, string>>
  ) => void;
  onAddRow: () => void;
  onDeleteSelected: () => void;
  onInitializeHeaders: () => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
}

export const SpreadsheetGrid: React.FC<SpreadsheetGridProps> = ({
  rows,
  totalRowCount,
  isLoading,
  hasHeaders,
  selectedRowIds,
  recentlySyncedRowIds,
  onToggleRowSelect,
  onToggleSelectAllVisible,
  onUpdateCell,
  onUpdateMultipleCells,
  onAddRow,
  onDeleteSelected,
  onInitializeHeaders,
  onClearFilters,
  hasActiveFilters,
}) => {
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [editingCell, setEditingCell] = useState<ActiveCell | null>(null);
  const [draftValue, setDraftValue] = useState<string>('');
  const [dropdownAnchor, setDropdownAnchor] = useState<DropdownAnchor | null>(null);
  const [highlightedOptionIdx, setHighlightedOptionIdx] = useState<number>(0);
  const [copiedCellKey, setCopiedCellKey] = useState<string | null>(null);

  const gridContainerRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<Record<string, HTMLTableCellElement | null>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  const activeRow = useMemo(
    () => (activeCell ? rows.find((r) => r.clientId === activeCell.clientId) : undefined),
    [activeCell, rows]
  );

  const activeColumnDef = useMemo(
    () =>
      activeCell
        ? SHEET_COLUMNS.find((c) => c.key === activeCell.colKey)
        : undefined,
    [activeCell]
  );

  const activeCellCoordinate = useMemo(() => {
    if (!activeCell || !activeRow || !activeColumnDef) return '—';
    const rowNum = activeRow.sheetRowNumber ?? rows.indexOf(activeRow) + 2;
    return `${activeColumnDef.letter}${rowNum}`;
  }, [activeCell, activeRow, activeColumnDef, rows]);

  const activeCellDisplayValue = useMemo(() => {
    if (!activeCell || !activeRow) return '';
    if (
      editingCell &&
      editingCell.clientId === activeCell.clientId &&
      editingCell.colKey === activeCell.colKey
    ) {
      return draftValue;
    }
    return activeRow.values[activeCell.colKey] ?? '';
  }, [activeCell, activeRow, editingCell, draftValue]);

  const updateDropdownAnchor = (clientId: string, colKey: ColumnKey) => {
    const el = cellRefs.current[`${clientId}:${colKey}`];
    if (!el) {
      setDropdownAnchor(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setDropdownAnchor({
      top: rect.bottom + 2,
      left: rect.left,
      width: Math.max(rect.width, 220),
    });
  };

  useEffect(() => {
    if (!editingCell) {
      setDropdownAnchor(null);
      return;
    }
    const colDef = SHEET_COLUMNS.find((c) => c.key === editingCell.colKey);
    if (
      colDef &&
      (colDef.kind === 'product' ||
        colDef.kind === 'color' ||
        colDef.kind === 'size' ||
        colDef.kind === 'yesno')
    ) {
      updateDropdownAnchor(editingCell.clientId, editingCell.colKey);
    } else {
      setDropdownAnchor(null);
    }
  }, [editingCell]);

  useEffect(() => {
    if (!editingCell) return;
    const reposition = () => {
      updateDropdownAnchor(editingCell.clientId, editingCell.colKey);
    };
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [editingCell]);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editingCell]);

  const startEditing = (
    clientId: string,
    colKey: ColumnKey,
    initialDraft?: string
  ) => {
    const colDef = SHEET_COLUMNS.find((c) => c.key === colKey);
    if (!colDef || colDef.kind === 'timestamp') return;

    const row = rows.find((r) => r.clientId === clientId);
    if (!row) return;

    setActiveCell({ clientId, colKey });
    setEditingCell({ clientId, colKey });
    setDraftValue(
      initialDraft !== undefined ? initialDraft : row.values[colKey] ?? ''
    );
    setHighlightedOptionIdx(0);
  };

  const commitValue = (
    clientId: string,
    colKey: ColumnKey,
    nextVal: string
  ) => {
    const row = rows.find((r) => r.clientId === clientId);
    if (!row) return;

    if (colKey === 'product') {
      const matchedProduct = findProductGroup(nextVal);
      const canonicalProduct = matchedProduct ? matchedProduct.product : nextVal;
      const validColors = getColorsForProduct(canonicalProduct);
      const currentColor = row.values.colorName;
      const colorStillValid =
        currentColor &&
        validColors.some((c) => c.toLowerCase() === currentColor.toLowerCase());

      if (canonicalProduct !== row.values.product) {
        onUpdateMultipleCells(clientId, {
          product: canonicalProduct,
          colorName: colorStillValid ? currentColor : '',
          size: colorStillValid ? row.values.size : '',
        });
      }
    } else if (colKey === 'colorName') {
      const validSizes = getSizesForProductAndColor(row.values.product, nextVal);
      const currentSize = row.values.size;
      const sizeStillValid =
        currentSize &&
        validSizes.some((s) => s.toLowerCase() === currentSize.toLowerCase());
      onUpdateMultipleCells(clientId, {
        colorName: nextVal,
        size: sizeStillValid ? currentSize : '',
      });
    } else {
      onUpdateCell(clientId, colKey, nextVal);
    }
  };

  const finishEditing = (save = true) => {
    if (!editingCell) return;
    if (save) {
      commitValue(editingCell.clientId, editingCell.colKey, draftValue);
    }
    setEditingCell(null);
    setDropdownAnchor(null);
    gridContainerRef.current?.focus();
  };

  const moveActiveCell = (dRow: number, dCol: number) => {
    if (!activeCell || rows.length === 0) return;
    const rowIdx = rows.findIndex((r) => r.clientId === activeCell.clientId);
    const colIdx = SHEET_COLUMNS.findIndex((c) => c.key === activeCell.colKey);
    if (rowIdx === -1 || colIdx === -1) return;

    const nextRowIdx = Math.max(0, Math.min(rows.length - 1, rowIdx + dRow));
    const nextColIdx = Math.max(
      0,
      Math.min(SHEET_COLUMNS.length - 1, colIdx + dCol)
    );
    const nextCell = {
      clientId: rows[nextRowIdx].clientId,
      colKey: SHEET_COLUMNS[nextColIdx].key,
    };
    setActiveCell(nextCell);
    cellRefs.current[`${nextCell.clientId}:${nextCell.colKey}`]?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  };

  const dropdownOptions = useMemo(() => {
    if (!editingCell) return [];
    const row = rows.find((r) => r.clientId === editingCell.clientId);
    if (!row) return [];

    if (editingCell.colKey === 'product') {
      return searchProducts(draftValue).map((g) => ({
        value: g.product,
        label: g.product,
        hint: `${g.styleCode} · ${g.colors.length} colors`,
      }));
    }

    if (editingCell.colKey === 'colorName') {
      const colors = getColorsForProduct(row.values.product);
      const q = draftValue.trim().toLowerCase();
      const filtered = q
        ? colors.filter((c) => c.toLowerCase().includes(q))
        : colors;
      return filtered.map((color) => ({
        value: color,
        label: color,
        hint: row.values.product,
      }));
    }

    if (editingCell.colKey === 'size') {
      const sizes = getSizesForProductAndColor(
        row.values.product,
        row.values.colorName
      );
      const q = draftValue.trim().toLowerCase();
      const filtered = q
        ? sizes.filter((s) => s.toLowerCase().includes(q))
        : sizes;
      return filtered.map((size) => ({
        value: size,
        label: size,
        hint: row.values.colorName || row.values.product,
      }));
    }

    if (editingCell.colKey === 'confirmationMailReceived') {
      return CONFIRMATION_OPTIONS.map((opt) => ({
        value: opt,
        label: opt,
        hint: opt === 'Yes' ? 'Mail received' : 'Pending mail',
      }));
    }

    return [];
  }, [editingCell, rows, draftValue]);

  const handleSelectDropdownOption = (value: string) => {
    if (!editingCell) return;
    const { clientId, colKey } = editingCell;
    commitValue(clientId, colKey, value);
    setEditingCell(null);
    setDropdownAnchor(null);

    // Helpful flow: after picking Product -> advance to Color Name; Color -> Size
    if (colKey === 'product') {
      setActiveCell({ clientId, colKey: 'colorName' });
    } else if (colKey === 'colorName') {
      setActiveCell({ clientId, colKey: 'size' });
    }
    gridContainerRef.current?.focus();
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingCell) return;
    if (!activeCell) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveActiveCell(-1, 0);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveActiveCell(1, 0);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      moveActiveCell(0, -1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      moveActiveCell(0, 1);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      moveActiveCell(0, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      startEditing(activeCell.clientId, activeCell.colKey);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      const colDef = SHEET_COLUMNS.find((c) => c.key === activeCell.colKey);
      if (colDef && colDef.kind !== 'timestamp') {
        e.preventDefault();
        commitValue(activeCell.clientId, activeCell.colKey, '');
      }
    } else if (
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const colDef = SHEET_COLUMNS.find((c) => c.key === activeCell.colKey);
      if (colDef && colDef.kind !== 'timestamp') {
        e.preventDefault();
        startEditing(activeCell.clientId, activeCell.colKey, e.key);
      }
    }
  };

  const handleGridPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (editingCell || !activeCell) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;

    e.preventDefault();
    const cleanedLines = text.replace(/\r\n/g, '\n').split('\n');
    const startRowIdx = rows.findIndex((r) => r.clientId === activeCell.clientId);
    const startColIdx = SHEET_COLUMNS.findIndex(
      (c) => c.key === activeCell.colKey
    );
    if (startRowIdx === -1 || startColIdx === -1) return;

    cleanedLines.forEach((line, rOffset) => {
      if (rOffset > 0 && line === '' && rOffset === cleanedLines.length - 1) {
        return;
      }
      const targetRow = rows[startRowIdx + rOffset];
      if (!targetRow) return;
      const cells = line.split('\t');
      const patch: Partial<Record<ColumnKey, string>> = {};
      cells.forEach((val, cOffset) => {
        const targetCol = SHEET_COLUMNS[startColIdx + cOffset];
        if (targetCol && targetCol.kind !== 'timestamp') {
          patch[targetCol.key] = val.trim();
        }
      });
      if (Object.keys(patch).length > 0) {
        onUpdateMultipleCells(targetRow.clientId, patch);
      }
    });
  };

  const handleGridCopy = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (editingCell || !activeCell || !activeRow) return;
    const val = activeRow.values[activeCell.colKey] ?? '';
    e.clipboardData.setData('text/plain', val);
    e.preventDefault();
  };

  const handleCopyCellButton = (
    e: React.MouseEvent,
    clientId: string,
    colKey: ColumnKey,
    val: string
  ) => {
    e.stopPropagation();
    if (!val) return;
    navigator.clipboard?.writeText(val);
    const key = `${clientId}:${colKey}`;
    setCopiedCellKey(key);
    setTimeout(() => {
      setCopiedCellKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const allVisibleSelected =
    rows.length > 0 && rows.every((r) => selectedRowIds.has(r.clientId));

  const renderCellDisplay = (row: SheetRow, col: SheetColumnDef) => {
    const val = row.values[col.key] ?? '';

    if (col.key === 'timestamp') {
      return (
        <span className="font-mono-tabular text-[11px] text-slate-500 truncate">
          {val || 'Auto on save'}
        </span>
      );
    }

    if (col.key === 'confirmationMailReceived') {
      const normalized = val.trim().toLowerCase();
      return (
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-xs font-semibold truncate ${
              normalized === 'yes'
                ? 'text-emerald-700'
                : normalized === 'no'
                ? 'text-rose-700'
                : 'text-slate-400 font-normal'
            }`}
          >
            {val || 'Yes / No'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </div>
      );
    }

    if (col.key === 'product' || col.key === 'colorName' || col.key === 'size') {
      return (
        <div className="flex items-center justify-between gap-1.5 w-full">
          <span
            className={`text-xs truncate ${
              val ? 'text-slate-900 font-medium' : 'text-slate-400'
            }`}
          >
            {val || col.placeholder}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </div>
      );
    }

    if (col.key === 'trackingDetails') {
      const cellKey = `${row.clientId}:${col.key}`;
      return (
        <div className="flex items-center justify-between gap-1.5 w-full group/tracking">
          <span
            className={`text-xs font-mono-tabular truncate ${
              val ? 'text-slate-900' : 'text-slate-400 font-sans'
            }`}
          >
            {val || col.placeholder}
          </span>
          {val && (
            <button
              type="button"
              onClick={(e) => handleCopyCellButton(e, row.clientId, col.key, val)}
              title="Copy tracking details"
              className="opacity-0 group-hover/tracking:opacity-100 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-opacity shrink-0"
            >
              {copiedCellKey === cellKey ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>
          )}
        </div>
      );
    }

    return (
      <span
        className={`text-xs truncate ${
          val ? 'text-slate-900' : 'text-slate-400'
        }`}
      >
        {val || ''}
      </span>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white border-t border-slate-200">
      {/* Google Sheets Formula / Name Bar */}
      <div className="flex items-center border-b border-slate-200 bg-white px-2 py-1.5 gap-2 shrink-0">
        <div
          className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono-tabular font-semibold text-slate-700 text-center shrink-0"
          title="Active cell coordinate"
        >
          {activeCellCoordinate}
        </div>
        <div className="h-4 w-px bg-slate-200 shrink-0" />
        <FunctionSquare className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
        <input
          type="text"
          value={activeCellDisplayValue}
          disabled={!activeCell || activeColumnDef?.kind === 'timestamp'}
          onChange={(e) => {
            if (!activeCell || activeColumnDef?.kind === 'timestamp') return;
            commitValue(activeCell.clientId, activeCell.colKey, e.target.value);
          }}
          placeholder={
            activeCell
              ? activeColumnDef?.kind === 'timestamp'
                ? 'Timestamp is auto-generated'
                : `Edit ${activeColumnDef?.label ?? 'cell'}...`
              : 'Select any cell to view or edit'
          }
          className="flex-1 min-w-0 px-2 py-1 text-xs text-slate-900 bg-transparent focus:outline-none disabled:text-slate-400"
        />

        {selectedRowIds.size > 0 && (
          <button
            type="button"
            onClick={onDeleteSelected}
            className="px-3 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete ({selectedRowIds.size})</span>
          </button>
        )}
      </div>

      {/* Header initialization banner if connected sheet tab is completely empty */}
      {!isLoading && !hasHeaders && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-4 shrink-0">
          <p className="text-xs text-amber-900">
            Row 1 in this Google Sheet tab is currently empty. Initialize Row 1 with the standard
            column headers (Timestamp, NAME, CONTACT, ... Tracking details).
          </p>
          <button
            type="button"
            onClick={onInitializeHeaders}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-md whitespace-nowrap shrink-0"
          >
            Write Row 1 Headers
          </button>
        </div>
      )}

      {/* Spreadsheet Grid Viewport */}
      <div
        ref={gridContainerRef}
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
        onPaste={handleGridPaste}
        onCopy={handleGridCopy}
        className="flex-1 overflow-auto focus:outline-none relative bg-slate-50/40"
      >
        <table className="border-collapse table-fixed w-max min-w-full bg-white">
          <thead className="sticky top-0 z-20">
            {/* Row 0: Google Sheets Column Letters (A..L) */}
            <tr className="bg-slate-100 border-b border-slate-300 h-7">
              <th className="sticky left-0 z-30 w-16 min-w-16 bg-slate-100 border-r border-slate-300 px-1.5 text-center">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={onToggleSelectAllVisible}
                  aria-label="Select all visible rows"
                  className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer align-middle"
                />
              </th>
              {SHEET_COLUMNS.map((col) => {
                const isColActive = activeCell?.colKey === col.key;
                return (
                  <th
                    key={col.key}
                    style={{ width: `${col.widthPx}px`, minWidth: `${col.widthPx}px` }}
                    className={`border-r border-slate-300 text-[11px] font-mono-tabular font-semibold select-none ${
                      isColActive
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {col.letter}
                  </th>
                );
              })}
            </tr>

            {/* Row 1: Sheet Header Row (Timestamp, NAME, ...) */}
            <tr className="bg-slate-50 border-b-2 border-slate-300 h-9">
              <th className="sticky left-0 z-30 w-16 min-w-16 bg-slate-50 border-r border-slate-300 text-[11px] font-mono-tabular font-semibold text-slate-500 text-center">
                1
              </th>
              {SHEET_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  style={{ width: `${col.widthPx}px`, minWidth: `${col.widthPx}px` }}
                  className="border-r border-slate-200 px-2.5 text-left text-[11px] font-bold text-slate-800 tracking-wide truncate select-none"
                  title={col.label}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {isLoading && rows.length === 0 ? (
              Array.from({ length: 10 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="h-[38px] border-b border-slate-200">
                  <td className="sticky left-0 z-10 bg-slate-50 border-r border-slate-200 text-center text-[11px] font-mono-tabular text-slate-400">
                    {idx + 2}
                  </td>
                  {SHEET_COLUMNS.map((col) => (
                    <td
                      key={col.key}
                      className="border-r border-slate-200 px-2.5 py-2"
                    >
                      <div className="h-3.5 bg-slate-100 rounded animate-pulse w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={SHEET_COLUMNS.length + 1} className="py-16 px-6 text-center">
                  <div className="max-w-md mx-auto">
                    <p className="text-sm font-semibold text-slate-900 mb-1">
                      {totalRowCount === 0
                        ? 'No entries in this sheet yet'
                        : 'No rows match your current filters'}
                    </p>
                    <p className="text-xs text-slate-500 mb-4">
                      {totalRowCount === 0
                        ? 'Add your first collaboration row below or add data directly in Google Sheets.'
                        : 'Try clearing your search query, Month, Year, or filter selections.'}
                    </p>
                    {totalRowCount === 0 || !hasActiveFilters ? (
                      <button
                        type="button"
                        onClick={onAddRow}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add First Row</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        Clear All Filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => {
                const isSelected = selectedRowIds.has(row.clientId);
                const isRecentlySynced = recentlySyncedRowIds.has(row.clientId);
                const displayRowNumber = row.sheetRowNumber ?? rIdx + 2;

                return (
                  <tr
                    key={row.clientId}
                    className={`h-[38px] border-b border-slate-200 transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/40'
                        : isRecentlySynced
                        ? 'bg-emerald-50/60'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    {/* Sticky Row Gutter */}
                    <td
                      className={`sticky left-0 z-10 border-r border-slate-300 px-1.5 text-center select-none ${
                        activeCell?.clientId === row.clientId
                          ? 'bg-emerald-100 text-emerald-900 font-semibold'
                          : 'bg-slate-50 text-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleRowSelect(row.clientId)}
                          aria-label={`Select row ${displayRowNumber}`}
                          className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                        />
                        <span className="text-[11px] font-mono-tabular min-w-[20px] text-right">
                          {row.isNew ? 'New' : displayRowNumber}
                        </span>
                      </div>
                    </td>

                    {SHEET_COLUMNS.map((col) => {
                      const isActive =
                        activeCell?.clientId === row.clientId &&
                        activeCell?.colKey === col.key;
                      const isEditing =
                        editingCell?.clientId === row.clientId &&
                        editingCell?.colKey === col.key;
                      const isCellDirty =
                        row.isNew
                          ? row.values[col.key].trim() !== ''
                          : row.values[col.key] !== row.remoteValues[col.key];

                      return (
                        <td
                          key={col.key}
                          ref={(el) => {
                            cellRefs.current[`${row.clientId}:${col.key}`] = el;
                          }}
                          onClick={() => {
                            setActiveCell({
                              clientId: row.clientId,
                              colKey: col.key,
                            });
                            if (
                              col.kind === 'product' ||
                              col.kind === 'color' ||
                              col.kind === 'size' ||
                              col.kind === 'yesno'
                            ) {
                              startEditing(row.clientId, col.key);
                            }
                          }}
                          onDoubleClick={() => startEditing(row.clientId, col.key)}
                          className={`relative border-r border-slate-200 px-2.5 py-1.5 align-middle cursor-cell ${
                            isCellDirty ? 'bg-amber-50/70' : ''
                          } ${
                            isActive
                              ? 'outline-2 -outline-offset-2 outline-emerald-600 z-10'
                              : ''
                          }`}
                        >
                          {isCellDirty && (
                            <span
                              title="Unsaved local edit"
                              className="absolute top-0 right-0 w-0 h-0 border-t-[6px] border-t-amber-500 border-l-[6px] border-l-transparent pointer-events-none"
                            />
                          )}

                          {isEditing ? (
                            col.kind === 'yesno' ? (
                              <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-800">
                                <span>{draftValue || 'Select Yes / No'}</span>
                                <ChevronDown className="w-3.5 h-3.5 text-emerald-600" />
                              </div>
                            ) : (
                              <input
                                ref={inputRef}
                                type="text"
                                value={draftValue}
                                onChange={(e) => {
                                  setDraftValue(e.target.value);
                                  setHighlightedOptionIdx(0);
                                }}
                                onBlur={() => {
                                  // Delay slightly so dropdown clicks register first
                                  setTimeout(() => {
                                    setEditingCell((prev) => {
                                      if (
                                        prev?.clientId === row.clientId &&
                                        prev?.colKey === col.key
                                      ) {
                                        commitValue(row.clientId, col.key, draftValue);
                                        return null;
                                      }
                                      return prev;
                                    });
                                  }, 140);
                                }}
                                onKeyDown={(e) => {
                                  if (
                                    (col.kind === 'product' ||
                                      col.kind === 'color' ||
                                      col.kind === 'size') &&
                                    dropdownOptions.length > 0
                                  ) {
                                    if (e.key === 'ArrowDown') {
                                      e.preventDefault();
                                      setHighlightedOptionIdx((i) =>
                                        Math.min(dropdownOptions.length - 1, i + 1)
                                      );
                                      return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      setHighlightedOptionIdx((i) => Math.max(0, i - 1));
                                      return;
                                    }
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const picked =
                                        dropdownOptions[highlightedOptionIdx] ??
                                        dropdownOptions[0];
                                      if (picked) {
                                        handleSelectDropdownOption(picked.value);
                                        return;
                                      }
                                    }
                                  }

                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    finishEditing(true);
                                    moveActiveCell(1, 0);
                                  } else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    finishEditing(true);
                                    moveActiveCell(0, e.shiftKey ? -1 : 1);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    finishEditing(false);
                                  }
                                }}
                                placeholder={col.placeholder}
                                className="w-full text-xs text-slate-900 bg-white focus:outline-none"
                              />
                            )
                          ) : (
                            renderCellDisplay(row, col)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Portal Dropdown Menu for Product / Color / Size / Yes-No */}
      {editingCell &&
        dropdownAnchor &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              top: `${Math.min(dropdownAnchor.top, window.innerHeight - 260)}px`,
              left: `${Math.min(dropdownAnchor.left, window.innerWidth - 280)}px`,
              width: `${Math.max(dropdownAnchor.width, 240)}px`,
            }}
            className="z-50 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto py-1"
            onMouseDown={(e) => e.preventDefault()}
          >
            {dropdownOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-slate-500">
                {editingCell.colKey === 'colorName' &&
                !rows.find((r) => r.clientId === editingCell.clientId)?.values
                  .product
                  ? 'Select a Product in Column H first.'
                  : editingCell.colKey === 'size' &&
                    !rows.find((r) => r.clientId === editingCell.clientId)
                      ?.values.product
                  ? 'Select a Product in Column H first.'
                  : 'No matching items found.'}
              </div>
            ) : (
              dropdownOptions.map((opt, idx) => (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  onClick={() => handleSelectDropdownOption(opt.value)}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                    idx === highlightedOptionIdx
                      ? 'bg-emerald-50 text-emerald-900 font-semibold'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {opt.hint && (
                    <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                      {opt.hint}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
