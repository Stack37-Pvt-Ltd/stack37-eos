'use client';

import * as React from 'react';
import { Delete, GripHorizontal, Keyboard, Minus, X } from 'lucide-react';

type KeyboardMode = 'numbers' | 'letters' | 'symbols';

const STORAGE_KEY = 'stackies_virtual_keyboard_v1';

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
  'file',
  'color',
  'range',
  'hidden',
  'submit',
  'button',
  'reset',
]);

function isTextEditableElement(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    if (el.readOnly || el.disabled) return false;
    const type = (el.type || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

function shouldDefaultToLetters(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  const hints: string[] = [
    el.getAttribute('placeholder') || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('name') || '',
    el.id || '',
  ];
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label?.textContent) hints.push(label.textContent);
  }
  const parentLabel = el.closest('label');
  if (parentLabel?.textContent) hints.push(parentLabel.textContent);

  const combined = hints.join(' ').toLowerCase();
  return (
    combined.includes('customer name') ||
    combined.includes('product name') ||
    combined.includes('category')
  );
}

function dispatchNativeValue(el: HTMLInputElement | HTMLTextAreaElement, nextValue: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const NUMBER_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', '00'],
];

const LETTER_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const SYMBOL_ROWS = [
  ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'],
  ['_', '+', '-', '=', '{', '}', '[', ']', '\\', '|'],
  [':', ';', '"', "'", '<', '>', ',', '.', '?', '/', '~', '`'],
];

