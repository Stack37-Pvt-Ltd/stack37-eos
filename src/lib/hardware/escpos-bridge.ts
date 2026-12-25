// ESC/POS Thermal Receipt & RJ11 Cash Drawer Bridge (Plane 5: TASK-5.1.1 & TASK-5.2.3)

export function formatInvoiceNumber(raw: string): string {
  const m8 = raw.match(/^[A-Za-z]+-(\d{8})-0*(\d+)$/);
  if (m8) {
    return `INV-${m8[1].slice(2)}-${m8[2].padStart(3, '0')}`;
  }
  const m6 = raw.match(/^[A-Za-z]+-(\d{6})-0*(\d+)$/);
  if (m6) {
    return `INV-${m6[1]}-${m6[2].padStart(3, '0')}`;
  }
  return raw.replace(/^UKS-/i, 'INV-');
}

export function buildEbillUrl(tenantSlug: string, receiptNumber: string, randomSuffix?: string): string {
  const suffix = randomSuffix || String(Math.floor(100 + Math.random() * 900));
  return `https://stackies.stack37.com/${encodeURIComponent(tenantSlug)}/${formatInvoiceNumber(receiptNumber)}${suffix}`;
}

export type EscPosReceiptPayload = {
  storeName: string;
  branchName: string;
  storeAddress?: string;
  storePhone?: string;
  logoUrl?: string;
  receiptNumber: string;
  createdAt: string;
  currency: string;
  lines: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  discountAmount: number;
  loyaltyPointsRedeemed?: number;
  storeCreditUsed?: number;
  total: number;
  customerName?: string | null;
  customerPhone?: string | null;
  tenders?: Array<{ method: string; amount: number }>;
  cashTendered?: number | null;
  changeDue?: number | null;
  providerInvoiceNumber?: string | null;
  chequeNumber?: string | null;
  chequeBank?: string | null;
  chequeDate?: string | null;
  paperWidth?: 80 | 58;
  openDrawer?: boolean;
  bottomMarginMm?: number;
};

const ESC = 0x1b;
const GS = 0x1d;

