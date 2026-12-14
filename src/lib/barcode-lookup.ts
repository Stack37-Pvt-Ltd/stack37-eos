export type BarcodeLookupResult = {
  found: boolean;
  name?: string;
  category?: string;
  source?: 'Open Food Facts' | 'Open Beauty Facts' | 'UPCitemdb';
};

type OffProduct = {
  product_name?: string;
  brands?: string;
  quantity?: string;
  categories_tags?: string[];
};

function formatOffResult(
  product: OffProduct,
  source: 'Open Food Facts' | 'Open Beauty Facts'
): BarcodeLookupResult | null {
  const rawName = (product.product_name || '').trim();
  if (!rawName) return null;

  const brand = (product.brands || '').split(',')[0]?.trim() || '';
  const qty = (product.quantity || '').trim();

  let fullName = rawName;
  if (brand && !rawName.toLowerCase().startsWith(brand.toLowerCase())) {
    fullName = `${brand} ${fullName}`;
  }
  if (qty && !fullName.toLowerCase().includes(qty.toLowerCase())) {
    fullName = `${fullName} - ${qty}`;
  }

  let category: string | undefined;
  const tags = Array.isArray(product.categories_tags) ? product.categories_tags : [];
  const lastEnTag = [...tags].reverse().find((t) => t.startsWith('en:'));
  if (lastEnTag) {
    category = lastEnTag
      .replace(/^en:/, '')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  return { found: true, name: fullName, category, source };
}

async function queryOpenFacts(
  host: string,
  barcode: string,
  source: 'Open Food Facts' | 'Open Beauty Facts'
): Promise<BarcodeLookupResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://${host}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,quantity,categories_tags`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { status?: number; product?: OffProduct };
    if (json.status !== 1 || !json.product) return null;
    return formatOffResult(json.product, source);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupBarcodeDetails(rawBarcode: string): Promise<BarcodeLookupResult> {
  const barcode = rawBarcode.trim();
  if (!barcode) return { found: false };

  const food = await queryOpenFacts('world.openfoodfacts.org', barcode, 'Open Food Facts');
  if (food) return food;

  const beauty = await queryOpenFacts('world.openbeautyfacts.org', barcode, 'Open Beauty Facts');
  if (beauty) return beauty;

  try {
    const res = await fetch(`/api/barcode-lookup?barcode=${encodeURIComponent(barcode)}`);
    if (res.ok) {
      const data = (await res.json()) as BarcodeLookupResult;
      if (data.found) return data;
    }
  } catch {
    // Ignore fallback errors
  }

  return { found: false };
}
