import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const barcode = request.nextUrl.searchParams.get('barcode')?.trim();
  if (!barcode) {
    return NextResponse.json({ found: false }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(barcode)}`,
      { signal: controller.signal, cache: 'no-store' }
    );
    if (!res.ok) {
      return NextResponse.json({ found: false });
    }
    const json = (await res.json()) as {
      items?: Array<{ title?: string; brand?: string; category?: string }>;
    };
    const item = json.items?.[0];
    if (!item?.title?.trim()) {
      return NextResponse.json({ found: false });
    }

    const rawTitle = item.title.trim();
    const brand = item.brand?.trim() || '';
    const name =
      brand && !rawTitle.toLowerCase().startsWith(brand.toLowerCase())
        ? `${brand} ${rawTitle}`
        : rawTitle;

    const category = item.category
      ? item.category.split('>').pop()?.trim() || undefined
      : undefined;

    return NextResponse.json({
      found: true,
      name,
      category,
      source: 'UPCitemdb',
    });
  } catch {
    return NextResponse.json({ found: false });
  } finally {
    clearTimeout(timer);
  }
}
