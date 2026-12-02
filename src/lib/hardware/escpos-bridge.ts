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

export async function kickCashDrawerViaSerial(): Promise<boolean> {
  return sendBytesViaWebSerial(new Uint8Array([ESC, 0x70, 0x00, 0x19, 0xfa]));
}
