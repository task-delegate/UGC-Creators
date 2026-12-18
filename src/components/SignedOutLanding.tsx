import React, { useState } from 'react';
import {
  Table2,
  ArrowLeftRight,
  Filter,
  Layers,
  Copy,
  Check,
  Link2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { APPS_SCRIPT_CODE, isValidAppsScriptUrl } from '../services/appsScriptApi';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  onConnectAppsScript: (webAppUrl: string) => Promise<void>;
  isConnectingAppsScript: boolean;
  appsScriptError: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
  onConnectAppsScript,
  isConnectingAppsScript,
  appsScriptError,
}) => {
  const [rightTab, setRightTab] = useState<'apps_script' | 'columns'>('apps_script');
  const [scriptUrl, setScriptUrl] = useState('');
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [localUrlError, setLocalUrlError] = useState<string | null>(null);

  const handleCopyScript = () => {
    navigator.clipboard?.writeText(APPS_SCRIPT_CODE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  const handleAppsScriptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scriptUrl.trim();
    if (!isValidAppsScriptUrl(trimmed)) {
      setLocalUrlError(
        'Please paste a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).'
      );
      return;
    }
    setLocalUrlError(null);
    await onConnectAppsScript(trimmed);
  };

  const combinedScriptError = localUrlError || appsScriptError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-md bg-emerald-600 text-white flex items-center justify-center">
            <Table2 className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            CollabSheet Sync
          </span>
        </div>
        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
          Google Sheets Workspace
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Left: Google Account OAuth Sign-In */}
          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-emerald-700 mb-3">
                Google Sheets Two-Way Synchronization
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 text-balance mb-4">
                Your collaboration &amp; apparel tracker, synced live with Google Sheets
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-7">
                Work inside a spreadsheet-native grid with automatic timestamps, smart
                Product-Color-Size dropdown matching, Month/Year filters, and real-time
                two-way synchronization with your central Google Sheet.
              </p>

              <div className="space-y-4 mb-8">
                <div className="flex items-start gap-3">
                  <ArrowLeftRight className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Centralized Two-Way Sync
                    </p>
                    <p className="text-xs text-slate-600">
                      Updates made in Google Sheets appear automatically here, and edits made in
                      this grid save directly back to your spreadsheet.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Layers className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Linked Product, Color &amp; Size Catalog
                    </p>
                    <p className="text-xs text-slate-600">
                      Type in Column H to match products instantly, then pick only valid Color
                      Names in Column I and Sizes in Column J.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Filter className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Month, Year &amp; Live Search Filters
                    </p>
                    <p className="text-xs text-slate-600">
                      Filter entries by Timestamp month and year, confirmation mail status, or
                      search across creator names, handles, and tracking IDs.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              {notice && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
                >
                  {notice}
                </div>
              )}

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn ? 'Signing in with Google...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              <p className="mt-2.5 text-xs text-slate-500">
                Requires permission to read and update your Google Sheets spreadsheets.
              </p>
            </div>
          </div>

          {/* Right: Direct Apps Script Bridge (No Google Login / Any Email) + Columns Reference */}
          <div className="lg:col-span-6 bg-slate-50 border-t lg:border-t-0 lg:border-l border-slate-200 p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg mb-5">
                <button
                  type="button"
                  onClick={() => setRightTab('apps_script')}
                  className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    rightTab === 'apps_script'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Direct Sheet Link (No Login)
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('columns')}
                  className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    rightTab === 'columns'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sheet Columns (A – L)
                </button>
              </div>

              {rightTab === 'apps_script' ? (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 mb-1">
                      Connect with any email via Apps Script
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      If Google Sign-In blocks your email with Error 403, deploy this
                      one-time Web App script inside your Google Sheet and paste its URL
                      below. Works with any email and zero OAuth pop-ups.
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-lg bg-white p-3.5 space-y-2 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">1-Minute Setup in Your Google Sheet:</p>
                    <ol className="list-decimal list-inside space-y-1 text-slate-600">
                      <li>
                        Open your Google Sheet →{' '}
                        <span className="font-medium text-slate-800">
                          Extensions → Apps Script
                        </span>
                      </li>
                      <li>Paste the script below and click Save</li>
                      <li>
                        Click <span className="font-medium text-slate-800">Deploy → New deployment</span>{' '}
                        → Type: <span className="font-medium text-slate-800">Web app</span>
                      </li>
                      <li>
                        Set Who has access to{' '}
                        <span className="font-medium text-slate-800">Anyone</span>, deploy, and
                        paste the <span className="font-mono-tabular">/exec</span> URL below
                      </li>
                    </ol>

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {copiedScript ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied Script</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Apps Script Code</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowScriptCode((v) => !v)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>{showScriptCode ? 'Hide Code' : 'View Code'}</span>
                        {showScriptCode ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {showScriptCode && (
                      <pre className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded-md text-[10px] font-mono-tabular overflow-x-auto max-h-40">
                        {APPS_SCRIPT_CODE}
                      </pre>
                    )}
                  </div>

                  <form onSubmit={handleAppsScriptSubmit} className="space-y-3">
                    {combinedScriptError && (
                      <div
                        role="alert"
                        className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
                      >
                        {combinedScriptError}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Apps Script Web App URL
                      </label>
                      <div className="relative">
                        <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="url"
                          value={scriptUrl}
                          onChange={(e) => setScriptUrl(e.target.value)}
                          placeholder="https://script.google.com/macros/s/.../exec"
                          className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isConnectingAppsScript}
                      className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
                    >
                      <span>
                        {isConnectingAppsScript
                          ? 'Connecting to Google Sheet...'
                          : 'Connect Sheet Directly'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-3">
                    Sheet Columns (A – L)
                  </p>
                  <div className="border border-slate-200 rounded-lg bg-white divide-y divide-slate-100 text-xs">
                    {[
                      ['A', 'Timestamp', 'Auto date & time'],
                      ['B – G', 'Name to Collab Type/Pay', 'Manual typing'],
                      ['H', 'PRODUCT', 'Exact-match list'],
                      ['I', 'Color Name', 'Filtered by Product'],
                      ['J', 'SIZE', 'Filtered by Color'],
                      ['K', 'CONFIRMATION MAIL', 'Yes / No selector'],
                      ['L', 'Tracking details', 'Type or paste'],
                    ].map(([col, label, desc]) => (
                      <div
                        key={col}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono-tabular font-semibold text-emerald-700 w-10 shrink-0">
                            {col}
                          </span>
                          <span className="font-medium text-slate-800 truncate">{label}</span>
                        </div>
                        <span className="text-slate-500 whitespace-nowrap shrink-0">{desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
