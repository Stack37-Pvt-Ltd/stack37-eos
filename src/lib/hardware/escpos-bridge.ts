// ESC/POS Thermal Receipt & RJ11 Cash Drawer Bridge (Plane 5: TASK-5.1.1 & TASK-5.2.3)

export type EscPosReceiptPayload = {
  storeName: string;
  branchName: string;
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
  pushLine('Thank you! Powered by Stackies');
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
        <td style="padding:2px 0;vertical-align:top;">
          <div style="font-weight:600;">${esc(l.name)}</div>
          <div style="font-size:10px;color:#333;">${l.quantity} x ${l.unitPrice.toFixed(2)}</div>
        </td>
        <td style="padding:2px 0;text-align:right;vertical-align:top;white-space:nowrap;font-weight:600;">
          ${l.lineTotal.toFixed(2)}
        </td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: 80mm auto; margin: 2mm; }
    * { box-sizing: border-box; }
    body {
      width: 74mm;
      margin: 0 auto;
      padding: 4px 2px;
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .hr { border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    .tot { font-size: 13px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="center">
    <div style="font-size:14px;font-weight:700;">${esc(payload.storeName)}</div>
    <div>${esc(payload.branchName)}</div>
    <div style="margin-top:4px;">Receipt: ${esc(payload.receiptNumber)}</div>
    <div style="font-size:10px;">${esc(new Date(payload.createdAt).toLocaleString())}</div>
    ${payload.customerName ? `<div style="margin-top:2px;font-size:10px;">Customer: ${esc(payload.customerName)}${payload.customerPhone ? ` (${esc(payload.customerPhone)})` : ''}</div>` : ''}
  </div>
  <div class="hr"></div>
  <table>${rowsHtml}</table>
  <div class="hr"></div>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right;">${esc(payload.currency)} ${payload.subtotal.toFixed(2)}</td></tr>
    ${
      payload.discountAmount > 0
        ? `<tr><td>Discount</td><td style="text-align:right;">-${esc(payload.currency)} ${payload.discountAmount.toFixed(2)}</td></tr>`
        : ''
    }
    <tr class="tot"><td>TOTAL</td><td style="text-align:right;">${esc(payload.currency)} ${payload.total.toFixed(2)}</td></tr>
    ${(payload.tenders || [])
      .map(
        (t) =>
          `<tr><td style="text-transform:uppercase;font-size:10px;">Paid (${esc(t.method)})</td><td style="text-align:right;font-size:10px;">${esc(payload.currency)} ${t.amount.toFixed(2)}</td></tr>`
      )
      .join('')}
    ${
      payload.cashTendered != null && payload.cashTendered > 0
        ? `<tr><td style="font-size:10px;">Cash Tendered</td><td style="text-align:right;font-size:10px;">${esc(payload.currency)} ${payload.cashTendered.toFixed(2)}</td></tr>`
        : ''
    }
    ${
      payload.changeDue != null && payload.changeDue > 0
        ? `<tr><td style="font-weight:700;">Change</td><td style="text-align:right;font-weight:700;">${esc(payload.currency)} ${payload.changeDue.toFixed(2)}</td></tr>`
        : ''
    }
  </table>
  <div class="hr"></div>
  <div class="center" style="font-size:10px;">Thank you! Powered by Stackies</div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    window.print();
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
      setTimeout(() => iframe.remove(), 2000);
    }
  }, 150);
}
