import React, { useState } from 'react';
import { FileSpreadsheet, Link2, Plus, ArrowRight, Clock } from 'lucide-react';
import { extractSpreadsheetId } from '../services/googleSheetsApi';

export interface RecentSheetEntry {
  spreadsheetId: string;
  title: string;
  lastOpenedAt: string;
}

interface SpreadsheetConnectPanelProps {
  recentSheets: RecentSheetEntry[];
  isConnecting: boolean;
  errorMessage: string | null;
  onConnectSpreadsheetId: (spreadsheetId: string) => void;
  onRequestCreateSheet: (title: string) => void;
  onCancel?: () => void;
}

export const SpreadsheetConnectPanel: React.FC<SpreadsheetConnectPanelProps> = ({
  recentSheets,
  isConnecting,
  errorMessage,
  onConnectSpreadsheetId,
  onRequestCreateSheet,
  onCancel,
}) => {
  const [urlInput, setUrlInput] = useState(
    '1iZgFfIEa5sDX3hQbTWKbfxvBXtIjjin26tbd_x2MPac'
  );
  const [newSheetTitle, setNewSheetTitle] = useState('Collab & Apparel Tracker');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedId = extractSpreadsheetId(urlInput);
    if (!parsedId) {
      setLocalError(
        'Please paste a valid Google Sheet URL (https://docs.google.com/spreadsheets/d/...) or Spreadsheet ID.'
      );
      return;
    }
    setLocalError(null);
    onConnectSpreadsheetId(parsedId);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSheetTitle.trim();
    if (!trimmed) {
      setLocalError('Please enter a name for the new Google Sheet.');
      return;
    }
    setLocalError(null);
    onRequestCreateSheet(trimmed);
  };

  const combinedError = localError || errorMessage;

  return (
    <div className="max-w-3xl mx-auto my-8 px-4">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Connect Your Google Sheet
              </h2>
              <p className="text-xs text-slate-500">
                Link an existing spreadsheet or create a new one pre-formatted with columns A–L.
              </p>
            </div>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Back to Sheet
            </button>
          )}
        </div>

        {combinedError && (
          <div className="mx-6 mt-5 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {combinedError}
          </div>
        )}

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleConnectSubmit}
            className="border border-slate-200 rounded-lg p-5 flex flex-col justify-between bg-slate-50/50"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1.5">
                <Link2 className="w-4 h-4 text-emerald-600" />
                <span>Connect Existing Google Sheet</span>
              </div>
              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Paste the full URL or ID of your existing collaboration sheet. All updates will
                sync both ways.
              </p>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Google Sheet URL or Spreadsheet ID
              </label>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 font-mono-tabular"
              />
            </div>

            <button
              type="submit"
              disabled={isConnecting}
              className="mt-4 w-full px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
            >
              <span>{isConnecting ? 'Connecting...' : 'Connect Spreadsheet'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <form
            onSubmit={handleCreateSubmit}
            className="border border-slate-200 rounded-lg p-5 flex flex-col justify-between bg-slate-50/50"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1.5">
                <Plus className="w-4 h-4 text-emerald-600" />
                <span>Create New Google Sheet</span>
              </div>
              <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                Automatically create a new Google Sheet in your Drive with Timestamp, Name,
                Product, Color, Size, and Tracking columns ready.
              </p>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Spreadsheet Name
              </label>
              <input
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                placeholder="Collab & Apparel Tracker"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={isConnecting}
              className="mt-4 w-full px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Google Sheet</span>
            </button>
          </form>
        </div>

        {recentSheets.length > 0 && (
          <div className="px-6 pb-6">
            <div className="border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold text-slate-700 mb-2.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Recently Connected Spreadsheets</span>
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
                {recentSheets.map((item) => (
                  <button
                    key={item.spreadsheetId}
                    type="button"
                    disabled={isConnecting}
                    onClick={() => onConnectSpreadsheetId(item.spreadsheetId)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500 truncate">
                        {item.spreadsheetId}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                      Open Sheet
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
