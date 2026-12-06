import assert from 'node:assert/strict';
import test from 'node:test';
import { parseProductImportCsv } from './csv-import';

test('parseProductImportCsv validates rows, detects duplicate SKUs, bad prices, and missing categories', () => {
  const csv = [
    'name,sku,categorySlug,brand,pricePaise,stockQty,unitLabel,imageUrl,isActive,lowStockAt',
    '"Organic Rice, 5kg",RICE-5KG,staples,PK Brand,45000,10,5 kg,https://example.com/rice.jpg,true,5',
    'Duplicate SKU,RICE-5KG,staples,,1000,2,1 kg,,true,5',
    'Existing SKU,OLD-1,staples,,1000,2,1 kg,,true,5',
    'Bad Price,BAD-1,staples,,-50,2,1 kg,,true,5',
    'Bad Category,BAD-2,missing-cat,,1000,2,1 kg,,true,5',
    'Bad URL,BAD-3,staples,,1000,2,1 kg,not-a-url,true,5',
  ].join('\n');

  const result = parseProductImportCsv(csv, {
    activeCategorySlugs: new Set(['staples']),
    existingSkus: new Set(['old-1']),
  });

  assert.equal(result.headerError, null);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0]?.name, 'Organic Rice, 5kg');
  assert.equal(result.rows.length, 6);
  assert.equal(result.rows[0]?.valid, true);
  assert.equal(result.rows[1]?.valid, false);
  assert.match(result.rows[1]?.errors.join(' ') ?? '', /Duplicate SKU/);
  assert.equal(result.rows[2]?.valid, false);
  assert.match(result.rows[2]?.errors.join(' ') ?? '', /already exists/);
  assert.equal(result.rows[3]?.valid, false);
  assert.match(result.rows[3]?.errors.join(' ') ?? '', /pricePaise/);
  assert.equal(result.rows[4]?.valid, false);
  assert.match(result.rows[4]?.errors.join(' ') ?? '', /Category/);
  assert.equal(result.rows[5]?.valid, false);
  assert.match(result.rows[5]?.errors.join(' ') ?? '', /imageUrl/);
});

test('parseProductImportCsv rejects missing required headers', () => {
  const result = parseProductImportCsv('name,sku\nItem,SKU-1', {
    activeCategorySlugs: new Set(['staples']),
    existingSkus: new Set(),
  });
  assert.match(result.headerError ?? '', /Missing required CSV columns/);
  assert.equal(result.validRows.length, 0);
});

test('parseProductImportCsv rejects isDemo=true rows and accepts valid description', () => {
  const csv = [
    'name,sku,categorySlug,brand,description,pricePaise,stockQty,unitLabel,imageUrl,isActive,lowStockAt,isDemo',
    'Demo Row,DEMO-1,staples,Brand,Desc,1000,5,1 kg,,true,5,true',
    'Real Row,REAL-1,staples,Brand,Fresh atta,4500,10,1 kg,,true,5,false',
  ].join('\n');

  const result = parseProductImportCsv(csv, {
    activeCategorySlugs: new Set(['staples']),
    existingSkus: new Set(),
  });

  assert.equal(result.rows[0]?.valid, false);
  assert.match(result.rows[0]?.errors.join(' ') ?? '', /DEMO/);
  assert.equal(result.rows[1]?.valid, true);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0]?.description, 'Fresh atta');
});
