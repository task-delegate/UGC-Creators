export type ColumnKey =
  | 'timestamp'
  | 'name'
  | 'contact'
  | 'address'
  | 'instagramHandle'
  | 'emailId'
  | 'collabTypePay'
  | 'product'
  | 'colorName'
  | 'size'
  | 'confirmationMailReceived'
  | 'trackingDetails';

export type CellEditorKind =
  | 'timestamp'
  | 'text'
  | 'product'
  | 'color'
  | 'size'
  | 'yesno'
  | 'tracking';

export interface SheetColumnDef {
  letter: string;
  key: ColumnKey;
  label: string;
  widthPx: number;
  kind: CellEditorKind;
  placeholder?: string;
}

export const SHEET_COLUMNS: SheetColumnDef[] = [
  {
    letter: 'A',
    key: 'timestamp',
    label: 'Timestamp',
    widthPx: 164,
    kind: 'timestamp',
    placeholder: 'Auto timestamp',
  },
  {
    letter: 'B',
    key: 'name',
    label: 'Name',
    widthPx: 168,
    kind: 'text',
    placeholder: 'Creator / full name',
  },
  {
    letter: 'C',
    key: 'contact',
    label: 'Contact',
    widthPx: 138,
    kind: 'text',
    placeholder: 'Phone / WhatsApp',
  },
  {
    letter: 'D',
    key: 'address',
    label: 'Address',
    widthPx: 224,
    kind: 'text',
    placeholder: 'Shipping address',
  },
  {
    letter: 'E',
    key: 'instagramHandle',
    label: 'Instagram Handle',
    widthPx: 168,
    kind: 'text',
    placeholder: '@handle',
  },
  {
    letter: 'F',
    key: 'emailId',
    label: 'Email ID',
    widthPx: 204,
    kind: 'text',
    placeholder: 'email@domain.com',
  },
  {
    letter: 'G',
    key: 'collabTypePay',
    label: 'Collab Type / Pay',
    widthPx: 168,
    kind: 'text',
    placeholder: 'Barter / Paid amount',
  },
  {
    letter: 'H',
    key: 'product',
    label: 'Product',
    widthPx: 216,
    kind: 'product',
    placeholder: 'Type to match product',
  },
  {
    letter: 'I',
    key: 'colorName',
    label: 'Color Name',
    widthPx: 158,
    kind: 'color',
    placeholder: 'Select color',
  },
  {
    letter: 'J',
    key: 'size',
    label: 'Size',
    widthPx: 92,
    kind: 'size',
    placeholder: 'Size',
  },
  {
    letter: 'K',
    key: 'confirmationMailReceived',
    label: 'Confirmation Mail Received',
    widthPx: 196,
    kind: 'yesno',
    placeholder: 'Yes / No',
  },
  {
    letter: 'L',
    key: 'trackingDetails',
    label: 'Tracking Details',
    widthPx: 220,
    kind: 'tracking',
    placeholder: 'Type or paste AWB / link',
  },
];

export const EMPTY_ROW_VALUES = (): Record<ColumnKey, string> => ({
  timestamp: '',
  name: '',
  contact: '',
  address: '',
  instagramHandle: '',
  emailId: '',
  collabTypePay: '',
  product: '',
  colorName: '',
  size: '',
  confirmationMailReceived: '',
  trackingDetails: '',
});

export interface SheetRow {
  clientId: string;
  sheetRowNumber: number | null;
  values: Record<ColumnKey, string>;
  remoteValues: Record<ColumnKey, string>;
  isNew: boolean;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  index: number;
}

export interface SpreadsheetInfo {
  spreadsheetId: string;
  title: string;
  tabs: SheetTabInfo[];
}

export interface PendingCellDiff {
  rowIndexDisplay: number;
  sheetRowNumber: number | null;
  rowLabel: string;
  columnLetter: string;
  columnLabel: string;
  oldValue: string;
  newValue: string;
}

export function isRowDirty(row: SheetRow): boolean {
  if (row.isNew) {
    // New row is dirty if any field (besides auto-generated timestamp alone, or including any non-empty value) has been entered
    return SHEET_COLUMNS.some((col) => row.values[col.key].trim() !== '');
  }
  return SHEET_COLUMNS.some((col) => row.values[col.key] !== row.remoteValues[col.key]);
}

export function getRowChangedKeys(row: SheetRow): ColumnKey[] {
  if (row.isNew) {
    return SHEET_COLUMNS.filter((col) => row.values[col.key] !== '').map((c) => c.key);
  }
  return SHEET_COLUMNS.filter((col) => row.values[col.key] !== row.remoteValues[col.key]).map(
    (c) => c.key
  );
}