export function buildEscPosBytes(payload: EscPosReceiptPayload): Uint8Array {
  const cols = payload.paperWidth === 58 ? 32 : 48;
  const divider = '-'.repeat(cols);
  const encoder = new TextEncoder();
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushLine = (text = '') => {
    const encoded = encoder.encode(`${text}\n`);
    chunks.push(...encoded);
  };
  const padLR = (left: string, right: string) => {
    const space = Math.max(1, cols - left.length - right.length);
    return `${left.slice(0, Math.max(0, cols - right.length - 1))}${' '.repeat(space)}${right}`;
  };

  const invoiceNo = formatInvoiceNumber(payload.receiptNumber);
  const dateObj = new Date(payload.createdAt);
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(dateObj)
    .replace(/-/g, '/');
  const timeStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Colombo',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(dateObj);

  // Initialize printer
  pushBytes(ESC, 0x40);
  // Center align header
  pushBytes(ESC, 0x61, 0x01);
  if (!(payload.logoUrl && payload.storeName.toLowerCase().includes('uk'))) {
    pushBytes(ESC, 0x45, 0x01); // Bold on
    pushBytes(GS, 0x21, 0x11);  // Double width & height
    pushLine(payload.storeName.toUpperCase());
    pushBytes(GS, 0x21, 0x00);  // Normal size
    pushBytes(ESC, 0x45, 0x00); // Bold off
  }
  if (payload.branchName && payload.branchName.toLowerCase() !== 'headquarters') {
    pushLine(payload.branchName);
  }
  if (payload.storeAddress?.trim()) {
    pushLine(payload.storeAddress.trim());
  }
  if (payload.storePhone?.trim()) {
    const phones = payload.storePhone.split('/').map((p) => p.trim()).filter(Boolean);
    for (const p of phones) {
      pushLine(p);
    }
  }
  if (payload.storeName.toLowerCase().includes('uk')) {
    pushLine('Open: 10 AM - 11 PM');
  }
  pushLine('');

  // Left align invoice, date, customer & items
  pushBytes(ESC, 0x61, 0x00);
  pushBytes(ESC, 0x45, 0x01);
  pushLine(invoiceNo);
  pushBytes(ESC, 0x45, 0x00);
  pushLine(`${dateStr}, ${timeStr}`);
  const isReport = Boolean((payload as any).isReport);
  if (!isReport && payload.customerName) {
    pushLine(`Customer: ${payload.customerName}${payload.customerPhone ? ` (${payload.customerPhone})` : ''}`);
  }
  pushLine(divider);

  for (const line of payload.lines) {
    pushBytes(ESC, 0x45, 0x01);
    if (isReport) {
      pushLine(padLR(line.name.replace(/·/g, '-'), line.lineTotal.toFixed(2)));
    } else {
      pushLine(line.name.slice(0, cols));
      pushLine(padLR(`  ${line.quantity} x ${line.unitPrice.toFixed(2)}`, `${payload.currency} ${line.lineTotal.toFixed(2)}`));
    }
    pushBytes(ESC, 0x45, 0x00);
  }

  pushLine(divider);
  if (!isReport) {
    pushLine(padLR('Subtotal', `${payload.currency} ${payload.subtotal.toFixed(2)}`));
  }
  if (payload.discountAmount > 0) {
    const pct = payload.subtotal > 0 ? Math.round((payload.discountAmount / payload.subtotal) * 1000) / 10 : 0;
    const pctLabel = pct > 0 ? ` (${pct}%)` : '';
    pushLine(padLR(`Discount${pctLabel}`, `-${payload.currency} ${payload.discountAmount.toFixed(2)}`));
  }
  if ((payload.storeCreditUsed ?? 0) > 0) {
    pushLine(padLR('Store Credit', `-${payload.currency} ${(payload.storeCreditUsed ?? 0).toFixed(2)}`));
  }
  if ((payload.loyaltyPointsRedeemed ?? 0) > 0) {
    pushLine(padLR(`Loyalty (${payload.loyaltyPointsRedeemed} pts)`, `-${payload.currency} ${(payload.loyaltyPointsRedeemed ?? 0).toFixed(2)}`));
  }
  pushBytes(ESC, 0x45, 0x01);
  pushBytes(GS, 0x21, 0x01); // Double height for TOTAL
  pushLine(padLR('TOTAL', `${payload.currency} ${payload.total.toFixed(2)}`));
  pushBytes(GS, 0x21, 0x00);
  pushBytes(ESC, 0x45, 0x00);

  const tendersList = payload.tenders || [];
  const givenAmount =
    payload.cashTendered !== undefined && payload.cashTendered !== null && payload.cashTendered > 0
      ? payload.cashTendered
      : payload.total;
  const balanceAmount =
    payload.changeDue !== undefined && payload.changeDue !== null
      ? payload.changeDue
      : Math.max(0, Math.round((givenAmount - payload.total) * 100) / 100);

  if (!isReport) {
    if (tendersList.length > 1) {
      for (const t of tendersList) {
        const label = t.method === 'bank_transfer' ? 'TRANSFER' : t.method.toUpperCase();
        pushLine(padLR(`Paid by ${label}`, `(${payload.currency} ${Number(t.amount).toFixed(2)})`));
      }
    } else {
      const paidByLabel = tendersList.map((t) => (t.method === 'bank_transfer' ? 'TRANSFER' : t.method.toUpperCase())).join(' + ') || 'CASH';
      pushLine(padLR(`Paid by ${paidByLabel}`, `(${payload.currency} ${givenAmount.toFixed(2)})`));
    }
    if (payload.providerInvoiceNumber) {
      pushLine(padLR('Ref Invoice #', payload.providerInvoiceNumber));
    }
    if (payload.chequeNumber) {
      pushLine(padLR('Cheque #', payload.chequeNumber));
      if (payload.chequeBank) pushLine(padLR('Cheque Bank', payload.chequeBank));
      if (payload.chequeDate) pushLine(padLR('Cheque Date', payload.chequeDate));
    }
    pushLine(padLR('Balance', `${payload.currency} ${balanceAmount.toFixed(2)}`));
  }
  pushLine(divider);

  // Center align native ESC/POS Code 128 barcode + footer
  pushBytes(ESC, 0x61, 0x01);
  pushBytes(GS, 0x48, 0x02); // HRI below barcode
  pushBytes(GS, 0x68, 56);   // Barcode height
  pushBytes(GS, 0x77, 2);    // Barcode width
  const code128Data = `{B${invoiceNo}`;
  pushBytes(GS, 0x6b, 73, code128Data.length);
  for (let i = 0; i < code128Data.length; i++) {
    pushBytes(code128Data.charCodeAt(i));
  }
  pushLine('');
  if (!isReport) {
    pushBytes(ESC, 0x45, 0x01);
    pushLine('Thank you for shopping with us!');
    pushBytes(ESC, 0x45, 0x00);
  }
  pushLine('Billed with Stackies');
  // Feed lines so tear bar / auto-cutter never clips the bottom barcode
  const feedLines = Math.max(0, Math.min(20, Math.round((payload.bottomMarginMm ?? 10) / 3)));
  pushBytes(ESC, 0x64, feedLines);

  // Auto-cutter (GS V 66 0)
  pushBytes(GS, 0x56, 0x42, 0x00);

  // RJ11 24V Cash Drawer Kick (ESC p 0 25 250)
  if (payload.openDrawer) {
    pushBytes(ESC, 0x70, 0x00, 0x19, 0xfa);
  }

  return new Uint8Array(chunks);
}

export async function sendBytesViaWebSerial(bytes: Uint8Array, baudRate = 9600): Promise<boolean> {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.serial) return false;

  const port = await nav.serial.requestPort();
  await port.open({ baudRate });
  const writer = port.writable?.getWriter();
  if (!writer) {
    await port.close();
    return false;
  }
  try {
    await writer.write(bytes);
    return true;
  } finally {
    writer.releaseLock();
    await port.close();
  }
}

let lastLocalBridgeSucceeded = false;

export function hasCachedSilentPrinter(): boolean {
  return Boolean(webUsbDevice) || lastLocalBridgeSucceeded;
}

export async function sendToLocalPrintBridge(bytes: Uint8Array): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Bytes = btoa(binary);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 250);
    const res = await fetch('http://127.0.0.1:18181/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base64Bytes }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    lastLocalBridgeSucceeded = res.ok;
    return res.ok;
  } catch {
    lastLocalBridgeSucceeded = false;
    return false;
  }
}

export async function kickCashDrawerViaSerial(): Promise<boolean> {
  const drawerBytes = new Uint8Array([ESC, 0x70, 0x00, 0x19, 0xfa]);
  const bridged = await sendToLocalPrintBridge(drawerBytes);
  if (bridged) return true;
  return sendBytesViaWebSerial(drawerBytes);
}

