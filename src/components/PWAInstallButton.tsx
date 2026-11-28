import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-xs sm:text-sm'
        }`}
      >
        <Download size={15} />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || isAndroid || !compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center gap-1.5 font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'h-9 px-3 text-xs' : 'h-10 px-3.5 text-xs sm:text-sm'
          }`}
        >
          <Smartphone size={15} className="text-teal-700 dark:text-teal-400" />
          <span>{isIOS ? 'Install on iOS' : 'Install on Phone'}</span>
        </button>

        <Modal
          open={showGuide}
          onClose={() => setShowGuide(false)}
          title={isIOS ? 'Install HISABBOOK AI on iPhone / iPad' : 'Install HISABBOOK AI on Android'}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
            {isIOS ? (
              <ol className="list-decimal list-inside space-y-2">
                <li>
                  Open HISABBOOK AI in <strong>Safari</strong>.
                </li>
                <li>
                  Tap the <strong>Share</strong> button in the bottom toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                  <strong>Add</strong>.
                </li>
              </ol>
            ) : (
              <ol className="list-decimal list-inside space-y-2">
                <li>
                  Open the deployed HISABBOOK AI URL in <strong>Google Chrome</strong> on Android.
                </li>
                <li>
                  Tap the <strong>Menu (⋮)</strong> button in the top-right corner.
                </li>
                <li>
                  Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </li>
              </ol>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Once installed, HISABBOOK AI opens fullscreen like a native Android app and works
              offline for expenses, budgets, and reports. For a standalone <code>.apk</code> or
              Google Play Store <code>.aab</code>, open <strong>Profile / Settings → Android APK
              &amp; Play Store</strong>.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 text-white"
              >
                Got it
              </button>
            </div>
          </div>
        </Modal>
      </>
    );
  }

  return null;
};
