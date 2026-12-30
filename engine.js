/* Neutral payment-route checker engine. Pure JS, no dependencies.
   Works in Node (require) and browser (window.PayRouteEngine).
   Data lives in providers.json; pass parsed data in. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PayRouteEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function eligibility(provider, country) {
    var sc = provider.sellerCountries || {};
    if ((sc.knownExcluded || []).indexOf(country) >= 0) return 'excluded';
    if ((sc.knownIncluded || []).indexOf(country) >= 0) return 'included';
    return 'unknown'; // null in data terms: unverified, must confirm
  }

  function evaluate(input, data) {
    var providers = (data && data.providers) || [];
    var market = input.targetMarket || 'global'; // 'global' | 'domestic-cn'
    var results = providers.map(function (p) {
      var score = 50, reasons = [], exclusions = [], warnings = [];
      var elig = eligibility(p, input.entityCountry);

      if (elig === 'excluded') exclusions.push('Seller country ' + input.entityCountry + ' is excluded / not supported (checked ' + data.checkedAt + ').');
      else if (elig === 'included') { score += 15; reasons.push('Seller country ' + input.entityCountry + ' is supported.'); }
      else warnings.push('Seller eligibility for ' + input.entityCountry + ' unverified — confirm on official supported-countries list.');

      // Leg fit
      if (market === 'domestic-cn') {
        if (p.leg === 'domestic') { score += 30; reasons.push('Domestic China route for domestic customers.'); }
        else if (p.leg === 'checkout') { score -= 25; warnings.push('Global checkout/MoR is usually the wrong leg for purely domestic RMB sales.'); }
        else { score -= 20; warnings.push('Payout/FX leg, not a domestic checkout.'); }
      } else {
        if (p.leg === 'checkout') { score += 20; reasons.push('Checkout leg: takes payment from global customers.'); }
        else if (p.leg === 'payout') { score += 5; reasons.push('Payout/FX leg: brings overseas revenue home; pair with a checkout or platform.'); }
        else { score -= 25; warnings.push('Domestic China route does not serve global checkout.'); }
      }

      if (input.needsMoR) {
        if (p.mor) { score += 15; reasons.push('Merchant of record: handles global sales tax/VAT.'); }
        else if (p.leg === 'checkout') exclusions.push('Not a merchant of record, but MoR was required.');
        else warnings.push('Not an MoR (different leg); tax handling must come from the checkout leg.');
      }
      if (input.needsLicenseKeys) {
        if (p.licenseKeys === true) { score += 15; reasons.push('Built-in license keys / digital delivery.'); }
        else if (p.licenseKeys === false && p.leg === 'checkout') { score -= 20; warnings.push('No built-in license keys — build/buy your own licensing.'); }
        else if (p.licenseKeys === null) warnings.push('License-key support unverified.');
      }
      if ((p.charging || []).indexOf(input.charging) >= 0) { score += 8; reasons.push('Supports ' + input.charging + ' charging.'); }
      else if (p.leg === 'checkout') warnings.push('Charging model "' + input.charging + '" not confirmed for this provider.');
      if ((p.productTypes || []).indexOf(input.productType) >= 0) score += 5;
      else if (p.leg === 'checkout') warnings.push('Product type "' + input.productType + '" fit unverified.');

      if (input.hasPayPalSubs) {
        warnings.push('Existing PayPal subscriptions generally cannot be migrated between providers — plan to re-acquire those customers (verify per provider).');
        if (p.paypalSubscriptions === true) { score += 10; reasons.push('Supports PayPal subscriptions going forward.'); }
        else if (p.paypalSubscriptions === false && p.leg === 'checkout') score -= 8;
      }
      if (input.currentProvider === 'lemon-squeezy' && p.lemonMigration && p.lemonMigration !== 'not-applicable' && p.lemonMigration !== 'none-stated') {
        score += 12; reasons.push('Lemon Squeezy migration path: ' + p.lemonMigration);
      }
      if (p.feePercent != null) {
        score += Math.max(0, 12 - p.feePercent * 2); // cheaper headline fee, small weight
        reasons.push('Headline fee ' + p.feePercent + '%' + (p.feeFixedUSD ? ' + $' + p.feeFixedUSD : '') + ' (see fee note; surcharges may apply).');
      } else {
        warnings.push('Fee unverified — not published as a single official rate — confirm your category rate before applying.');
      }
      if (p.id === 'tenpay-global' && market === 'global') {
        score += 10; reasons.push('TenPay Global Checkout: Weixin Mini Program merchants accept global wallets, local real-time payments and cards; consumers need non-mainland WeChat phone numbers (official doc).');
        warnings.push('Mini Program scenario only; separate KYC/settlement from WeChat Pay; pricing not public — confirm with TenPay Global.');
        if (input.productType === 'app' || input.productType === 'game') score += 6;
      }
      if (p.id === 'worldfirst' && market === 'global') {
        score += 8; reasons.push('WorldFirst global positioning: multi-currency account plus Antom global checkout (200+ countries/regions, 300+ methods, 140+ currencies, official page).');
      }
      if (input.monthlyVolumeUSD >= 10000 && p.id === 'polar') warnings.push('At this volume compare Polar paid plans (from $20/mo) vs headline Starter rate.');

      return { id: p.id, name: p.name, leg: p.leg, score: exclusions.length ? -1 : score,
        eligible: exclusions.length === 0, eligibility: elig,
        feePercent: p.feePercent, feeFixedUSD: p.feeFixedUSD, feeNote: p.feeNote,
        reasons: reasons, exclusions: exclusions, warnings: warnings, sources: p.sources };
    });

    var maxScore = Math.max.apply(null, results.filter(function (r) { return r.eligible; }).map(function (r) { return r.score; }).concat([1]));
    results.forEach(function (r) { if (r.eligible) r.score = Math.round(r.score / maxScore * 100); });
    var ranked = results.filter(function (r) { return r.eligible; })
      .sort(function (a, b) { if (b.score !== a.score) return b.score - a.score; var fa = a.feePercent == null ? 99 : a.feePercent, fb = b.feePercent == null ? 99 : b.feePercent; return fa - fb; });
    var excluded = results.filter(function (r) { return !r.eligible; });

    var checklist = [];
    if (input.currentProvider === 'lemon-squeezy') {
      checklist.push('Lemon Squeezy stops processing 2027-03-31 (reported, no extension); start migration by mid-January 2027 — full moves take 4-8 weeks.');
      checklist.push('Export products, customers, discount codes, and license keys before the deadline; hosted files/links and License API die with the platform.');
      checklist.push('Turn off PayPal on Lemon Squeezy first; PayPal subscriptions cannot move — email those customers a re-subscribe offer.');
    }
    if (ranked.length) {
      checklist.push('Apply to top pick (' + ranked[0].name + ') and pass review/KYC before switching checkout links.');
      checklist.push('Run old and new checkout in parallel for at least one billing cycle; verify webhooks, refunds, and dunning.');
    }
    if (input.entityCountry === 'CN' && market === 'global') {
      checklist.push('Pair the checkout leg with a payout/FX leg (e.g. WorldFirst) and confirm FX declaration / settlement path for your entity type.');
    }
    if (market === 'domestic-cn') {
      checklist.push('Confirm filing entity = application entity, pricing page, user agreement and refund terms before applying (common rejection points).');
    }
    checklist.push('Re-verify every fee and eligibility item on official pages on the day you apply — dataset checked ' + data.checkedAt + '.');

    return { ranked: ranked, excluded: excluded, checklist: checklist, checkedAt: data.checkedAt };
  }

  return { evaluate: evaluate, eligibility: eligibility };
});
