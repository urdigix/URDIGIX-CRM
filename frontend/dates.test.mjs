import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthDays,localTime} from './src/features/calendar/dates.ts';
test('leap day, Sunday start and year boundary',()=>{
 assert.equal(monthDays('2024-02').days.length,29);
 assert.equal(monthDays('2025-02').days.length,28);
 assert.equal(monthDays('2026-02').leading,0);
 assert.equal(monthDays('2026-12',1).key,'2027-01');
 assert.equal(monthDays('2027-01',-1).key,'2026-12');
});
test('IST midnight is independent of browser zone',()=>{
 assert.equal(localTime('2026-12-31T18:29Z'),'2026-12-31T23:59');
 assert.equal(localTime('2026-12-31T18:30Z'),'2027-01-01T00:00');
});
import {invoiceAmounts} from './src/features/invoices/amounts.ts';
test('percentage discount, then tax, both rounded to paise',()=>{
 assert.deepEqual(invoiceAmounts(100,10,18),{discount:10,tax:16.2,total:106.2});
 assert.deepEqual(invoiceAmounts(0.05,10,18),{discount:0.01,tax:0.01,total:0.05});
 assert.equal(invoiceAmounts(123.45,100,18).total,0);
});
