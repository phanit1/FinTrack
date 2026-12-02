import {test} from 'node:test';import assert from 'node:assert/strict';import {bankRows,summarize,classify} from '../src/finance.js';
test('card payments are separate from spending',()=>assert.deepEqual(classify('CC BillPay-8001'),['repayment','Card payments']));
test('bank parser distinguishes credits',()=>{const rows=bankRows([[null,'1','01/06/2026','01/06/2026',null,'UPI/Unknown/name','0.00','50.00','100.00']]);assert.equal(rows[0].kind,'credit_review');assert.equal(rows[0].amount,50)});
test('integer cents aggregation',()=>assert.equal(summarize([{kind:'expense',amount:.1},{kind:'expense',amount:.2},{kind:'repayment',amount:100}]).expenses,.3));
