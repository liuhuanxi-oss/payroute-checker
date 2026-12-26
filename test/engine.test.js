const assert = require('node:assert');
const data = require('../providers.json');
const { evaluate } = require('../engine.js');
let pass = 0;
function check(name, fn) { fn(); pass++; console.log('ok -', name); }
const ids = r => r.ranked.map(x => x.id);
const exIds = r => r.excluded.map(x => x.id);

check('CN SaaS subscription global: Stripe MP excluded, MoR options ranked', () => {
  const r = evaluate({ entityCountry: 'CN', productType: 'saas', charging: 'subscription', needsMoR: true, needsLicenseKeys: false, hasPayPalSubs: false, monthlyVolumeUSD: 3000, currentProvider: null }, data);
  assert.ok(exIds(r).includes('stripe-managed-payments'));
  assert.ok(['creem', 'dodo-payments', 'waffo-pancake'].includes(ids(r)[0]));
  assert.ok(ids(r).includes('worldfirst')); // payout leg present
});
check('Lemon migration with license keys: Polar/Creem/Dodo above Stripe MP', () => {
  const r = evaluate({ entityCountry: 'US', productType: 'digital', charging: 'subscription', needsMoR: true, needsLicenseKeys: true, hasPayPalSubs: false, monthlyVolumeUSD: 5000, currentProvider: 'lemon-squeezy' }, data);
  const order = ids(r);
  assert.ok(order.indexOf('polar') < order.indexOf('stripe-managed-payments'));
  assert.ok(r.checklist.some(c => c.includes('2027-03-31')));
});
check('Individual digital one-time CN: checkout ranked, domestic low', () => {
  const r = evaluate({ entityCountry: 'CN', productType: 'digital', charging: 'one-time', needsMoR: true, needsLicenseKeys: true, hasPayPalSubs: false, monthlyVolumeUSD: 500, currentProvider: null }, data);
  assert.ok(['creem', 'dodo-payments'].includes(ids(r)[0]));
});
check('Domestic CN AI product: Alipay/WeChat routes top', () => {
  const r = evaluate({ entityCountry: 'CN', productType: 'saas', charging: 'subscription', needsMoR: false, needsLicenseKeys: false, hasPayPalSubs: false, monthlyVolumeUSD: 2000, currentProvider: null, targetMarket: 'domestic-cn' }, data);
  assert.ok(['alipay-zhifutong', 'wechat-shoufutong'].includes(ids(r)[0]));
  assert.ok(r.checklist.some(c => c.includes('filing entity')));
});
check('Game overseas payout: WorldFirst ranked with payout reason', () => {
  const r = evaluate({ entityCountry: 'CN', productType: 'game', charging: 'one-time', needsMoR: false, needsLicenseKeys: false, hasPayPalSubs: false, monthlyVolumeUSD: 20000, currentProvider: null }, data);
  const wf = r.ranked.find(x => x.id === 'worldfirst');
  assert.ok(wf && wf.reasons.some(s => s.includes('Payout/FX leg')));
});
check('PayPal subs migration: warning present, Paddle boosted', () => {
  const r = evaluate({ entityCountry: 'US', productType: 'saas', charging: 'subscription', needsMoR: true, needsLicenseKeys: false, hasPayPalSubs: true, monthlyVolumeUSD: 8000, currentProvider: 'lemon-squeezy' }, data);
  assert.ok(r.ranked[0].warnings.some(w => w.includes('PayPal subscriptions')));
  assert.ok(ids(r).includes('paddle'));
});
check('Unverified fee stays null with warning (domestic)', () => {
  const r = evaluate({ entityCountry: 'CN', productType: 'saas', charging: 'usage', needsMoR: false, needsLicenseKeys: false, hasPayPalSubs: false, monthlyVolumeUSD: 1000, currentProvider: null, targetMarket: 'domestic-cn' }, data);
  const a = r.ranked.find(x => x.id === 'alipay-zhifutong');
  assert.strictEqual(a.feePercent, null);
  assert.ok(a.warnings.some(w => w.includes('unverified')));
});
check('CN Mini Program global: TenPay Global ranked, fee null', () => {
  const r = evaluate({ entityCountry: 'CN', productType: 'app', charging: 'one-time', needsMoR: false, needsLicenseKeys: false, hasPayPalSubs: false, monthlyVolumeUSD: 5000, currentProvider: null }, data);
  const tp = r.ranked.find(x => x.id === 'tenpay-global');
  assert.ok(tp && tp.feePercent === null);
  assert.ok(tp.reasons.some(s => s.includes('TenPay Global')));
  assert.strictEqual(data.providers.length, 10);
});
check('WorldFirst global checkout positioning present', () => {
  const wf = data.providers.find(p => p.id === 'worldfirst');
  assert.ok(wf.feeNote.includes('200+ countries'));
});
console.log(`\n${pass} tests passed`);
