// WebSerial Electronic Weighing Scale Driver (Plane 5: TASK-5.2.1)

export type ScaleReading = {
  weightKg: number;
  stable: boolean;
  raw: string;
};

export function parseScaleFrame(frame: string): ScaleReading | null {
  const trimmed = frame.trim();
  if (!trimmed) return null;

  const stable = /\bST\b/i.test(trimmed) || !/\bUS\b/i.test(trimmed);
  const match = trimmed.match(/(-?\d+(?:\.\d+)?)\s*(kg|g)?/i);
  if (!match) return null;

  let value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  if (match[2]?.toLowerCase() === 'g') {
    value = value / 1000;
  }

  return {
    weightKg: Math.max(0, Math.round(value * 1000) / 1000),
    stable,
    raw: trimmed,
  };
}

export async function connectWebSerialScale(
  onReading: (reading: ScaleReading) => void,
  baudRate = 9600
): Promise<() => Promise<void>> {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav?.serial) {
    throw new Error('WebSerial is not supported in this browser.');
  }

  const port = await nav.serial.requestPort();
  await port.open({ baudRate });

  const decoder = new TextDecoderStream();
  const closed = port.readable.pipeTo(decoder.writable);
  const reader = decoder.readable.getReader();
  let active = true;
  let buffer = '';

  (async () => {
    try {
      while (active) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const parsed = parseScaleFrame(line);
            if (parsed) onReading(parsed);
          }
        }
      }
    } catch {
      // Port closed or disconnected
    }
  })();

  return async () => {
    active = false;
    try {
      await reader.cancel();
    } catch {}
    try {
      await closed;
    } catch {}
    try {
      await port.close();
    } catch {}
  };
}
