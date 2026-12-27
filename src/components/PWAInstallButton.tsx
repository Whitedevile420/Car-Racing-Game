import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BRAND_NAME } from '../game/catalog';

interface PWAInstallButtonProps {
  accentHex?: string;
  compact?: boolean;
}

export function PWAInstallButton({ accentHex = '#f59e0b', compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install App on Phone"
        className={`flex items-center gap-1.5 bg-[#090b10]/86 hover:bg-[#161b26] border border-white/18 text-slate-100 rounded-sm cursor-pointer transition-colors whitespace-nowrap ${
          compact ? 'h-9 px-2.5 text-xs font-semibold' : 'px-3.5 py-2 text-xs font-semibold'
        }`}
      >
        <Download className="w-3.5 h-3.5" style={{ color: accentHex }} />
        <span className={compact ? 'hidden md:inline' : ''}>Install App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06070a]/84">
          <div className="w-full max-w-[420px] bg-[#0b0e15] border border-white/14 rounded-sm overflow-hidden animate-slide-up">
            <div
              className="px-5 py-1.5 bg-[#07090e] border-b border-white/10 text-[10px] font-bold tracking-[0.24em]"
              style={{ color: accentHex }}
            >
              {BRAND_NAME}
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-5 h-5" style={{ color: accentHex }} />
                  <h3 className="font-display font-bold text-xl text-white">Install on Android / Phone</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close Install Guide"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2 text-xs text-slate-200 list-decimal list-inside">
                  <li>Open this game link in <strong>Safari</strong> on iPhone/iPad.</li>
                  <li>Tap the <strong>Share</strong> icon in the toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Launch from your home screen in full-screen app mode.</li>
                </ol>
              ) : (
                <ol className="space-y-2 text-xs text-slate-200 list-decimal list-inside">
                  <li>Open the shared game URL directly in <strong>Google Chrome</strong> on Android.</li>
                  <li>Tap the <strong>⋮ Menu</strong> button at the top-right corner.</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  <li>The game icon appears on your phone and launches full-screen offline like an app!</li>
                </ol>
              )}

              <p className="text-[11px] text-slate-400 border-t border-white/10 pt-3">
                Once installed, tracks, graphics, and garage features stay cached on your phone for faster, lag-free loading.
              </p>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 text-xs font-bold rounded-sm cursor-pointer"
                style={{ backgroundColor: accentHex, color: '#090b10' }}
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