const CODE128_PATTERNS = [
  '11011001100','11001101100','11001100110','10010011000','10010001100','10001001100',
  '10011001000','10011000100','10001100100','11001001000','11001000100','11000100100',
  '10110011100','10011011100','10011001110','10111001100','10011101100','10011100110',
  '11001110010','11001011100','11001001110','11011100100','11001110100','11101101110',
  '11101001100','11100101100','11100100110','11101100100','11100110100','11100110010',
  '11011011000','11011000110','11000110110','10100011000','10001011000','10001000110',
  '10110001000','10001101000','10001100010','11010001000','11000101000','11000100010',
  '10110111000','10110001110','10001101110','10111011000','10111000110','10001110110',
  '11101110110','11010001110','11000101110','11011101000','11011100010','11011101110',
  '11101011000','11101000110','11100010110','11101101000','11101100010','11100011010',
  '11101111010','11001000010','11110001010','10100110000','10100001100','10010110000',
  '10010000110','10000101100','10000100110','10110010000','10110000100','10011010000',
  '10011000010','10000110100','10000110010','11000010010','11001010000','11110111010',
  '11000010100','10001111010','10100111100','10010111100','10010011110','10111100100',
  '10011110100','10011110010','11110100100','11110010100','11110010010','11011011110',
  '11011110110','11110110110','10101111000','10100011110','10001011110','10111101000',
  '10111100010','11110101000','11110100010','10111011110','10111101110','11101011110',
  '11110101110','11010000100','11010010000','11010011100','1100011101011',
];

export function renderCode128Svg(text: string): string {
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < text.length; i++) {
    const code = Math.max(0, Math.min(94, text.charCodeAt(i) - 32));
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop
  const bits = codes.map((c) => CODE128_PATTERNS[c] || '').join('');
  let rects = '';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      rects += `<rect x="${i}" y="0" width="1" height="36" fill="#000"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length} 36" style="width:52mm;height:11mm;display:block;margin:6px auto 2px auto;" shape-rendering="crispEdges">${rects}</svg>`;
}

const logoDataUrlCache = new Map<string, string>();

async function resolveLogoDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url;
  const cached = logoDataUrlCache.get(url);
  if (cached) return cached;
  try {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return url;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
    if (dataUrl.startsWith('data:')) {
      logoDataUrlCache.set(url, dataUrl);
    }
    return dataUrl;
  } catch {
    return url;
  }
}

export async function preloadReceiptLogo(url?: string): Promise<void> {
  if (!url || typeof window === 'undefined') return;
  await resolveLogoDataUrl(url);
}

const SAVED_USB_PRINTER_KEY = 'stackies_webusb_printer';

type UsbEndpointMatch = {
  interfaceNumber: number;
  alternateSetting: number;
  outEndpointNumber: number;
  isPrinterClass: boolean;
};

let webUsbDevice: any = null;
let webUsbEndpointNumber: number | null = null;
let usbDisconnectListenerAttached = false;

function ensureUsbDisconnectListener() {
  if (usbDisconnectListenerAttached) return;
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.usb?.addEventListener) return;
  usbDisconnectListenerAttached = true;
  nav.usb.addEventListener('disconnect', (event: any) => {
    if (!webUsbDevice || event?.device === webUsbDevice) {
      webUsbDevice = null;
      webUsbEndpointNumber = null;
    }
  });
}

function readSavedUsbIds(): { vendorId: number; productId: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVED_USB_PRINTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.vendorId === 'number' && typeof parsed?.productId === 'number') {
      return { vendorId: parsed.vendorId, productId: parsed.productId };
    }
    return null;
  } catch {
    return null;
  }
}

function saveUsbIds(device: any) {
  if (typeof window === 'undefined' || !device) return;
  try {
    if (typeof device.vendorId === 'number' && typeof device.productId === 'number') {
      window.localStorage.setItem(
        SAVED_USB_PRINTER_KEY,
        JSON.stringify({ vendorId: device.vendorId, productId: device.productId })
      );
    }
  } catch {}
}

function findPrinterInterfaceAndEndpoint(device: any): UsbEndpointMatch | null {
  const configs = device?.configuration?.interfaces
    ? [device.configuration]
    : Array.isArray(device?.configurations)
      ? device.configurations
      : [];
  let fallback: UsbEndpointMatch | null = null;
  for (const cfg of configs) {
    const interfaces = Array.isArray(cfg?.interfaces) ? cfg.interfaces : [];
    for (const iface of interfaces) {
      const alternates = Array.isArray(iface?.alternates) && iface.alternates.length > 0
        ? iface.alternates
        : iface?.alternate
          ? [iface.alternate]
          : [];
      for (const alt of alternates) {
        const endpoints = Array.isArray(alt?.endpoints) ? alt.endpoints : [];
        const bulkOut =
          endpoints.find((ep: any) => ep.direction === 'out' && ep.type === 'bulk') ||
          endpoints.find((ep: any) => ep.direction === 'out');
        if (!bulkOut) continue;
        const match: UsbEndpointMatch = {
          interfaceNumber: iface.interfaceNumber ?? 0,
          alternateSetting: alt.alternateSetting ?? 0,
          outEndpointNumber: bulkOut.endpointNumber,
          isPrinterClass: alt.interfaceClass === 7,
        };
        if (match.isPrinterClass) return match;
        if (!fallback) fallback = match;
      }
    }
  }
  return fallback;
}

function pickPreferredUsbDevice(devices: any[]): any | null {
  if (!Array.isArray(devices) || devices.length === 0) return null;
  const saved = readSavedUsbIds();
  if (saved) {
    const exact = devices.find((d) => d.vendorId === saved.vendorId && d.productId === saved.productId);
    if (exact) return exact;
  }
  const printerClassDev = devices.find((d) => findPrinterInterfaceAndEndpoint(d)?.isPrinterClass);
  if (printerClassDev) return printerClassDev;
  const anyOutDev = devices.find((d) => Boolean(findPrinterInterfaceAndEndpoint(d)));
  return anyOutDev || devices[0];
}

