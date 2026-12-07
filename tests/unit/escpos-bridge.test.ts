import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { buildEscPosBytes, formatInvoiceNumber, printThermalReceiptIframe } from '../../src/lib/hardware/escpos-bridge';

describe('escpos-bridge printing reliability', () => {
  const originalNavigator = globalThis.navigator;
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true });
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true });
    globalThis.fetch = originalFetch;
  });

  it('normalizes legacy and daily invoice numbers', () => {
    expect(formatInvoiceNumber('UKS-20261207-001')).toBe('INV-261207-001');
    expect(formatInvoiceNumber('INV-261207-042')).toBe('INV-261207-042');
  });

  it('builds ESC/POS payload with payment method, provider ref, and balance', () => {
    const bytes = buildEscPosBytes({
      storeName: 'UK Super',
      branchName: 'Main Branch',
      receiptNumber: 'INV-261207-001',
      createdAt: '2026-12-07T08:00:00.000Z',
      currency: 'LKR',
      lines: [{ name: 'Milk 1L', quantity: 2, unitPrice: 450, lineTotal: 900 }],
      subtotal: 900,
      discountAmount: 0,
      total: 900,
      tenders: [{ method: 'uber', amount: 900 }],
      cashTendered: 900,
      changeDue: 0,
      providerInvoiceNumber: '#UB-9001',
    });
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('INV-261207-001');
    expect(text).toContain('Paid by UBER');
    expect(text).toContain('#UB-9001');
    expect(text).toContain('Billed with Stackies');
  });

  it('chunks WebUSB output into 512-byte transfers and falls back to in-page print on USB stall', async () => {
    const transferOut = vi.fn()
      .mockResolvedValueOnce({ status: 'ok', bytesWritten: 512 })
      .mockResolvedValueOnce({ status: 'stall', bytesWritten: 0 });
    const close = vi.fn().mockResolvedValue(undefined);
    const fakeDevice = {
      vendorId: 0x0483,
      productId: 0x5740,
      productName: 'Xprinter',
      opened: true,
      configuration: {
        interfaces: [
          {
            interfaceNumber: 1,
            alternate: {
              interfaceClass: 7,
              alternateSetting: 0,
              endpoints: [{ direction: 'out', type: 'bulk', endpointNumber: 2 }],
            },
          },
        ],
      },
      open: vi.fn(),
      selectConfiguration: vi.fn(),
      claimInterface: vi.fn().mockResolvedValue(undefined),
      selectAlternateInterface: vi.fn(),
      transferOut,
      close,
    };

    const listeners = new Map<string, Array<(ev?: unknown) => void>>();
    const classSet = new Set<string>();
    const printRoot = {
      id: '',
      innerHTML: '',
      remove: vi.fn(),
      querySelectorAll: () => [],
    };
    const fakeBody = {
      classList: {
        add: (c: string) => classSet.add(c),
        remove: (c: string) => classSet.delete(c),
      },
      appendChild: vi.fn(),
    };

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('No bridge')) as typeof fetch;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        usb: {
          addEventListener: vi.fn(),
          getDevices: vi.fn().mockResolvedValue([fakeDevice]),
        },
        userActivation: { isActive: true },
      },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        body: fakeBody,
        getElementById: () => null,
        createElement: () => ({ ...printRoot }),
      },
    });
    const printSpy = vi.fn(() => {
      for (const cb of listeners.get('afterprint') || []) cb();
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: { getItem: () => null, setItem: vi.fn() },
        addEventListener: (name: string, cb: (ev?: unknown) => void) => {
          listeners.set(name, [...(listeners.get(name) || []), cb]);
        },
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        print: printSpy,
      },
    });
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof requestAnimationFrame;

    const manyLines = Array.from({ length: 20 }, (_, i) => ({
      name: `Test Product Item ${i + 1}`,
      quantity: 1,
      unitPrice: 100,
      lineTotal: 100,
    }));

    const res = await printThermalReceiptIframe({
      storeName: 'UK Super',
      branchName: 'Main',
      receiptNumber: 'INV-261207-002',
      createdAt: '2026-12-07T08:00:00.000Z',
      currency: 'LKR',
      lines: manyLines,
      subtotal: 2000,
      discountAmount: 0,
      total: 2000,
    });

    expect(fakeDevice.claimInterface).toHaveBeenCalledWith(1);
    expect(transferOut).toHaveBeenCalledWith(2, expect.any(Uint8Array));
    expect(close).toHaveBeenCalled();
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ method: 'browser', activationLost: false });
    expect(classSet.has('stackies-printing')).toBe(false);
  });
});
