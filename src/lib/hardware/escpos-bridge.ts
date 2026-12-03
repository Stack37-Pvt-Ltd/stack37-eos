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
  paperWidth?: 80 | 58;
  openDrawer?: boolean;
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

  // Initialize printer
  pushBytes(ESC, 0x40);
  // Center align header
  pushBytes(ESC, 0x61, 0x01);
  pushBytes(ESC, 0x45, 0x01); // Bold on
  pushLine(payload.storeName);
  pushBytes(ESC, 0x45, 0x00); // Bold off
  pushLine(payload.branchName);
  pushLine(`Receipt: ${payload.receiptNumber}`);
  pushLine(new Date(payload.createdAt).toLocaleString());

  // Left align items
  pushBytes(ESC, 0x61, 0x00);
  pushLine(divider);

  for (const line of payload.lines) {
    pushLine(line.name.slice(0, cols));
    pushLine(padLR(`  ${line.quantity} x ${line.unitPrice.toFixed(2)}`, `${payload.currency} ${line.lineTotal.toFixed(2)}`));
  }

  pushLine(divider);
  pushLine(padLR('Subtotal', `${payload.currency} ${payload.subtotal.toFixed(2)}`));
  if (payload.discountAmount > 0) {
    pushLine(padLR('Discount', `-${payload.currency} ${payload.discountAmount.toFixed(2)}`));
  }
  pushBytes(ESC, 0x45, 0x01);
  pushLine(padLR('TOTAL', `${payload.currency} ${payload.total.toFixed(2)}`));
  pushBytes(ESC, 0x45, 0x00);
  pushLine(divider);
  pushBytes(ESC, 0x61, 0x01);
  pushLine('Thank you! Billed with Stackies');
  pushLine('');
  pushLine('');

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
    return res.ok;
  } catch {
    return false;
  }
}

export async function kickCashDrawerViaSerial(): Promise<boolean> {
  const drawerBytes = new Uint8Array([ESC, 0x70, 0x00, 0x19, 0xfa]);
  const bridged = await sendToLocalPrintBridge(drawerBytes);
  if (bridged) return true;
  return sendBytesViaWebSerial(drawerBytes);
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

// Permanent 80mm Thermal Receipt Printer: tries Silent Local Print Bridge first (zero shake), then iframe fallback
export async function printThermalReceiptIframe(payload: EscPosReceiptPayload): Promise<void> {
  if (typeof document === 'undefined') return;

  const sentToBridge = await sendToLocalPrintBridge(buildEscPosBytes(payload));
  if (sentToBridge) return;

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
  const paidByLabel = (payload.tenders || []).map((t) => t.method.toUpperCase()).join(' + ') || 'CASH';
  const givenAmount = payload.cashTendered != null && payload.cashTendered > 0
    ? payload.cashTendered
    : (payload.tenders || []).reduce((s, t) => s + t.amount, 0) || payload.total;
  const balanceAmount = payload.changeDue != null && payload.changeDue >= 0
    ? payload.changeDue
    : Math.max(0, Math.round((givenAmount - payload.total) * 100) / 100);

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      width: 74mm;
      margin: 0 auto;
      padding: 4px 2px 18mm 2px;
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
    ${storePhone ? `<div style="font-size:12px;font-weight:700;">Tel: ${esc(storePhone)}</div>` : ''}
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
    <tr><td style="font-size:11px;">Paid By</td><td style="text-align:right;font-size:11px;font-weight:800;">${esc(paidByLabel)}</td></tr>
    <tr><td style="font-size:11px;">Given Money</td><td style="text-align:right;font-size:11px;">${esc(payload.currency)} ${givenAmount.toFixed(2)}</td></tr>
    <tr><td style="font-size:12px;font-weight:800;">Balance</td><td style="text-align:right;font-size:12px;font-weight:800;">${esc(payload.currency)} ${balanceAmount.toFixed(2)}</td></tr>
  </table>
  <div class="hr"></div>
  <div class="center" style="font-size:12px;font-weight:800;">Thank you for shopping with us!</div>
  <div class="center" style="font-size:10px;font-weight:700;margin-top:2px;">Billed with Stackies</div>
  <div style="height:14mm;">&nbsp;</div>
</body>
</html>`;

  window.dispatchEvent(new Event('stackies-before-print'));
  const printWin = window.open('', '_blank', 'width=380,height=680,menubar=no,toolbar=no,location=no,status=no');
  if (!printWin) {
    window.print();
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

  printWin.print();
  setTimeout(() => {
    try { printWin.close(); } catch {}
    window.dispatchEvent(new Event('stackies-after-print'));
  }, 500);
}