async function hasPairedWebUsbDevice(): Promise<boolean> {
  if (webUsbDevice) return true;
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.usb) return false;
  try {
    const devices = await nav.usb.getDevices();
    return Boolean(pickPreferredUsbDevice(devices));
  } catch {
    return false;
  }
}

export async function getConnectedUsbPrinterLabel(): Promise<string | null> {
  ensureUsbDisconnectListener();
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.usb) return null;
  try {
    const dev = webUsbDevice || pickPreferredUsbDevice(await nav.usb.getDevices());
    if (!dev) return null;
    return dev.productName || dev.manufacturerName || 'USB Printer';
  } catch {
    return null;
  }
}

function withUsbTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(label)), ms)),
  ]);
}

async function openAndClaimUsbPrinter(device: any): Promise<UsbEndpointMatch | null> {
  if (!device.opened) {
    await withUsbTimeout(device.open(), 3500, 'WebUSB open timeout');
  }
  if (device.configuration === null) {
    const firstConfigValue = device.configurations?.[0]?.configurationValue ?? 1;
    await withUsbTimeout(device.selectConfiguration(firstConfigValue), 3500, 'WebUSB config timeout');
  }
  const target = findPrinterInterfaceAndEndpoint(device);
  if (!target) return null;
  await withUsbTimeout(device.claimInterface(target.interfaceNumber), 3500, 'WebUSB claim timeout');
  if (target.alternateSetting !== 0 && typeof device.selectAlternateInterface === 'function') {
    await withUsbTimeout(
      device.selectAlternateInterface(target.interfaceNumber, target.alternateSetting),
      3500,
      'WebUSB alternate timeout'
    );
  }
  return target;
}

async function writeWebUsbChunked(device: any, endpointNumber: number, bytes: Uint8Array): Promise<void> {
  const CHUNK_SIZE = 512;
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    const chunk = bytes.subarray(offset, Math.min(offset + CHUNK_SIZE, bytes.length));
    const res = await withUsbTimeout<{ status?: string } | undefined>(
      device.transferOut(endpointNumber, chunk),
      3500,
      'WebUSB transfer timeout'
    );
    if (res && typeof res.status === 'string' && res.status !== 'ok') {
      throw new Error(`WebUSB transfer ${res.status}`);
    }
  }
}

export type WebUsbConnectResult = {
  ok: boolean;
  cancelled?: boolean;
  label?: string;
  message?: string;
};

export async function connectWebUsbPrinter(): Promise<WebUsbConnectResult> {
  ensureUsbDisconnectListener();
  if (typeof navigator === 'undefined' || !(navigator as any).usb) {
    return {
      ok: false,
      message: 'WebUSB is unavailable in this browser. System browser print will be used.',
    };
  }
  try {
    const device = await (navigator as any).usb.requestDevice({ filters: [] });
    if (!device) return { ok: false, cancelled: true };
    const target = await openAndClaimUsbPrinter(device);
    if (!target) {
      return {
        ok: false,
        message: 'Selected USB device has no thermal print output endpoint.',
      };
    }
    webUsbDevice = device;
    webUsbEndpointNumber = target.outEndpointNumber;
    saveUsbIds(device);
    const label = device.productName || device.manufacturerName || 'USB Printer';
    return { ok: true, label };
  } catch (err: any) {
    webUsbDevice = null;
    webUsbEndpointNumber = null;
    if (err?.name === 'NotFoundError') {
      return { ok: false, cancelled: true };
    }
    if (err?.name === 'SecurityError' || err?.name === 'NetworkError' || err?.name === 'InvalidStateError') {
      return {
        ok: false,
        message: 'USB printer is locked by Windows driver or another Android app — using browser print.',
      };
    }
    return {
      ok: false,
      message: err?.message || 'Could not claim USB printer — using browser print.',
    };
  }
}

async function sendViaWebUSB(bytes: Uint8Array): Promise<boolean> {
  ensureUsbDisconnectListener();
  if (typeof navigator === 'undefined' || !(navigator as any).usb) return false;
  let device = webUsbDevice;
  try {
    if (device && device.opened && webUsbEndpointNumber !== null) {
      await writeWebUsbChunked(device, webUsbEndpointNumber, bytes);
      return true;
    }
    if (!device) {
      const devices = await (navigator as any).usb.getDevices();
      device = pickPreferredUsbDevice(devices);
      if (!device) return false;
    }
    const target = await openAndClaimUsbPrinter(device);
    if (!target) return false;
    await writeWebUsbChunked(device, target.outEndpointNumber, bytes);
    webUsbDevice = device;
    webUsbEndpointNumber = target.outEndpointNumber;
    saveUsbIds(device);
    return true;
  } catch {
    if (device && typeof device.close === 'function') {
      try {
        await device.close();
      } catch {}
    }
    webUsbDevice = null;
    webUsbEndpointNumber = null;
    return false;
  }
}

async function imageToEscPosRaster(url: string, maxWidthPx = 360): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || !url) return null;
  try {
    const dataUrl = await resolveLogoDataUrl(url);
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = dataUrl;
    });
    if (!img || img.width === 0 || img.height === 0) return null;

    const scale = Math.min(1, maxWidthPx / img.width);
    const w = Math.max(8, Math.floor((img.width * scale) / 8) * 8);
    const h = Math.max(8, Math.floor(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const bytesPerRow = w / 8;
    const raster = new Uint8Array(8 + bytesPerRow * h);
    // GS v 0 m xL xH yL yH
    raster[0] = 0x1d;
    raster[1] = 0x76;
    raster[2] = 0x30;
    raster[3] = 0x00;
    raster[4] = bytesPerRow & 0xff;
    raster[5] = (bytesPerRow >> 8) & 0xff;
    raster[6] = h & 0xff;
    raster[7] = (h >> 8) & 0xff;

    for (let y = 0; y < h; y++) {
      for (let xByte = 0; xByte < bytesPerRow; xByte++) {
        let b = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = xByte * 8 + bit;
          const idx = (y * w + x) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          if (lum < 160) {
            b |= 0x80 >> bit;
          }
        }
        raster[8 + y * bytesPerRow + xByte] = b;
      }
    }
    return raster;
  } catch {
    return null;
  }
}

