import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import db from '../../db/connection.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

const HEADER = 'sku,name,category,price,stock,threshold,hebrewName';

const importCsv = (csv, token) => {
  const req = request(app).post('/api/inventory/import').send({ csv });
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

const product = (id) => db.prepare('SELECT * FROM products WHERE id = ?').get(id);

beforeEach(() => {
  resetSchema();
  seedBase();
});

describe('CSV import', () => {
  it('creates new products and updates existing ones by SKU (upsert)', async () => {
    const token = signToken('admin');
    const csv = [
      HEADER,
      // existing fixture product TEST-E1: price 100 -> 120, stock 10 -> 25
      'TEST-E1,Test Widget Pro,Electronics,120,25,20,ווידג׳ט',
      'NEW-1,"Gadget, Deluxe",Accessories,49.9,7,3,',
    ].join('\n');

    const res = await importCsv(csv, token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ totalRows: 2, created: 1, updated: 1, failed: 0, errors: [] });

    const updated = product('TEST-E1');
    expect(updated.name).toBe('Test Widget Pro');
    expect(updated.price).toBe(120);
    expect(updated.stock).toBe(25);
    expect(updated.hebrew_name).toBe('ווידג׳ט');

    const created = product('NEW-1');
    expect(created.name).toBe('Gadget, Deluxe');
    expect(created.stock).toBe(7);
    expect(created.hebrew_name).toBeNull();
    // New products get a shrinkage baseline, like single-product creation.
    const baseline = db.prepare('SELECT * FROM stock_baselines WHERE sku_id = ?').get('NEW-1');
    expect(baseline.baseline_stock).toBe(7);
    // Stock delta on update is logged as a manual adjustment (explained, not shrinkage).
    const log = db.prepare(
      "SELECT * FROM activity_logs WHERE sku = 'TEST-E1' AND action = 'Inventory Update'",
    ).get();
    expect(log.change).toBe('+15');
    expect(log.reason).toBe('CSV import');
  });

  it('applies valid rows and reports invalid ones with row numbers (partial success)', async () => {
    const token = signToken('admin');
    const csv = [
      HEADER,
      'OK-1,Fine,Electronics,10,5,2,', // row 2: valid
      'BAD-1,No Category,Nope,10,5,2,', // row 3: unknown category
      'BAD-2,Bad Price,Electronics,abc,5,2,', // row 4: price not a number
      'BAD-3,Negative Stock,Electronics,10,-1,2,', // row 5: stock out of range
      ',Missing SKU,Electronics,10,5,2,', // row 6: sku required
      'OK-1,Duplicate,Electronics,10,5,2,', // row 7: duplicate SKU in file
    ].join('\r\n');

    const res = await importCsv(csv, token);
    expect(res.status).toBe(200);
    expect(res.body.created).toBe(1);
    expect(res.body.failed).toBe(5);
    expect(res.body.errors.map((e) => e.row)).toEqual([3, 4, 5, 6, 7]);
    expect(res.body.errors[0].error).toMatch(/Category "Nope" does not exist/);
    expect(res.body.errors[4].error).toMatch(/Duplicate SKU "OK-1"/);
    expect(product('OK-1').name).toBe('Fine'); // first occurrence wins
    expect(product('BAD-1')).toBeUndefined();
  });

  it('accepts BOM, reordered/case-insensitive headers and no hebrewName column', async () => {
    const token = signToken('worker'); // same permissions as product creation
    const csv = '﻿Stock,SKU,Threshold,Name,Price,Category\n9,NEW-2,4,Reordered,15,Electronics\n';
    const res = await importCsv(csv, token);
    expect(res.status).toBe(200);
    expect(res.body.created).toBe(1);
    expect(product('NEW-2')).toMatchObject({ name: 'Reordered', stock: 9, threshold: 4, price: 15 });
  });

  it('keeps existing hebrew_name when the column is absent, clears it when empty', async () => {
    const token = signToken('admin');
    db.prepare("UPDATE products SET hebrew_name = 'שם' WHERE id = 'TEST-E1'").run();

    let res = await importCsv(
      'sku,name,category,price,stock,threshold\nTEST-E1,Test Widget,Electronics,100,10,20',
      token,
    );
    expect(res.body.updated).toBe(1);
    expect(product('TEST-E1').hebrew_name).toBe('שם');

    res = await importCsv(`${HEADER}\nTEST-E1,Test Widget,Electronics,100,10,20,`, token);
    expect(res.body.updated).toBe(1);
    expect(product('TEST-E1').hebrew_name).toBeNull();
  });

  it('rejects bad headers, empty files and unauthenticated requests', async () => {
    const token = signToken('admin');
    expect((await importCsv('sku,name\nA,B', token)).status).toBe(400); // missing columns
    expect((await importCsv(`${HEADER},bogus\nA,B,Electronics,1,1,1,,x`, token)).status).toBe(400);
    expect((await importCsv('', token)).status).toBe(400);
    expect((await importCsv(HEADER, token)).status).toBe(400); // header only
    expect((await importCsv('sku,name,category,price,stock,threshold\n"unterminated', token)).status).toBe(400);
    expect((await request(app).post('/api/inventory/import').send({ csv: HEADER }))).toMatchObject({ status: 401 });
    expect((await request(app).post('/api/inventory/import').set('Authorization', `Bearer ${token}`).send({}))).toMatchObject({ status: 400 });
  });

  it('caps the number of rows per import', async () => {
    const token = signToken('admin');
    const rows = Array.from({ length: 1001 }, (_, i) => `SKU-${i},Item ${i},Electronics,1,1,1,`);
    const res = await importCsv([HEADER, ...rows].join('\n'), token);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Too many rows/);
    expect(product('SKU-0')).toBeUndefined(); // nothing applied
  });
});
