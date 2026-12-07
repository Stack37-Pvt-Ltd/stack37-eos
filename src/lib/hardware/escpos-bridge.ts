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
  if (payload.customerName) {
    pushLine(`Customer: ${payload.customerName}${payload.customerPhone ? ` (${payload.customerPhone})` : ''}`);
  }
  pushLine(divider);

  for (const line of payload.lines) {
    pushBytes(ESC, 0x45, 0x01);
    pushLine(line.name.slice(0, cols));
    pushLine(padLR(`  ${line.quantity} x ${line.unitPrice.toFixed(2)}`, `${payload.currency} ${line.lineTotal.toFixed(2)}`));
    pushBytes(ESC, 0x45, 0x00);
  }

  pushLine(divider);
  pushLine(padLR('Subtotal', `${payload.currency} ${payload.subtotal.toFixed(2)}`));
  if (payload.discountAmount > 0) {
    const pct = payload.subtotal > 0 ? Math.round((payload.discountAmount / payload.subtotal) * 1000) / 10 : 0;
    const pctLabel = pct > 0 ? ` (${pct}%)` : '';
    pushLine(padLR(`Discount${pctLabel}`, `-${payload.currency} ${payload.discountAmount.toFixed(2)}`));
  }
  pushBytes(ESC, 0x45, 0x01);
  pushBytes(GS, 0x21, 0x01); // Double height for TOTAL
  pushLine(padLR('TOTAL', `${payload.currency} ${payload.total.toFixed(2)}`));
  pushBytes(GS, 0x21, 0x00);
  pushBytes(ESC, 0x45, 0x00);

  const paidByLabel = (payload.tenders || []).map((t) => (t.method === 'bank_transfer' ? 'TRANSFER' : t.method.toUpperCase())).join(' + ') || 'CASH';
  const givenAmount =
    payload.cashTendered !== undefined && payload.cashTendered !== null && payload.cashTendered > 0
      ? payload.cashTendered
      : payload.total;
  const balanceAmount =
    payload.changeDue !== undefined && payload.changeDue !== null
      ? payload.changeDue
      : Math.max(0, Math.round((givenAmount - payload.total) * 100) / 100);

  pushLine(padLR(`Paid by ${paidByLabel}`, `(${payload.currency} ${givenAmount.toFixed(2)})`));
  if (payload.providerInvoiceNumber) {
    pushLine(padLR('Ref Invoice #', payload.providerInvoiceNumber));
  }
  if (payload.chequeNumber) {
    pushLine(padLR('Cheque #', payload.chequeNumber));
    if (payload.chequeBank) pushLine(padLR('Cheque Bank', payload.chequeBank));
    if (payload.chequeDate) pushLine(padLR('Cheque Date', payload.chequeDate));
  }
  pushLine(padLR('Balance', `${payload.currency} ${balanceAmount.toFixed(2)}`));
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
  pushBytes(ESC, 0x45, 0x01);
  pushLine('Thank you for shopping with us!');
  pushBytes(ESC, 0x45, 0x00);
  pushLine('Billed with Stackies');
  pushLine('');
  pushLine('');
  // Feed lines so tear bar / auto-cutter never clips the bottom barcode
  const feedLines = Math.max(5, Math.min(20, Math.round((payload.bottomMarginMm ?? 24) / 3)));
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
    const timer = setTimeout(() => controller.abort(), 500);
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

function renderCode128Svg(text: string): string {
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

let webUsbDevice: any = null;
let usbDisconnectListenerAttached = false;

function ensureUsbDisconnectListener() {
  if (usbDisconnectListenerAttached) return;
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.usb?.addEventListener) return;
  usbDisconnectListenerAttached = true;
  nav.usb.addEventListener('disconnect', (event: any) => {
    if (!webUsbDevice || event?.device === webUsbDevice) {
      webUsbDevice = null;
    }
  });
}