export type PrintReceiptResult = {
  method: 'bridge' | 'webusb' | 'browser';
  activationLost?: boolean;
};

let currentPrintJobId = 0;
let currentPrintCleanupTimer: ReturnType<typeof setTimeout> | null = null;

async function printHtmlInPage(receiptFragmentHtml: string): Promise<{ activationLost: boolean }> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { activationLost: false };
  }

  const jobId = ++currentPrintJobId;
  if (currentPrintCleanupTimer) {
    clearTimeout(currentPrintCleanupTimer);
    currentPrintCleanupTimer = null;
  }

  window.dispatchEvent(new Event('stackies-before-print'));

  const existing = document.getElementById('stackies-print-root');
  if (existing) existing.remove();

  const root = document.createElement('div');
  root.id = 'stackies-print-root';
  root.innerHTML = receiptFragmentHtml;
  document.body.appendChild(root);
  document.body.classList.add('stackies-printing');

  const imgs = Array.from(root.querySelectorAll('img'));
  const pendingImgs = imgs.filter((img) => !img.complete);
  if (pendingImgs.length > 0) {
    const waitForImages = Promise.all(
      pendingImgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          })
      )
    );
    await Promise.race([waitForImages, new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
  }
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  let cleaned = false;
  let didAfterPrint = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    didAfterPrint = true;
    window.removeEventListener('afterprint', cleanup);
    try {
      root.remove();
    } catch {}
    if (jobId === currentPrintJobId) {
      if (currentPrintCleanupTimer) {
        clearTimeout(currentPrintCleanupTimer);
        currentPrintCleanupTimer = null;
      }
      document.body.classList.remove('stackies-printing');
      window.dispatchEvent(new Event('stackies-after-print'));
    }
  };

  window.addEventListener('afterprint', cleanup, { once: true });
  // Long 60s safety net so Android's async print spooler is never aborted mid-print
  currentPrintCleanupTimer = setTimeout(cleanup, 60000);

  const userActivation = (navigator as any)?.userActivation;
  const wasInactive = userActivation ? userActivation.isActive === false : false;
  const t0 = Date.now();
  window.print();
  const elapsed = Date.now() - t0;
  const activationLost = wasInactive && !didAfterPrint && elapsed < 120;
  return { activationLost };
}

// Permanent 80mm Thermal Receipt Printer: tries Silent Local Print Bridge, then WebUSB, then in-page @media print
export async function printThermalReceiptIframe(
  payload: EscPosReceiptPayload,
  preOpenedPrintWin?: Window | null
): Promise<PrintReceiptResult> {
  if (typeof document === 'undefined') return { method: 'browser' };
  if (preOpenedPrintWin && !preOpenedPrintWin.closed) {
    try {
      preOpenedPrintWin.close();
    } catch {}
  }

  const escPosBytes = buildEscPosBytes(payload);
  const sentToBridge = await sendToLocalPrintBridge(escPosBytes);
  if (sentToBridge) return { method: 'bridge' };

  const usbReady = await hasPairedWebUsbDevice();
  if (usbReady) {
    let usbBytes = escPosBytes;
    if (payload.logoUrl) {
      const logoRaster = await imageToEscPosRaster(payload.logoUrl);
      if (logoRaster) {
        // Prepend center-align + logo raster + line feed before ESC @ (or after ESC @)
        const prefix = new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01]);
        const lf = new Uint8Array([0x0a]);
        const combined = new Uint8Array(prefix.length + logoRaster.length + lf.length + escPosBytes.length);
        combined.set(prefix, 0);
        combined.set(logoRaster, prefix.length);
        combined.set(lf, prefix.length + logoRaster.length);
        combined.set(escPosBytes, prefix.length + logoRaster.length + lf.length);
        usbBytes = combined;
      }
    }

    const sentToUsb = await sendViaWebUSB(usbBytes);
    if (sentToUsb) return { method: 'webusb' };
  }

  const fragmentHtml = await buildThermalReceiptHtml(payload);
  const { activationLost } = await printHtmlInPage(fragmentHtml);
  return { method: 'browser', activationLost };
}

