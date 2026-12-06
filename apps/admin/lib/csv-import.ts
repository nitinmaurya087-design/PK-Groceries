export type ImportProductRow = {
  name: string;
  sku: string;
  categorySlug: string;
  brand?: string | null;
  description?: string | null;
  pricePaise: number;
  stockQty: number;
  unitLabel: string;
  imageUrl?: string | null;
  isActive: boolean;
  lowStockAt: number;
};

export type CsvRowValidationResult = {
  rowNumber: number;
  rawSku: string;
  rawName: string;
  valid: boolean;
  errors: string[];
  data?: ImportProductRow;
};

export type CsvImportParseResult = {
  headerError: string | null;
  rows: CsvRowValidationResult[];
  validRows: ImportProductRow[];
};

export const PRODUCT_CSV_TEMPLATE = [
  'name,sku,categorySlug,brand,description,pricePaise,stockQty,unitLabel,imageUrl,isActive,lowStockAt,isDemo',
  'DEMO Sample Basmati Rice 5kg,DEMO-RICE-5KG,staples-rice,DEMO Brand,Replace with real store product description,45000,0,5 kg,,false,5,true',
].join('\n');

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseProductImportCsv(
  csvText: string,
  options: {
    activeCategorySlugs: Set<string>;
    existingSkus: Set<string>;
  },
): CsvImportParseResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    return {
      headerError: 'CSV must include a header row and at least one product row.',
      rows: [],
      validRows: [],
    };
  }

  const headers = splitCsvLine(lines[0] ?? '').map((h) => h.trim());
  const required = ['name', 'sku', 'categorySlug', 'pricePaise'];
  const missingHeaders = required.filter((col) => !headers.includes(col));
  if (missingHeaders.length > 0) {
    return {
      headerError: `Missing required CSV columns: ${missingHeaders.join(', ')}`,
      rows: [],
      validRows: [],
    };
  }

  const seenSkus = new Set<string>();
  const rows: CsvRowValidationResult[] = [];
  const validRows: ImportProductRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitCsvLine(lines[i] ?? '');
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = values[idx] ?? '';
    });

    const errors: string[] = [];
    const name = (record.name ?? '').trim();
    const sku = (record.sku ?? '').trim();
    const categorySlug = (record.categorySlug ?? '').trim();
    const brand = (record.brand ?? '').trim();
    const description = (record.description ?? '').trim();
    const unitLabel = (record.unitLabel ?? '').trim() || 'each';
    const imageUrl = (record.imageUrl ?? '').trim();

    if (name.length < 2 || name.length > 150) {
      errors.push('Name must be between 2 and 150 characters.');
    }
    if (sku.length < 2 || sku.length > 60) {
      errors.push('SKU must be between 2 and 60 characters.');
    } else {
      const normalizedSku = sku.toLowerCase();
      if (seenSkus.has(normalizedSku)) {
        errors.push(`Duplicate SKU "${sku}" within CSV.`);
      } else if (options.existingSkus.has(normalizedSku)) {
        errors.push(`SKU "${sku}" already exists in catalog.`);
      }
      seenSkus.add(normalizedSku);
    }

    if (!categorySlug) {
      errors.push('categorySlug is required.');
    } else if (!options.activeCategorySlugs.has(categorySlug)) {
      errors.push(`Category "${categorySlug}" is unknown or inactive.`);
    }

    const rawPrice = record.pricePaise ?? '';
    const pricePaise = Number(rawPrice);
    if (!rawPrice || !Number.isInteger(pricePaise) || pricePaise < 0) {
      errors.push('pricePaise must be a non-negative integer.');
    }

    const rawStock = record.stockQty ?? '';
    const stockQty = rawStock === '' ? 0 : Number(rawStock);
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      errors.push('stockQty must be a non-negative integer.');
    }

    const rawLowStock = record.lowStockAt ?? '';
    const lowStockAt = rawLowStock === '' ? 5 : Number(rawLowStock);
    if (!Number.isInteger(lowStockAt) || lowStockAt < 0 || lowStockAt > 100000) {
      errors.push('lowStockAt must be an integer between 0 and 100000.');
    }

    if (unitLabel.length < 1 || unitLabel.length > 30) {
      errors.push('unitLabel must be between 1 and 30 characters.');
    }

    if (imageUrl && !isValidHttpUrl(imageUrl)) {
      errors.push('imageUrl must be a valid http(s) URL.');
    }

    const rawActive = (record.isActive ?? '').trim().toLowerCase();
    let isActive = true;
    if (rawActive === 'false' || rawActive === '0') isActive = false;
    else if (rawActive !== '' && rawActive !== 'true' && rawActive !== '1') {
      errors.push('isActive must be true or false.');
    }

    const rawDemo = (record.isDemo ?? '').trim().toLowerCase();
    if (rawDemo === 'true' || rawDemo === '1') {
      errors.push('Remove DEMO rows (isDemo=true) before importing real store products.');
    }

    if (description.length > 1000) {
      errors.push('description must be at most 1000 characters.');
    }

    if (errors.length === 0) {
      const data: ImportProductRow = {
        name,
        sku,
        categorySlug,
        pricePaise,
        stockQty,
        unitLabel,
        isActive,
        lowStockAt,
        ...(brand ? { brand } : {}),
        ...(description ? { description } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      };
      rows.push({ rowNumber: i + 1, rawSku: sku, rawName: name, valid: true, errors: [], data });
      validRows.push(data);
    } else {
      rows.push({ rowNumber: i + 1, rawSku: sku, rawName: name, valid: false, errors });
    }
  }

  return { headerError: null, rows, validRows };
}