async function hasPairedWebUsbDevice(): Promise<boolean> {
  if (webUsbDevice) return true;
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.usb) return false;
  try {
    const devices = await nav.usb.getDevices();
    return Array.isArray(devices) && devices.length > 0;
  } catch {
    return false;
  }
}

function withUsbTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(label)), ms)),
  ]);
}

export async function connectWebUsbPrinter(): Promise<boolean> {
  ensureUsbDisconnectListener();
  if (typeof navigator === 'undefined' || !(navigator as any).usb) return false;
  try {
    const device = await (navigator as any).usb.requestDevice({ filters: [] });
    if (!device) return false;
    await withUsbTimeout(device.open(), 3500, 'WebUSB open timeout');
    if (device.configuration === null) {
      await device.selectConfiguration(1);
    }
    await withUsbTimeout(device.claimInterface(0), 3500, 'WebUSB claim timeout');
    webUsbDevice = device;
    return true;
  } catch {
    webUsbDevice = null;
    return false;
  }
}

async function sendViaWebUSB(bytes: Uint8Array): Promise<boolean> {
  ensureUsbDisconnectListener();
  if (typeof navigator === 'undefined' || !(navigator as any).usb) return false;
  try {
    let device = webUsbDevice;
    if (!device) {
      const devices = await (navigator as any).usb.getDevices();
      if (!devices || devices.length === 0) return false;
      device = devices[0];
    }
    if (!device.opened) {
      await withUsbTimeout(device.open(), 3500, 'WebUSB open timeout');
    }
    if (device.configuration === null) {
      await device.selectConfiguration(1);
    }
    await withUsbTimeout(device.claimInterface(0), 3500, 'WebUSB claim timeout');
    const iface = device.configuration.interfaces[0].alternate;
    const outEndpoint = iface.endpoints.find((ep: any) => ep.direction === 'out');
    if (!outEndpoint) return false;
    await withUsbTimeout(device.transferOut(outEndpoint.endpointNumber, bytes), 3500, 'WebUSB transfer timeout');
    webUsbDevice = device;
    return true;
  } catch {
    webUsbDevice = null;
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

// Permanent 80mm Thermal Receipt Printer: tries Silent Local Print Bridge, then WebUSB, then popup/iframe fallback
export async function printThermalReceiptIframe(
  payload: EscPosReceiptPayload,
  preOpenedPrintWin?: Window | null
): Promise<void> {
  if (typeof document === 'undefined') return;
  const closePreOpened = () => {
    if (preOpenedPrintWin && !preOpenedPrintWin.closed) {
      try {
        preOpenedPrintWin.close();
      } catch {}
    }
  };

  const escPosBytes = buildEscPosBytes(payload);
  const sentToBridge = await sendToLocalPrintBridge(escPosBytes);
  if (sentToBridge) {
    closePreOpened();
    return;
  }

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
    if (sentToUsb) {
      closePreOpened();
      return;
    }
  }

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const rowsHtml = payload.lines
    .map(
      (l) => `
      <tr>
        <td style="padding:3px 0;vertical-align:top;">
          <div style="font-weight:700;font-size:12px;color:#000;">${esc(l.name)}</div>
          <div style="font-size:11px;font-weight:600;color:#000;">${l.quantity} x ${l.unitPrice.toFixed(2)}</div>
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
  const paidByLabel = (payload.tenders || []).map((t) => (t.method === 'bank_transfer' ? 'TRANSFER' : t.method.toUpperCase())).join(' + ') || 'CASH';
  const givenAmount = payload.cashTendered != null && payload.cashTendered > 0
    ? payload.cashTendered
    : (payload.tenders || []).reduce((s, t) => s + t.amount, 0) || payload.total;
  const balanceAmount = payload.changeDue != null && payload.changeDue >= 0
    ? payload.changeDue
    : Math.max(0, Math.round((givenAmount - payload.total) * 100) / 100);

  const bottomMarginMm = typeof payload.bottomMarginMm === 'number' && payload.bottomMarginMm >= 0 ? payload.bottomMarginMm : 24;
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: 80mm auto; margin: 0; }
    @media print {
      @page { size: 80mm auto; margin: 0; }
      html, body { margin: 0 auto !important; padding-bottom: 20mm !important; }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      width: 72mm;
      margin: 0 auto;
      padding: 6mm 4mm 22mm 4mm;
      font-family: Arial, 'Segoe UI', Helvetica, sans-serif;
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.35;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .hr { border-top: 1.5px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    .tot { font-size: 15px; font-weight: 800; }
  </style>
</head>
<body>
  <div class="center">
    ${logoSrc ? `<img src="${esc(logoSrc)}" alt="${esc(payload.storeName)}" style="max-width:44mm;max-height:26mm;margin:0 auto 4px auto;display:block;filter:grayscale(100%) contrast(200%);" />` : ''}
    ${logoSrc && payload.storeName.toLowerCase().includes('uk') ? '' : `<div style="font-size:16px;font-weight:800;letter-spacing:0.3px;">${esc(payload.storeName)}</div>`}
    ${payload.branchName && payload.branchName.toLowerCase() !== 'headquarters' ? `<div style="font-size:12px;font-weight:700;">${esc(payload.branchName)}</div>` : ''}
    ${storeAddress ? `<div style="font-size:11px;font-weight:700;">${esc(storeAddress)}</div>` : ''}
    ${
      storePhone
        ? storePhone
            .split('/')
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => `<div style="font-size:12px;font-weight:700;">${esc(p)}</div>`)
            .join('')
        : ''
    }
    ${payload.storeName.toLowerCase().includes('uk') ? `<div style="font-size:11px;font-weight:700;">Open: 10 AM - 11 PM</div>` : ''}
  </div>
  <div style="margin-top:34px;font-size:12px;font-weight:800;">${esc(invoiceNo)}</div>
  <div style="font-size:11px;font-weight:600;">${esc(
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
  ${payload.customerName ? `<div style="margin-top:2px;font-size:11px;font-weight:700;">Customer: ${esc(payload.customerName)}${payload.customerPhone ? ` (${esc(payload.customerPhone)})` : ''}</div>` : ''}
  <div class="hr"></div>
  <table>${rowsHtml}</table>
  <div class="hr"></div>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right;">${esc(payload.currency)} ${payload.subtotal.toFixed(2)}</td></tr>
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
    <tr class="tot"><td>TOTAL</td><td style="text-align:right;">${esc(payload.currency)} ${payload.total.toFixed(2)}</td></tr>
    <tr><td style="font-size:11px;">Paid by ${esc(paidByLabel)}</td><td style="text-align:right;font-size:11px;font-weight:800;">(${esc(payload.currency)} ${esc(givenAmount.toFixed(2))})</td></tr>
    ${payload.providerInvoiceNumber ? `<tr><td style="font-size:11px;">Provider Inv #</td><td style="text-align:right;font-size:11px;font-weight:800;">${esc(payload.providerInvoiceNumber)}</td></tr>` : ''}
    ${payload.chequeNumber ? `<tr><td style="font-size:11px;">Cheque #</td><td style="text-align:right;font-size:11px;font-weight:800;">${esc(payload.chequeNumber)}${payload.chequeBank ? ` (${esc(payload.chequeBank)})` : ''}</td></tr>` : ''}
    ${payload.chequeDate ? `<tr><td style="font-size:11px;">Cheque Date</td><td style="text-align:right;font-size:11px;">${esc(payload.chequeDate)}</td></tr>` : ''}
    <tr><td style="font-size:12px;font-weight:800;">Balance</td><td style="text-align:right;font-size:12px;font-weight:800;">${esc(payload.currency)} ${balanceAmount.toFixed(2)}</td></tr>
  </table>
  <div class="hr"></div>
  <div class="center">
    ${renderCode128Svg(invoiceNo)}
    <div style="font-size:10px;font-weight:700;letter-spacing:0.5px;margin-bottom:6px;">${esc(invoiceNo)}</div>
  </div>
  <div class="center" style="font-size:12px;font-weight:800;">Thank you for shopping with us!</div>
  <div class="center" style="font-size:10px;font-weight:700;margin-top:2px;">Billed with Stackies</div>
  <div style="height:14mm;">&nbsp;</div>
  <div style="height:${bottomMarginMm}mm;display:flex;align-items:flex-end;justify-content:center;font-size:6px;line-height:1;color:#000;" aria-hidden="true">.</div>
</body>
</html>`;

  window.dispatchEvent(new Event('stackies-before-print'));
  const printWin =
    preOpenedPrintWin && !preOpenedPrintWin.closed
      ? preOpenedPrintWin
      : window.open('', '_blank', 'width=380,height=680,menubar=no,toolbar=no,location=no,status=no');
  if (!printWin) {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = '80mm';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.border = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      window.dispatchEvent(new Event('stackies-after-print'));
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const iframeImgs = Array.from(doc.images || []);
    const waitForIframeImgs = Promise.all(
      iframeImgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            })
      )
    );
    await Promise.race([waitForIframeImgs, new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
    await new Promise<void>((resolve) => setTimeout(resolve, 100));

    let cleaned = false;
    const cleanupIframe = () => {
      if (cleaned) return;
      cleaned = true;
      try {
        iframe.remove();
      } catch {}
      window.dispatchEvent(new Event('stackies-after-print'));
    };
    try {
      iframe.contentWindow?.addEventListener('afterprint', cleanupIframe, { once: true });
    } catch {}
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(cleanupIframe, 60000);
    }
    return;
  }

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.focus();

  const imgs = Array.from(printWin.document.images || []);
  const waitForImages = Promise.all(
    imgs.map(
      (img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            })
    )
  );
  await Promise.race([waitForImages, new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
  await new Promise<void>((resolve) => setTimeout(resolve, 100));

  let winCleaned = false;
  const cleanupWin = () => {
    if (winCleaned) return;
    winCleaned = true;
    try {
      printWin.close();
    } catch {}
    window.dispatchEvent(new Event('stackies-after-print'));
  };
  try {
    printWin.addEventListener('afterprint', cleanupWin, { once: true });
  } catch {}
  printWin.print();
  setTimeout(cleanupWin, 1500);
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
  uberSales: number;
  pickmeSales: number;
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
  pushLine(padLR('Uber Sales', `${payload.currency} ${payload.uberSales.toFixed(2)}`));
  pushLine(padLR('PickMe Sales', `${payload.currency} ${payload.pickmeSales.toFixed(2)}`));
  pushBytes(ESC, 0x45, 0x01);
  pushLine(padLR('TOTAL SALES', `${payload.currency} ${payload.totalSales.toFixed(2)}`));
  pushBytes(ESC, 0x45, 0x00);
  pushLine(divider);
  pushBytes(ESC, 0x61, 0x01);
  pushLine('Billed with Stackies');
  const feedLines = Math.max(5, Math.min(20, Math.round((payload.bottomMarginMm ?? 24) / 3)));
  pushBytes(ESC, 0x64, feedLines);
  pushBytes(GS, 0x56, 0x42, 0x00);
  return new Uint8Array(chunks);
}

export async function printShiftClosingBill(payload: ShiftClosingPayload): Promise<void> {
  if (typeof document === 'undefined') return;
  // Open popup synchronously inside user click gesture BEFORE any await
  const printWin = window.open('', '_blank', 'width=380,height=680,menubar=no,toolbar=no,location=no,status=no');

  const escPosBytes = buildShiftClosingEscPosBytes(payload);
  const sentToBridge = await sendToLocalPrintBridge(escPosBytes);
  if (sentToBridge) {
    try { printWin?.close(); } catch {}
    return;
  }
  const sentToUsb = await sendViaWebUSB(escPosBytes);
  if (sentToUsb) {
    try { printWin?.close(); } catch {}
    return;
  }
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const logoSrc = payload.logoUrl ? await resolveLogoDataUrl(payload.logoUrl) : '';
  const bottomMarginMm = typeof payload.bottomMarginMm === 'number' && payload.bottomMarginMm >= 0 ? payload.bottomMarginMm : 24;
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

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: 80mm auto; margin: 0; }
    @media print {
      @page { size: 80mm auto; margin: 0; }
      html, body { margin: 0 auto !important; padding-bottom: 20mm !important; }
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      width: 72mm;
      margin: 0 auto;
      padding: 6mm 4mm 22mm 4mm;
      font-family: Arial, 'Segoe UI', Helvetica, sans-serif;
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.4;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .hr { border-top: 1.5px dashed #000; margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 2px 0; }
    .tot { font-size: 14px; font-weight: 800; }
  </style>
</head>
<body>
  <div class="center">
    ${logoSrc ? `<img src="${esc(logoSrc)}" alt="${esc(payload.storeName)}" style="max-width:44mm;max-height:26mm;margin:0 auto 4px auto;display:block;filter:grayscale(100%) contrast(200%);" />` : ''}
    <div style="font-size:15px;font-weight:800;">${esc(payload.storeName)}</div>
    ${payload.storeAddress ? `<div style="font-size:11px;font-weight:700;">${esc(payload.storeAddress)}</div>` : ''}
    ${payload.storePhone ? `<div style="font-size:11px;font-weight:700;">${esc(payload.storePhone)}</div>` : ''}
  </div>
  <div class="hr"></div>
  <div class="center" style="font-size:14px;font-weight:800;letter-spacing:0.3px;">SHIFT CLOSING REPORT</div>
  <div class="center" style="font-size:11px;margin-top:2px;">Shift Date: ${esc(payload.dateLabel)}</div>
  <div class="center" style="font-size:11px;">Closed: ${esc(closedAtStr)}</div>
  <div class="hr"></div>
  <table>
    <tr><td>Transactions</td><td style="text-align:right;font-weight:800;">${payload.transactionCount}</td></tr>
    <tr><td>Starting Balance</td><td style="text-align:right;">${esc(payload.currency)} ${payload.openingCash.toFixed(2)}</td></tr>
    <tr><td>Cash Sales</td><td style="text-align:right;">${esc(payload.currency)} ${payload.cashSales.toFixed(2)}</td></tr>
    <tr class="tot"><td>Cash in Drawer</td><td style="text-align:right;">${esc(payload.currency)} ${payload.cashInDrawer.toFixed(2)}</td></tr>
  </table>
  <div class="hr"></div>
  <table>
    <tr><td>Card Sales</td><td style="text-align:right;">${esc(payload.currency)} ${payload.cardSales.toFixed(2)}</td></tr>
    <tr><td>Uber Sales</td><td style="text-align:right;">${esc(payload.currency)} ${payload.uberSales.toFixed(2)}</td></tr>
    <tr><td>PickMe Sales</td><td style="text-align:right;">${esc(payload.currency)} ${payload.pickmeSales.toFixed(2)}</td></tr>
    <tr class="tot"><td>TOTAL SALES</td><td style="text-align:right;">${esc(payload.currency)} ${payload.totalSales.toFixed(2)}</td></tr>
  </table>
  <div class="hr"></div>
  <div class="center" style="font-size:11px;font-weight:700;">Billed with Stackies</div>
  <div style="height:${bottomMarginMm}mm;display:flex;align-items:flex-end;justify-content:center;font-size:6px;line-height:1;color:#000;" aria-hidden="true">.</div>
</body>
</html>`;

  if (!printWin) {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => iframe.remove(), 500);
      }
    }, 250);
    return;
  }

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.focus();
  const imgs = Array.from(printWin.document.images || []);
  await Promise.race([
    Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            })
      )
    ),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]);
  await new Promise<void>((resolve) => setTimeout(resolve, 100));
  printWin.print();
  setTimeout(() => {
    try { printWin.close(); } catch {}
  }, 500);
}
