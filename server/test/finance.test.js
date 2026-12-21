import {test} from 'node:test';import assert from 'node:assert/strict';import {bankRows,summarize,classify} from '../src/finance.js';
test('card payments are separate from spending',()=>assert.deepEqual(classify('CC BillPay-8001'),['repayment','Card payments']));
test('bank parser distinguishes credits',()=>{const rows=bankRows([[null,'1','01/06/2026','01/06/2026',null,'UPI/Unknown/name','0.00','50.00','100.00']]);assert.equal(rows[0].kind,'credit_review');assert.equal(rows[0].amount,50)});
test('integer cents aggregation',()=>assert.equal(summarize([{kind:'expense',amount:.1},{kind:'expense',amount:.2},{kind:'repayment',amount:100}]).expenses,.3));

import { closingBalance, parseStatementBalance } from '../src/finance.js';
test('statement balance parsing incl Dr/Cr', () => {
  assert.equal(parseStatementBalance('1,234.56'), 1234.56);
  assert.equal(parseStatementBalance('41.90 Cr'), 41.9);
  assert.equal(parseStatementBalance('500.00 Dr'), -500);
  assert.equal(parseStatementBalance(''), null);
  assert.equal(parseStatementBalance('N/A'), null);
});
test('bank rows capture running balance and closing balance', () => {
  const rows = bankRows([
    [null,'1','01/12/2026','01/12/2026',null,'UPI/Shop/x','100.00','0.00','900.00'],
    [null,'2','02/12/2026','02/12/2026',null,'SALARY','0.00','1000.00','1,900.00'],
    [null,'3','03/12/2026','03/12/2026',null,'UPI/Food/x','41.90','0.00','1,858.10'],
  ]);
  assert.equal(rows[2].balance, 1858.1);
  assert.deepEqual(closingBalance(rows), { amount: 1858.1, date: '2026-12-03' });
});
test('closing balance rejected when column is not a running balance', () => {
  const rows = [
    { date: '2026-12-01', kind: 'expense', amount: 100, balance: 5 },
    { date: '2026-12-02', kind: 'expense', amount: 100, balance: 999 },
    { date: '2026-12-03', kind: 'expense', amount: 100, balance: 12 },
  ];
  assert.equal(closingBalance(rows), null);
});
