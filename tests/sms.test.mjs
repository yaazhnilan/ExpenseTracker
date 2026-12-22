// Bank SMS parser. Add one line here for every new SMS format. Use made-up names, numbers and balances.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { parseSMS, guessCategory } = createRequire(import.meta.url)('../sms.js');
const now = new Date(2026, 11, 15, 10);

const READS = [
  ['UPI payment', 'Rs.250.00 debited from A/c XX1234 on 14-12-26 to VPA teashop@okaxis. UPI Ref 412345678901. Avl Bal Rs.9,750.00 -HDFC Bank',
    { type: 'expense', amount: 250, method: 'UPI', date: '2026-12-14', account: '1234', balance: 9750, merchant: 'Teashop', bank: 'HDFC' }],
  ['Credit card', 'INR 1,499.50 spent on ICICI Bank Card XX4321 on 13-Dec-26 at AMAZON. Avl Lmt: INR 88,000.00',
    { type: 'expense', amount: 1499.5, method: 'Card', date: '2026-12-13', merchant: 'Amazon' }],
  ['Salary', 'Your A/c XX1234 is credited with INR 75,000.00 on 30-Nov-2026 towards SALARY by NEFT. Avl Bal INR 80,000.00',
    { type: 'income', amount: 75000, category: 'Salary', date: '2026-11-30' }],
  ['ATM cash is a transfer', 'Rs.2000 withdrawn from ATM at MG Road on 12-12-2026 from A/c XX1234. Avl Bal Rs.5000',
    { type: 'transfer', amount: 2000, category: 'Cash withdrawal' }],
  ['Card bill received is a transfer', 'Payment of Rs.12,000.00 received towards your credit card XX4321 on 10-12-2026.',
    { type: 'transfer', amount: 12000, category: 'Credit card bill' }],
  ['No date means today', 'Rs 99 paid to Metro via UPI', { type: 'expense', amount: 99, date: '2026-12-15' }],
];
for (const [name, text, want] of READS) test(`reads: ${name}`, () => {
  const got = parseSMS(text, { now });
  assert.ok(got, 'not recognised');
  assert.deepEqual(Object.fromEntries(Object.keys(want).map(k => [k, got[k]])), want);
});

for (const [name, text] of [
  ['OTP', '482913 is your OTP for Rs.500.00 at SHOP. Do not share this code.'],
  ['bill reminder', 'Your credit card bill of Rs.12,000 is due on 20-12-2026. Minimum amount due Rs.600.'],
  ['loan offer', 'You are eligible for a pre-approved loan of up to Rs.5,00,000. Apply now!'],
  ['ordinary message', 'See you at 6 pm'],
]) test(`ignores: ${name}`, () => assert.equal(parseSMS(text, { now }), null));

test('guesses a category only from the ones the person has', () => {
  assert.equal(guessCategory({ merchant: 'Swiggy' }, ['Food', 'Bills']), 'Food');
  assert.equal(guessCategory({ merchant: 'Swiggy' }, ['Bills']), '');
});
