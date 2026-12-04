'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[#0F2744]">
            Unable to load QatraTrack AI view
          </h2>
          <p className="text-xs text-slate-600">
            {error?.message || 'An unexpected rendering issue occurred. Try reloading the screen.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2744] hover:bg-[#173860] text-white px-4 py-2.5 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reload Screen</span>
        </button>
      </div>
    </div>
  );
}