export async function buildThermalReceiptHtml(payload: EscPosReceiptPayload): Promise<string> {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const rowsHtml = payload.lines
    .map(
      (l) => `
      <tr>
        <td style="padding:3px 0;vertical-align:top;">
          <div style="font-weight:700;font-size:12px;color:#000;">${esc(l.name)}</div>
          ${(payload as any).isReport ? '' : `<div style="font-size:11px;font-weight:700;color:#000;">${l.quantity} x ${l.unitPrice.toFixed(2)}</div>`}
        </td>
        <td style="padding:3px 0;text-align:right;vertical-align:top;white-space:nowrap;font-weight:700;font-size:12px;color:#000;">
          ${l.lineTotal.toFixed(2)}
        </td>
      </tr>`
    )
    .join('');

  const invoiceNo = formatInvoiceNumber(payload.receiptNumber);
  const storeAddress = payload.storeAddress || '';
  const storePhone = payload.storePhone || '';
  const logoSrc = payload.logoUrl ? await resolveLogoDataUrl(payload.logoUrl) : '';
  const tendersList = payload.tenders || [];
  const paidByLabel = tendersList.map((t) => (t.method === 'bank_transfer' ? 'TRANSFER' : t.method.toUpperCase())).join(' + ') || 'CASH';
  const givenAmount = payload.cashTendered != null && payload.cashTendered > 0
    ? payload.cashTendered
    : tendersList.reduce((s, t) => s + t.amount, 0) || payload.total;
  const balanceAmount = payload.changeDue != null && payload.changeDue >= 0
    ? payload.changeDue
    : Math.max(0, Math.round((givenAmount - payload.total) * 100) / 100);
  const paidByRowsHtml =
    tendersList.length > 1
      ? tendersList
          .map((t) => {
            const label = t.method === 'bank_transfer' ? 'TRANSFER' : t.method.toUpperCase();
            return `<tr><td style="font-size:11px;">Paid by ${esc(label)}</td><td style="text-align:right;font-size:11px;font-weight:400;">(${esc(payload.currency)} ${esc(Number(t.amount).toFixed(2))})</td></tr>`;
          })
          .join('')
      : `<tr><td style="font-size:11px;">Paid by ${esc(paidByLabel)}</td><td style="text-align:right;font-size:11px;font-weight:400;">(${esc(payload.currency)} ${esc(givenAmount.toFixed(2))})</td></tr>`;

  const bottomMarginMm = typeof payload.bottomMarginMm === 'number' && Number.isFinite(payload.bottomMarginMm) ? payload.bottomMarginMm : 24;
  const fragmentHtml = `
  <div style="font-weight:700;color:#000;">
  <div style="text-align:center;">
    ${logoSrc ? `<img src="${esc(logoSrc)}" alt="${esc(payload.storeName)}" style="max-width:44mm;max-height:26mm;margin:0 auto 4px auto;display:block;filter:grayscale(100%) contrast(200%);" />` : ''}
    ${logoSrc && payload.storeName.toLowerCase().includes('uk') ? '' : `<div style="font-size:16px;letter-spacing:0.2px;">${esc(payload.storeName)}</div>`}
    ${payload.branchName && payload.branchName.toLowerCase() !== 'headquarters' ? `<div style="font-size:12px;">${esc(payload.branchName)}</div>` : ''}
    ${storeAddress ? `<div style="font-size:11px;">${esc(storeAddress)}</div>` : ''}
    ${
      storePhone
        ? storePhone
            .split('/')
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => `<div style="font-size:11px;">${esc(p)}</div>`)
            .join('')
        : ''
    }
    ${payload.storeName.toLowerCase().includes('uk') ? `<div style="font-size:11px;">Open: 10 AM - 11 PM</div>` : ''}
  </div>
  <div style="margin-top:34px;font-size:12px;">${esc(invoiceNo)}</div>
  <div style="font-size:11px;">${esc(
    (() => {
      const d = new Date(payload.createdAt);
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Colombo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .format(d)
        .replace(/-/g, '/');
      const timeStr = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Colombo',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(d);
      return `${dateStr}, ${timeStr}`;
    })()
  )}</div>
  ${!(payload as any).isReport && payload.customerName ? `<div style="margin-top:2px;font-size:11px;">Customer: ${esc(payload.customerName)}</div>` : ''}
  </div>
  <div style="border-top:1.5px dashed #000;margin:6px 0;"></div>
  <table style="width:100%;border-collapse:collapse;">${rowsHtml}</table>
  <div style="border-top:1.5px dashed #000;margin:6px 0;"></div>
  <table style="width:100%;border-collapse:collapse;font-weight:700;color:#000;">
    ${(payload as any).isReport ? '' : `<tr><td>Subtotal</td><td style="text-align:right;">${esc(payload.currency)} ${payload.subtotal.toFixed(2)}</td></tr>`}
    ${
      payload.discountAmount > 0
        ? (() => {
            const pct =
              payload.subtotal > 0
                ? Math.round((payload.discountAmount / payload.subtotal) * 1000) / 10
                : 0;
            const pctLabel = pct > 0 ? ` (${pct}%)` : '';
            return `<tr><td>Discount${pctLabel}</td><td style="text-align:right;">-${esc(payload.currency)} ${payload.discountAmount.toFixed(2)}</td></tr>`;
          })()
        : ''
    }
    ${
      (payload.storeCreditUsed ?? 0) > 0
        ? `<tr><td>Store Credit</td><td style="text-align:right;">-${esc(payload.currency)} ${(payload.storeCreditUsed ?? 0).toFixed(2)}</td></tr>`
        : ''
    }
    ${
      (payload.loyaltyPointsRedeemed ?? 0) > 0
        ? `<tr><td>Loyalty (${payload.loyaltyPointsRedeemed} pts)</td><td style="text-align:right;">-${esc(payload.currency)} ${(payload.loyaltyPointsRedeemed ?? 0).toFixed(2)}</td></tr>`
        : ''
    }
    <tr style="font-size:15px;font-weight:700;color:#0f172a;"><td>TOTAL</td><td style="text-align:right;">${esc(payload.currency)} ${payload.total.toFixed(2)}</td></tr>
    ${(payload as any).isReport ? '' : paidByRowsHtml}
    ${payload.providerInvoiceNumber ? `<tr><td style="font-size:11px;">Provider Inv #</td><td style="text-align:right;font-size:11px;font-weight:400;">${esc(payload.providerInvoiceNumber)}</td></tr>` : ''}
    ${payload.chequeNumber ? `<tr><td style="font-size:11px;">Cheque #</td><td style="text-align:right;font-size:11px;font-weight:400;">${esc(payload.chequeNumber)}${payload.chequeBank ? ` (${esc(payload.chequeBank)})` : ''}</td></tr>` : ''}
    ${payload.chequeDate ? `<tr><td style="font-size:11px;">Cheque Date</td><td style="text-align:right;font-size:11px;">${esc(payload.chequeDate)}</td></tr>` : ''}
    ${(payload as any).isReport ? '' : `<tr><td style="font-size:12px;font-weight:400;">Balance</td><td style="text-align:right;font-size:12px;font-weight:400;">${esc(payload.currency)} ${balanceAmount.toFixed(2)}</td></tr>`}
  </table>
  <div style="border-top:1.5px dashed #000;margin:6px 0;"></div>
  ${(payload as any).isReport ? '' : `<div style="text-align:center;">
    ${renderCode128Svg(invoiceNo)}
    <div style="font-size:10px;font-weight:700;letter-spacing:0.5px;margin-bottom:6px;color:#000;">${esc(invoiceNo)}</div>
  </div>`}
  ${(payload as any).isReport ? '' : `<div style="text-align:center;font-size:12px;font-weight:700;color:#000;">Thank you for shopping with us!</div>`}
  <div style="text-align:center;font-size:10px;font-weight:700;margin-top:2px;color:#000;">Billed with Stackies</div>
  <div style="height:14mm;">&nbsp;</div>
  <div style="${bottomMarginMm >= 0 ? `height:${bottomMarginMm}mm;` : `margin-top:${bottomMarginMm}mm;height:0;overflow:hidden;`}display:flex;align-items:flex-end;justify-content:center;font-size:6px;line-height:1;color:#000;" aria-hidden="true">.</div>
  </div>`;

  return fragmentHtml;
}

export type ShiftClosingPayload = {
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
  logoUrl?: string;
  dateLabel: string;
  closedAt: string;
  currency: string;
  transactionCount: number;
  openingCash: number;
  cashSales: number;
  cashInDrawer: number;
  cardSales: number;
  bankTransferSales?: number;
  creditSales?: number;
  chequeSales?: number;
  uberSales: number;
  pickmeSales: number;
  voidedSales?: number;
  voidedCount?: number;
  voidedReceipts?: string[];
  totalSales: number;
  bottomMarginMm?: number;
};

export function buildShiftClosingEscPosBytes(payload: ShiftClosingPayload): Uint8Array {
  const cols = 48;
  const divider = '-'.repeat(cols);
  const encoder = new TextEncoder();
  const chunks: number[] = [];
  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushLine = (text = '') => chunks.push(...encoder.encode(`${text}\n`));
  const padLR = (left: string, right: string) => {
    const space = Math.max(1, cols - left.length - right.length);
    return `${left.slice(0, Math.max(0, cols - right.length - 1))}${' '.repeat(space)}${right}`;
  };
  const ESC = 0x1b;
  const GS = 0x1d;
  const closedAtStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(payload.closedAt));

  pushBytes(ESC, 0x40);
  pushBytes(ESC, 0x61, 0x01);
  pushBytes(ESC, 0x45, 0x01);
  pushLine(payload.storeName.toUpperCase());
  pushBytes(ESC, 0x45, 0x00);
  if (payload.storeAddress) pushLine(payload.storeAddress);
  if (payload.storePhone) pushLine(payload.storePhone);
  pushLine(divider);
  pushBytes(ESC, 0x45, 0x01);
  pushLine('SHIFT CLOSING REPORT');
  pushBytes(ESC, 0x45, 0x00);
  pushLine(`Shift Date: ${payload.dateLabel}`);
  pushLine(`Closed: ${closedAtStr}`);
  pushLine(divider);
  pushBytes(ESC, 0x61, 0x00);
  pushLine(padLR('Transactions', String(payload.transactionCount)));
  pushLine(padLR('Starting Balance', `${payload.currency} ${payload.openingCash.toFixed(2)}`));
  pushLine(padLR('Cash Sales', `${payload.currency} ${payload.cashSales.toFixed(2)}`));
  pushBytes(ESC, 0x45, 0x01);
  pushLine(padLR('Cash in Drawer', `${payload.currency} ${payload.cashInDrawer.toFixed(2)}`));
  pushBytes(ESC, 0x45, 0x00);
  pushLine(divider);
  pushLine(padLR('Card Sales', `${payload.currency} ${payload.cardSales.toFixed(2)}`));
  if ((payload.bankTransferSales ?? 0) > 0) pushLine(padLR('Account Transfer', `${payload.currency} ${(payload.bankTransferSales ?? 0).toFixed(2)}`));
  if ((payload.creditSales ?? 0) > 0) pushLine(padLR('Credit Sales', `${payload.currency} ${(payload.creditSales ?? 0).toFixed(2)}`));
  if ((payload.chequeSales ?? 0) > 0) pushLine(padLR('Cheque Sales', `${payload.currency} ${(payload.chequeSales ?? 0).toFixed(2)}`));
  pushLine(padLR('Uber Sales', `${payload.currency} ${payload.uberSales.toFixed(2)}`));
  pushLine(padLR('PickMe Sales', `${payload.currency} ${payload.pickmeSales.toFixed(2)}`));
  if ((payload.voidedCount ?? 0) > 0 || (payload.voidedSales ?? 0) > 0) {
    pushLine(padLR(`Voided (${payload.voidedCount ?? 0})`, `${payload.currency} ${(payload.voidedSales ?? 0).toFixed(2)}`));
    if (payload.voidedReceipts?.length) {
      pushLine(`Voided #: ${payload.voidedReceipts.join(', ')}`);
    }
  }
  pushBytes(ESC, 0x45, 0x01);
  pushLine(padLR('TOTAL SALES', `${payload.currency} ${payload.totalSales.toFixed(2)}`));
  pushBytes(ESC, 0x45, 0x00);
  pushLine(divider);
  pushBytes(ESC, 0x61, 0x01);
  pushLine('Billed with Stackies');
  const feedLines = Math.max(0, Math.min(20, Math.round((payload.bottomMarginMm ?? 24) / 3)));
  pushBytes(ESC, 0x64, feedLines);
  pushBytes(GS, 0x56, 0x42, 0x00);
  return new Uint8Array(chunks);
}

