import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, Info, X } from 'lucide-react';

export interface DialogRequest {
  kind: 'alert' | 'confirm';
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  resolve: (result: boolean) => void;
}

const dialogQueue: DialogRequest[] = [];
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

/**
 * Show a styled app alert popup (replaces browser native window.alert).
 */
export function appAlert(message: string, title = 'Notice'): Promise<void> {
  return new Promise((resolve) => {
    dialogQueue.push({
      kind: 'alert',
      title,
      message,
      confirmLabel: 'OK',
      variant: message.toLowerCase().includes('fail') || message.toLowerCase().includes('error')
        ? 'danger'
        : 'warning',
      resolve: () => resolve(),
    });
    notifyListeners();
  });
}

/**
 * Show a styled app confirmation popup (replaces browser native window.confirm).
 */
export function appConfirm(options: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
}): Promise<boolean> {
  return new Promise((resolve) => {
    dialogQueue.push({
      kind: 'confirm',
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel || 'Confirm',
      cancelLabel: options.cancelLabel || 'Cancel',
      variant: options.variant || 'danger',
      resolve,
    });
    notifyListeners();
  });
}

export const AppDialogHost: React.FC = () => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const update = () => setTick((t) => t + 1);
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);

  const current = dialogQueue[0];
  if (!current) return null;

  const closeWith = (result: boolean) => {
    dialogQueue.shift();
    notifyListeners();
    current.resolve(result);
  };

  const isDanger = current.variant === 'danger';
  const isWarning = current.variant === 'warning';

  const headerClasses = isDanger
    ? 'from-rose-700 to-rose-900'
    : isWarning
      ? 'from-amber-600 to-amber-800'
      : 'from-slate-800 to-slate-900';

  const btnClasses = isDanger
    ? 'bg-rose-600 hover:bg-rose-700 text-white'
    : isWarning
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-blue-600 hover:bg-blue-700 text-white';

  return (
    <div className="fixed inset-0 z-[120] !mt-0 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-fade-in">
        <div
          className={`px-5 py-3.5 bg-gradient-to-r ${headerClasses} text-white flex items-center justify-between`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-white/15">
              {current.kind === 'confirm' && isDanger ? (
                <Trash2 className="w-4 h-4 text-white" />
              ) : isDanger || isWarning ? (
                <AlertTriangle className="w-4 h-4 text-white" />
              ) : (
                <Info className="w-4 h-4 text-white" />
              )}
            </div>
            <h3 className="font-bold text-sm">{current.title}</h3>
          </div>
          <button
            type="button"
            onClick={() => closeWith(false)}
            className="text-white/75 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
            {current.message}
          </p>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            {current.kind === 'confirm' && (
              <button
                type="button"
                onClick={() => closeWith(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-100 transition cursor-pointer"
              >
                {current.cancelLabel || 'Cancel'}
              </button>
            )}
            <button
              type="button"
              onClick={() => closeWith(true)}
              className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition cursor-pointer ${btnClasses}`}
            >
              {current.confirmLabel || 'OK'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