export function VirtualPosKeyboard() {
  const [visible, setVisible] = React.useState(false);
  const [minimized, setMinimized] = React.useState(false);
  const [mode, setMode] = React.useState<KeyboardMode>('numbers');
  const [shift, setShift] = React.useState(false);
  const [pos, setPos] = React.useState<{ x: number; y: number }>({ x: 16, y: 16 });
  const [size, setSize] = React.useState<{ w: number; h: number }>({ w: 292, h: 214 });

  const activeInputRef = React.useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const pillRef = React.useRef<HTMLButtonElement | null>(null);
  const dragRef = React.useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const resizeRef = React.useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);
  const blurTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          setPos({
            x: clamp(parsed.x, 8, Math.max(8, window.innerWidth - 260)),
            y: clamp(parsed.y, 8, Math.max(8, window.innerHeight - 160)),
          });
        } else {
          setPos({
            x: Math.max(12, window.innerWidth - 320),
            y: Math.max(12, window.innerHeight - 240),
          });
        }
        if (typeof parsed?.w === 'number' && typeof parsed?.h === 'number') {
          setSize({
            w: clamp(parsed.w, 250, Math.min(620, window.innerWidth - 16)),
            h: clamp(parsed.h, 175, Math.min(380, window.innerHeight - 16)),
          });
        }
      } else {
        setPos({
          x: Math.max(12, window.innerWidth - 320),
          y: Math.max(12, window.innerHeight - 240),
        });
      }
    } catch {}
  }, []);

  const persistLayout = React.useCallback((nextPos: { x: number; y: number }, nextSize: { w: number; h: number }) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...nextPos, ...nextSize }));
    } catch {}
  }, []);

  React.useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (containerRef.current?.contains(target) || pillRef.current?.contains(target)) return;
      if (!isTextEditableElement(target)) return;
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      activeInputRef.current = target;
      setMode((prevMode) => {
        const nextMode: KeyboardMode = shouldDefaultToLetters(target) ? 'letters' : 'numbers';
        if (nextMode !== prevMode) {
          setSize((prevSize) => ({
            w: nextMode === 'letters' ? Math.max(prevSize.w, 396) : Math.min(prevSize.w, 300),
            h: prevSize.h,
          }));
        }
        return nextMode;
      });
      setVisible(true);
    };

    const onFocusOut = () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      blurTimerRef.current = setTimeout(() => {
        const active = document.activeElement;
        if (
          containerRef.current?.contains(active) ||
          pillRef.current?.contains(active) ||
          isTextEditableElement(active)
        ) {
          return;
        }
        setVisible(false);
      }, 120);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    const handleMove = (clientX: number, clientY: number) => {
      if (dragRef.current) {
        const dx = clientX - dragRef.current.startX;
        const dy = clientY - dragRef.current.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          dragRef.current.moved = true;
        }
        const maxW = minimized ? 130 : size.w;
        const maxH = minimized ? 44 : size.h;
        const nextX = clamp(dragRef.current.origX + dx, 4, Math.max(4, window.innerWidth - maxW - 4));
        const nextY = clamp(dragRef.current.origY + dy, 4, Math.max(4, window.innerHeight - maxH - 4));
        setPos({ x: nextX, y: nextY });
      } else if (resizeRef.current) {
        const dx = clientX - resizeRef.current.startX;
        const dy = clientY - resizeRef.current.startY;
        const nextW = clamp(resizeRef.current.origW + dx, 250, Math.min(640, window.innerWidth - pos.x - 4));
        const nextH = clamp(resizeRef.current.origH + dy, 175, Math.min(380, window.innerHeight - pos.y - 4));
        setSize({ w: nextW, h: nextH });
      }
    };
    const onPointerMove = (e: PointerEvent) => handleMove(e.clientX, e.clientY);
    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (!dragRef.current && !resizeRef.current) return;
      const t = e.touches[0];
      if (!t) return;
      if (e.cancelable) e.preventDefault();
      handleMove(t.clientX, t.clientY);
    };
    const onPointerUp = () => {
      if (dragRef.current || resizeRef.current) {
        const wasPillTap = minimized && dragRef.current && !dragRef.current.moved;
        dragRef.current = null;
        resizeRef.current = null;
        persistLayout(pos, size);
        if (wasPillTap) {
          setMinimized(false);
        }
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onPointerUp);
    window.addEventListener('touchcancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onPointerUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onPointerUp);
      window.removeEventListener('touchcancel', onPointerUp);
    };
  }, [pos, size, minimized, persistLayout]);

  function getActiveInput(): HTMLInputElement | HTMLTextAreaElement | null {
    const el = activeInputRef.current;
    if (el && document.contains(el) && isTextEditableElement(el)) return el;
    if (isTextEditableElement(document.activeElement)) {
      activeInputRef.current = document.activeElement;
      return document.activeElement;
    }
    return null;
  }

  function insertText(char: string) {
    const el = getActiveInput();
    if (!el) return;
    el.focus();
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + char + el.value.slice(end);
    dispatchNativeValue(el, next);
    const nextCaret = start + char.length;
    try {
      el.setSelectionRange(nextCaret, nextCaret);
    } catch {}
    if (shift) setShift(false);
  }

  function handleBackspace() {
    const el = getActiveInput();
    if (!el) return;
    el.focus();
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    if (start !== end) {
      const next = el.value.slice(0, start) + el.value.slice(end);
      dispatchNativeValue(el, next);
      try {
        el.setSelectionRange(start, start);
      } catch {}
      return;
    }
    if (start === 0) return;
    const next = el.value.slice(0, start - 1) + el.value.slice(start);
    dispatchNativeValue(el, next);
    try {
      el.setSelectionRange(start - 1, start - 1);
    } catch {}
  }

  function handleClear() {
    const el = getActiveInput();
    if (!el) return;
    el.focus();
    dispatchNativeValue(el, '');
  }

  function handleEnter() {
    const el = getActiveInput();
    if (!el) return;
    el.focus();
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
    );
    el.dispatchEvent(
      new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true })
    );
  }

  function toggleMode(targetMode?: KeyboardMode) {
    setMode((prev) => {
      const next: KeyboardMode =
        targetMode ?? (prev === 'numbers' ? 'letters' : 'numbers');
      setSize((prevSize) => {
        const nextW =
          next === 'letters' || next === 'symbols'
            ? clamp(Math.max(prevSize.w, 396), 340, Math.min(640, window.innerWidth - 16))
            : clamp(Math.min(prevSize.w, 300), 250, Math.min(640, window.innerWidth - 16));
        setPos((prevPos) => ({
          x: clamp(prevPos.x, 4, Math.max(4, window.innerWidth - nextW - 4)),
          y: prevPos.y,
        }));
        return { w: nextW, h: prevSize.h };
      });
      return next;
    });
  }

  if (!visible) return null;

  if (minimized) {
    return (
      <button
        ref={pillRef}
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y, moved: false };
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (!t || dragRef.current) return;
          dragRef.current = { startX: t.clientX, startY: t.clientY, origX: pos.x, origY: pos.y, moved: false };
        }}
        style={{ left: pos.x, top: pos.y, touchAction: 'none' }}
        className="fixed z-50 print:hidden inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-lg backdrop-blur hover:border-brand-blue hover:text-brand-blue cursor-grab active:cursor-grabbing select-none"
        title="Drag to move or tap to restore Keyboard"
      >
        <Keyboard className="h-3.5 w-3.5 text-brand-blue" />
        <span>Keyboard</span>
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ left: pos.x, top: pos.y, width: size.w, height: size.h }}
      onPointerDown={(e) => e.preventDefault()}
      className="fixed z-50 print:hidden flex flex-col rounded-xl border border-slate-300 bg-slate-100/95 shadow-2xl backdrop-blur select-none overflow-hidden"
    >
      {/* Drag Header */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y, moved: false };
        }}
        onTouchStart={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const t = e.touches[0];
          if (!t || dragRef.current) return;
          dragRef.current = { startX: t.clientX, startY: t.clientY, origX: pos.x, origY: pos.y, moved: false };
        }}
        style={{ touchAction: 'none' }}
        className="flex items-center justify-between gap-2 bg-slate-800 px-2.5 py-1.5 text-white cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          <GripHorizontal className="h-3.5 w-3.5 text-slate-400" />
          <span>
            {mode === 'numbers' ? '123 Keypad' : mode === 'symbols' ? 'Symbols' : 'ABC Keyboard'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleMode()}
            className="rounded bg-brand-blue px-2 py-0.5 text-[10px] font-bold text-white hover:bg-blue-600 cursor-pointer"
            title="Switch between Numbers and Letters"
          >
            {mode === 'numbers' ? 'ABC' : '123'}
          </button>
          <button
            type="button"
            onClick={() => toggleMode(mode === 'symbols' ? 'letters' : 'symbols')}
            className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-100 hover:bg-slate-600 cursor-pointer"
            title="Symbols"
          >
            #+=
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="rounded p-0.5 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
            title="Minimize Keyboard"
            aria-label="Minimize Keyboard"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="rounded p-0.5 text-slate-300 hover:bg-rose-600 hover:text-white cursor-pointer"
            title="Close Keyboard"
            aria-label="Close Keyboard"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Keys Area */}
      <div className="flex-1 min-h-0 p-1.5 flex flex-col gap-1">
        {mode === 'numbers' ? (
          <div className="flex-1 grid grid-cols-4 gap-1">
            <div className="col-span-3 grid grid-rows-4 gap-1">
              {NUMBER_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-3 gap-1">
                  {row.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => insertText(k)}
                      className="rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-900 shadow-2xs hover:bg-slate-50 active:scale-[0.97] cursor-pointer"
                    >
                      {k}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="grid grid-rows-4 gap-1">
              <button
                type="button"
                onClick={handleBackspace}
                className="flex items-center justify-center rounded-lg border border-slate-300 bg-slate-200 text-slate-800 hover:bg-slate-300 active:scale-[0.97] cursor-pointer"
                title="Backspace"
              >
                <Delete className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="rounded-lg border border-slate-300 bg-slate-200 text-[11px] font-bold text-slate-800 hover:bg-slate-300 active:scale-[0.97] cursor-pointer"
              >
                CLR
              </button>
              <button
                type="button"
                onClick={() => toggleMode()}
                className="rounded-lg border border-blue-200 bg-blue-50 text-[11px] font-bold text-brand-blue hover:bg-blue-100 active:scale-[0.97] cursor-pointer"
              >
                ABC
              </button>
              <button
                type="button"
                onClick={handleEnter}
                className="rounded-lg bg-brand-blue text-[11px] font-bold text-white hover:bg-blue-700 active:scale-[0.97] cursor-pointer"
              >
                ENT
              </button>
            </div>
          </div>
        ) : mode === 'symbols' ? (
          <div className="flex-1 grid grid-rows-4 gap-1">
            {SYMBOL_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex gap-1">
                {row.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => insertText(sym)}
                    className="flex-1 min-w-0 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-900 shadow-2xs hover:bg-slate-50 active:scale-[0.97] cursor-pointer"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            ))}
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => toggleMode('letters')}
                className="px-2 rounded-md border border-blue-200 bg-blue-50 text-[10px] font-bold text-brand-blue hover:bg-blue-100 cursor-pointer"
              >
                ABC
              </button>
              <button
                type="button"
                onClick={() => toggleMode('numbers')}
                className="px-2 rounded-md border border-slate-300 bg-slate-200 text-[10px] font-bold text-slate-800 hover:bg-slate-300 cursor-pointer"
              >
                123
              </button>
              <button
                type="button"
                onClick={() => insertText(' ')}
                className="flex-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Space
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                className="px-2 flex items-center justify-center rounded-md border border-slate-300 bg-slate-200 text-slate-800 hover:bg-slate-300 cursor-pointer"
                title="Backspace"
              >
                <Delete className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleEnter}
                className="px-3 rounded-md bg-brand-blue text-[10px] font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                Enter
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 grid grid-rows-4 gap-1">
            {LETTER_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex gap-1">
                {rIdx === 2 && (
                  <button
                    type="button"
                    onClick={() => setShift((s) => !s)}
                    className={`px-2 rounded-md border text-[10px] font-bold cursor-pointer ${
                      shift
                        ? 'border-brand-blue bg-brand-blue text-white'
                        : 'border-slate-300 bg-slate-200 text-slate-800'
                    }`}
                  >
                    ⇧
                  </button>
                )}
                {row.map((ch) => {
                  const display = shift ? ch.toUpperCase() : ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => insertText(display)}
                      className="flex-1 min-w-0 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-900 shadow-2xs hover:bg-slate-50 active:scale-[0.97] cursor-pointer"
                    >
                      {display}
                    </button>
                  );
                })}
                {rIdx === 2 && (
                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="px-2 flex items-center justify-center rounded-md border border-slate-300 bg-slate-200 text-slate-800 hover:bg-slate-300 cursor-pointer"
                    title="Backspace"
                  >
                    <Delete className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => toggleMode('numbers')}
                className="px-2.5 rounded-md border border-blue-200 bg-blue-50 text-[10px] font-bold text-brand-blue hover:bg-blue-100 cursor-pointer"
              >
                123
              </button>
              <button
                type="button"
                onClick={() => toggleMode('symbols')}
                className="px-2 rounded-md border border-slate-300 bg-slate-200 text-[10px] font-bold text-slate-800 hover:bg-slate-300 cursor-pointer"
              >
                #+=
              </button>
              <button
                type="button"
                onClick={() => insertText(' ')}
                className="flex-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Space
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="px-2 rounded-md border border-slate-300 bg-slate-200 text-[10px] font-bold text-slate-800 hover:bg-slate-300 cursor-pointer"
              >
                CLR
              </button>
              <button
                type="button"
                onClick={handleEnter}
                className="px-3 rounded-md bg-brand-blue text-[10px] font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                Enter
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Right Resize Handle */}
      <div
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          resizeRef.current = { startX: e.clientX, startY: e.clientY, origW: size.w, origH: size.h };
        }}
        onTouchStart={(e) => {
          e.stopPropagation();
          const t = e.touches[0];
          if (!t || resizeRef.current) return;
          resizeRef.current = { startX: t.clientX, startY: t.clientY, origW: size.w, origH: size.h };
        }}
        style={{ touchAction: 'none' }}
        title="Drag to resize"
        className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-400 hover:text-slate-700"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
