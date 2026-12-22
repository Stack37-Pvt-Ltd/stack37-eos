'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, ChevronsLeft, ChevronsRight, HelpCircle, Keyboard, Maximize2, Menu, Minimize2, Moon, Power, Printer, Sun, X } from 'lucide-react';
import { connectWebUsbPrinter, getConnectedUsbPrinterLabel } from '../../lib/hardware/escpos-bridge';
import { WorkspaceNavigation } from './workspace-navigation';
import { VirtualPosKeyboard } from './virtual-pos-keyboard';
import { updateUserUiAccentAction, type UiAccentColor } from '../../lib/actions/stackies';

const ACCENTS: Array<{ key: UiAccentColor; label: string; color: string }> = [
  { key: 'blue', label: 'Blue', color: '#2563EB' },
  { key: 'green', label: 'Green', color: '#16A34A' },
  { key: 'orange', label: 'Orange', color: '#EA580C' },
  { key: 'purple', label: 'Purple', color: '#7C3AED' },
];

export function WorkspaceShellClient({
  children,
  brand,
  switcher,
  email,
  isOwner,
  featureAccess,
  categoryName,
  accountActions,
  orgName,
}: {
  children: React.ReactNode;
  brand: React.ReactNode;
  switcher: React.ReactNode;
  email?: string;
  isOwner: boolean;
  featureAccess?: string[] | null;
  categoryName?: string | null;
  accountActions: React.ReactNode;
  orgName: string;
}) {
  const pathname = usePathname() || '';
  const isPosRoute = pathname.endsWith('/retail') || pathname.includes('/retail/');
  const [manualCollapsed, setManualCollapsed] = React.useState(isPosRoute);
  React.useEffect(() => {
    if (isPosRoute) setManualCollapsed(true);
  }, [isPosRoute]);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [accent, setAccent] = React.useState<UiAccentColor>('blue');
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [isDarkMode, setIsDarkMode] = React.useState(false);
  React.useEffect(() => {
    setIsDarkMode(document.documentElement.classList.contains('dark'));
  }, []);
  const [keyboardOpen, setKeyboardOpen] = React.useState(false);
  const [usbPrinterLabel, setUsbPrinterLabel] = React.useState<string | null>(null);
  const [usbStatusHint, setUsbStatusHint] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isPosRoute) return;
    let active = true;
    const syncUsb = () => {
      void getConnectedUsbPrinterLabel().then((label) => {
        if (active) setUsbPrinterLabel(label);
      });
    };
    syncUsb();
    const usbApi = typeof navigator !== 'undefined' ? (navigator as any).usb : null;
    usbApi?.addEventListener?.('connect', syncUsb);
    usbApi?.addEventListener?.('disconnect', syncUsb);
    return () => {
      active = false;
      usbApi?.removeEventListener?.('connect', syncUsb);
      usbApi?.removeEventListener?.('disconnect', syncUsb);
    };
  }, [isPosRoute]);

  async function handleConnectPrinterClick() {
    setUsbStatusHint(null);
    const res = await connectWebUsbPrinter();
    if (res.ok) {
      setUsbPrinterLabel(res.label || 'USB Printer');
      setUsbStatusHint(`Connected: ${res.label || 'USB Printer'}`);
      setTimeout(() => setUsbStatusHint(null), 4000);
    } else if (!res.cancelled && res.message) {
      setUsbPrinterLabel(null);
      setUsbStatusHint(res.message);
      setTimeout(() => setUsbStatusHint(null), 7000);
    }
  }

  const printingRef = React.useRef(false);

  React.useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);

    let printResetTimer: ReturnType<typeof setTimeout> | null = null;
    const onBeforePrint = () => {
      printingRef.current = true;
      if (printResetTimer) clearTimeout(printResetTimer);
      printResetTimer = setTimeout(() => {
        printingRef.current = false;
      }, 15000);
    };
    const onAfterPrint = () => {
      printingRef.current = false;
      if (printResetTimer) {
        clearTimeout(printResetTimer);
        printResetTimer = null;
      }
    };
    window.addEventListener('stackies-before-print', onBeforePrint);
    window.addEventListener('stackies-after-print', onAfterPrint);

    const onPosInteract = (e: MouseEvent) => {
      if (printingRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-fs-toggle], select, option')) return;
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    document.addEventListener('click', onPosInteract);

    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('click', onPosInteract);
      window.removeEventListener('stackies-before-print', onBeforePrint);
      window.removeEventListener('stackies-after-print', onAfterPrint);
      if (printResetTimer) clearTimeout(printResetTimer);
    };
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore browser permission errors
    }
  }

  const [isKioskMode, setIsKioskMode] = React.useState(false);
  const [showExitConfirm, setShowExitConfirm] = React.useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('kiosk') === '1') {
      window.sessionStorage.setItem('stackies:kiosk', '1');
      setIsKioskMode(true);
    } else if (
      window.sessionStorage.getItem('stackies:kiosk') === '1' ||
      (window.innerHeight === window.screen.height && window.innerWidth === window.screen.width && !document.fullscreenElement)
    ) {
      setIsKioskMode(true);
    }
  }, []);

  React.useEffect(() => {
    const saved = window.localStorage.getItem('stackies_accent') as UiAccentColor | null;
    if (saved && ['blue', 'green', 'orange', 'purple'].includes(saved)) {
      setAccent(saved);
      document.documentElement.setAttribute('data-accent', saved);
    }
    if (window.localStorage.getItem('stackies_dark_mode') === '1') {
      document.documentElement.classList.add('dark');
    }
  }, []);

  function changeAccent(next: UiAccentColor) {
    setAccent(next);
    window.localStorage.setItem('stackies_accent', next);
    document.documentElement.setAttribute('data-accent', next);
    void updateUserUiAccentAction(next);
  }

  const collapsed = manualCollapsed;
  const mainRef = React.useRef<HTMLElement | null>(null);
  const [showBackToTop, setShowBackToTop] = React.useState(false);

  return (
    <div className="h-dvh overflow-hidden bg-[#EFF8FF] flex print:h-auto print:overflow-visible print:block">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden md:flex print:hidden flex-col justify-between bg-white border border-sky-100 rounded-2xl shadow-2xs my-3 ml-3 shrink-0 transition-all ${
          collapsed ? 'w-[56px] p-2' : 'w-[244px] p-3.5'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            {!collapsed ? (
              brand
            ) : (
              <Link
                href={pathname.match(/^\/w\/([^/]+)/)?.[0] ?? '/select-organization'}
                aria-label="Stackies"
                className="w-10 h-10 rounded-xl flex items-center justify-center mx-auto hover:bg-sky-50 transition-colors"
              >
                <img
                  src="/stackies-favicon.png"
                  alt="Stackies"
                  className="w-8 h-8 object-contain"
                />
              </Link>
            )}
            {!collapsed && (
              <button
                type="button"
                onClick={() => setManualCollapsed((c) => !c)}
                title="Collapse sidebar"
                className="w-8 h-8 rounded-xl border border-sky-100 bg-white text-sky-600 hover:bg-sky-50 inline-flex items-center justify-center shrink-0"
              >
                <ChevronsLeft className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={() => setManualCollapsed(false)}
              title="Expand sidebar"
              className="w-10 h-8 mx-auto rounded-[6px] border border-[#E5E7EB] text-slate-500 hover:bg-[#F9FAFB] flex items-center justify-center"
            >
              <ChevronsRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}

          {!collapsed && (
            <div className="pt-1">
              <div className="w-full min-w-0">{switcher}</div>
            </div>
          )}

          <WorkspaceNavigation categoryName={categoryName} collapsed={collapsed} isOwner={isOwner} featureAccess={featureAccess} />
        </div>

        <div className="pt-3 border-t border-sky-100 space-y-2">
          <div className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : 'justify-between px-1'}`}>
            <button
              type="button"
              onClick={() => {
                const isDark = document.documentElement.classList.toggle('dark');
                setIsDarkMode(isDark);
                try {
                  localStorage.setItem('stackies_dark_mode', isDark ? '1' : '0');
                } catch {}
              }}
              title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="w-8 h-8 rounded-lg border border-sky-100 bg-white text-sky-600 hover:bg-sky-50 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              {isDarkMode ? <Sun className="w-4 h-4" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
            </button>
            <a
              href="mailto:support@stack37.com"
              title="Help"
              className="w-8 h-8 rounded-lg border border-sky-100 bg-white text-slate-600 hover:bg-sky-50 inline-flex items-center justify-center shrink-0"
            >
              <HelpCircle className="w-4 h-4" strokeWidth={1.5} />
            </a>
            <div
              onClick={() => window.sessionStorage.removeItem('stackies_fs_done')}
              className={`${collapsed ? '[&_span]:hidden' : ''} [&_button]:h-8 [&_button]:w-8 [&_button]:p-0 [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center`}
              title="Sign out"
            >
              {accountActions}
            </div>
            {isKioskMode ? (
              <button
                type="button"
                onClick={() => setShowExitConfirm(true)}
                title="Exit Stackies"
                className="w-8 h-8 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 inline-flex items-center justify-center shrink-0 cursor-pointer transition"
              >
                <Power className="w-4 h-4" strokeWidth={1.6} />
              </button>
            ) : (
              <button
                type="button"
                data-fs-toggle="true"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                className="w-8 h-8 rounded-lg border border-sky-100 bg-white text-slate-600 hover:bg-sky-50 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" strokeWidth={1.5} /> : <Maximize2 className="w-4 h-4" strokeWidth={1.5} />}
              </button>
            )}
          </div>

          <div className={`flex items-center gap-2.5 px-2 py-1 ${collapsed ? 'justify-center' : ''}`}>
            <span className="w-8 h-8 rounded-full bg-sky-500 flex items-center justify-center text-xs font-semibold text-white shrink-0">
              {(email || 'S').slice(0, 2).toUpperCase()}
            </span>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900">
                  Hi {(email || 'User').split('@')[0].replace(/[0-9]+$/, '').replace(/^[a-z]/, (c) => c.toUpperCase())}
                </div>
                <div className="text-[11px] text-slate-500">{isOwner ? 'Primary Owner' : 'Team member'}</div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/20 md:hidden" onClick={() => setMobileOpen(false)}>
          <div
            className="w-[260px] h-full bg-white border-r border-[#E5E7EB] p-4 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                {brand}
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="w-8 h-8 rounded-[6px] border border-[#E5E7EB] inline-flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
              <div>{switcher}</div>
              <WorkspaceNavigation categoryName={categoryName} onNavigate={() => setMobileOpen(false)} />
            </div>
            <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
              <span className="text-xs text-slate-600 truncate max-w-[140px]">{email}</span>
              {accountActions}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col print:block">
        <header className="md:hidden mx-3 mt-3 rounded-2xl bg-white border border-sky-100 shadow-2xs px-4 py-2.5 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="md:hidden w-9 h-9 rounded-[8px] border border-[#E5E7EB] inline-flex items-center justify-center text-slate-700"
            >
              <Menu className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <div className="text-sm font-medium text-slate-900 truncate">
              {isPosRoute ? 'POS Counter' : 'Workspace'}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setKeyboardOpen((prev) => !prev)}
              onPointerDown={(e) => e.preventDefault()}
              title={keyboardOpen ? 'Minimize On-Screen Keyboard' : 'Activate On-Screen Keyboard'}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] border text-xs font-medium cursor-pointer transition ${
                keyboardOpen
                  ? 'border-brand-blue bg-blue-50 text-brand-blue hover:bg-blue-100'
                  : 'border-[#E5E7EB] text-slate-600 hover:bg-[#F9FAFB]'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Keyboard</span>
            </button>
            {isPosRoute && (
              <div className="relative flex items-center gap-1.5">
                {usbStatusHint && (
                  <span className="hidden lg:inline-block max-w-[240px] truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700">
                    {usbStatusHint}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleConnectPrinterClick()}
                  title={usbStatusHint || usbPrinterLabel || 'Connect USB Thermal Printer'}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] border text-xs font-medium cursor-pointer transition ${
                    usbPrinterLabel
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-[#E5E7EB] text-slate-600 hover:bg-[#F9FAFB]'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span className="hidden sm:inline">
                    {usbPrinterLabel ? 'USB Printer Ready' : 'Connect Printer'}
                  </span>
                </button>
              </div>
            )}
            <a
              href="mailto:support@stack37.com"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] text-xs font-medium text-slate-600 hover:bg-[#F9FAFB] whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Help</span>
            </a>
            <div
              onClick={() => window.sessionStorage.removeItem('stackies_fs_done')}
              className="[&_button]:h-8 [&_button]:whitespace-nowrap [&_button]:px-2.5"
            >
              {accountActions}
            </div>
            {isKioskMode ? (
              <button
                type="button"
                onClick={() => setShowExitConfirm(true)}
                title="Exit Stackies"
                className="inline-flex items-center justify-center h-8 w-8 rounded-[6px] border border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 transition cursor-pointer shrink-0"
              >
                <Power className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            ) : (
              <button
                type="button"
                data-fs-toggle="true"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] border border-[#E5E7EB] text-xs font-medium text-slate-600 hover:bg-[#F9FAFB] whitespace-nowrap"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Exit Full Screen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Full Screen</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        <main
          ref={mainRef}
          id="main-content"
          onPointerDown={() => {
            if (isPosRoute && !collapsed) {
              setManualCollapsed(true);
            }
          }}
          onScroll={(e) => {
            if (!isPosRoute) {
              setShowBackToTop(e.currentTarget.scrollTop > 300);
            }
          }}
          className={`flex-1 min-w-0 overflow-x-clip print:p-0 print:overflow-visible ${isPosRoute ? 'p-3 lg:overflow-hidden' : 'p-4 sm:p-6 overflow-y-auto'}`}
        >
          <div className={isPosRoute ? 'w-full' : 'max-w-[1240px] mx-auto w-full'}>{children}</div>
          {!isPosRoute && showBackToTop && (
            <button
              type="button"
              onClick={() => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-1.5 rounded-full bg-brand-blue px-3.5 py-2 text-xs font-semibold text-white shadow-lg hover:bg-brand-blue/90 transition cursor-pointer"
              title="Back to top"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              Top
            </button>
          )}
        </main>
      </div>
      <VirtualPosKeyboard
        open={keyboardOpen}
        onMinimize={() => setKeyboardOpen(false)}
        onClose={() => setKeyboardOpen(false)}
      />
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Power className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Exit Stackies?</h3>
                <p className="text-xs text-slate-500">This will close the POS window.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  window.open('', '_self')?.close();
                  window.close();
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Exit App
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