export async function printShiftClosingBill(payload: ShiftClosingPayload): Promise<void> {
  if (typeof document === 'undefined') return;

  const escPosBytes = buildShiftClosingEscPosBytes(payload);
  const sentToBridge = await sendToLocalPrintBridge(escPosBytes);
  if (sentToBridge) return;
  const usbReady = await hasPairedWebUsbDevice();
  if (usbReady) {
    const sentToUsb = await sendViaWebUSB(escPosBytes);
    if (sentToUsb) return;
  }
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const logoSrc = payload.logoUrl ? await resolveLogoDataUrl(payload.logoUrl) : '';
  const bottomMarginMm = typeof payload.bottomMarginMm === 'number' && Number.isFinite(payload.bottomMarginMm) ? payload.bottomMarginMm : 24;
  const closedAtStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(payload.closedAt));

  const fragmentHtml = `
  <div style="font-weight:700;color:#000;">
  <div style="text-align:center;">
    ${logoSrc ? `<img src="${esc(logoSrc)}" alt="${esc(payload.storeName)}" style="max-width:44mm;max-height:26mm;margin:0 auto 4px auto;display:block;filter:grayscale(100%) contrast(200%);" />` : ''}
    <div style="font-size:15px;font-weight:800;">${esc(payload.storeName)}</div>
    ${payload.storeAddress ? `<div style="font-size:11px;font-weight:700;">${esc(payload.storeAddress)}</div>` : ''}
    ${payload.storePhone ? `<div style="font-size:11px;font-weight:700;">${esc(payload.storePhone)}</div>` : ''}
  </div>
  <div style="border-top:1.5px dashed #000;margin:8px 0;"></div>
  <div style="text-align:center;font-size:14px;font-weight:800;letter-spacing:0.3px;">SHIFT CLOSING REPORT</div>
  <div style="text-align:center;font-size:11px;margin-top:2px;">Shift Date: ${esc(payload.dateLabel)}</div>
  <div style="text-align:center;font-size:11px;">Closed: ${esc(closedAtStr)}</div>
  <div style="border-top:1.5px dashed #000;margin:8px 0;"></div>
  <table style="width:100%;border-collapse:collapse;">
    <tr><td style="padding:2px 0;">Transactions</td><td style="padding:2px 0;text-align:right;font-weight:800;">${payload.transactionCount}</td></tr>
    <tr><td style="padding:2px 0;">Starting Balance</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.openingCash.toFixed(2)}</td></tr>
    <tr><td style="padding:2px 0;">Cash Sales</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.cashSales.toFixed(2)}</td></tr>
    <tr style="font-size:14px;font-weight:800;"><td style="padding:2px 0;">Cash in Drawer</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.cashInDrawer.toFixed(2)}</td></tr>
  </table>
  <div style="border-top:1.5px dashed #000;margin:8px 0;"></div>
  <table style="width:100%;border-collapse:collapse;">
    <tr><td style="padding:2px 0;">Card Sales</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.cardSales.toFixed(2)}</td></tr>
    ${(payload.bankTransferSales ?? 0) > 0 ? `<tr><td style="padding:2px 0;">Account Transfer</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${(payload.bankTransferSales ?? 0).toFixed(2)}</td></tr>` : ''}
    ${(payload.creditSales ?? 0) > 0 ? `<tr><td style="padding:2px 0;">Credit Sales</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${(payload.creditSales ?? 0).toFixed(2)}</td></tr>` : ''}
    ${(payload.chequeSales ?? 0) > 0 ? `<tr><td style="padding:2px 0;">Cheque Sales</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${(payload.chequeSales ?? 0).toFixed(2)}</td></tr>` : ''}
    <tr><td style="padding:2px 0;">Uber Sales</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.uberSales.toFixed(2)}</td></tr>
    <tr><td style="padding:2px 0;">PickMe Sales</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.pickmeSales.toFixed(2)}</td></tr>
    <tr style="font-size:14px;font-weight:800;"><td style="padding:2px 0;">TOTAL SALES</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${payload.totalSales.toFixed(2)}</td></tr>
    ${(payload.voidedCount ?? 0) > 0 || (payload.voidedSales ?? 0) > 0 ? `<tr><td style="padding:2px 0;">Voided (${payload.voidedCount ?? 0} ${payload.voidedCount === 1 ? 'bill' : 'bills'}, Excl.)</td><td style="padding:2px 0;text-align:right;">${esc(payload.currency)} ${(payload.voidedSales ?? 0).toFixed(2)}</td></tr>` : ''}
    ${payload.voidedReceipts?.length ? `<tr><td colspan="2" style="padding:1px 0 3px;font-size:10px;color:#444;">Voided #: ${esc(payload.voidedReceipts.join(', '))}</td></tr>` : ''}
  </table>
  <div style="border-top:1.5px dashed #000;margin:8px 0;"></div>
  <div style="text-align:center;font-size:11px;font-weight:700;">Billed with Stackies</div>
  <div style="${bottomMarginMm >= 0 ? `height:${bottomMarginMm}mm;` : `margin-top:${bottomMarginMm}mm;height:0;overflow:hidden;`}display:flex;align-items:flex-end;justify-content:center;font-size:6px;line-height:1;color:#000;" aria-hidden="true">.</div>
  </div>`;

  await printHtmlInPage(fragmentHtml);
}
