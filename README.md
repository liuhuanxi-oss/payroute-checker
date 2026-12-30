# PayRoute Checker

A neutral, open rules engine that helps indie developers and small teams pick a
payment route: checkout / merchant-of-record (MoR) platforms, payout & FX legs
(e.g. WorldFirst global account/checkout, TenPay Global Mini Program checkout), and domestic China routes (Alipay 直付通 / WeChat 收付通) —
ranked with reasons, exclusions, and a migration checklist.

Built for the Lemon Squeezy shutdown window (processing stops 2027-03-31,
reported) and for founders in countries the big platforms don't serve.

## Quick start

- Open `index.html` in any browser (no server, no dependencies, works offline).
- Or use the engine in Node:

```js
const data = require('./providers.json');
const { evaluate } = require('./engine.js');
const result = evaluate({
  entityCountry: 'CN', productType: 'saas', charging: 'subscription',
  needsMoR: true, needsLicenseKeys: false, hasPayPalSubs: false,
  monthlyVolumeUSD: 3000, currentProvider: 'lemon-squeezy'
}, data);
console.log(result.ranked[0], result.checklist);
```

- Run tests: `node test/engine.test.js`

## Use it from your coding agent (MCP)

`mcp/server.js` is a zero-dependency MCP stdio server that wraps the same
engine and dataset, so Claude Code / Cursor (or any MCP client) can check
payment routes without leaving the editor. Clone the repo, then point your
MCP config at the server:

```json
{
  "mcpServers": {
    "payroute": {
      "command": "node",
      "args": ["/path/to/payroute-checker/mcp/server.js"]
    }
  }
}
```

Two tools:

- `check_payment_route` — give it your entity country, target market
  (`global` / `domestic-cn`), product type, charging model, MoR/license-key
  needs, monthly volume and current provider; it returns ranked routes with
  reasons, exclusions, warnings, fee notes, official sources and a migration
  checklist.
- `list_payment_routes` — all 14 routes with leg, headline fee and sources.

It only reads the local `providers.json` (the `checkedAt` date travels with
every answer); unverified fields surface as warnings, never guesses.

中文：在 Claude Code / Cursor 里也能直接用。克隆仓库后把上面的配置里的路径
换成本地 `mcp/server.js` 的实际位置即可，零依赖、只读本地数据。
`check_payment_route` 按主体国家、目标市场、产品类型和收费模式给 14 条路线
排名并说明排除理由；`list_payment_routes` 列出全部路线与费率来源。
未核实的字段会明确标成警告，不会编一个数字糊弄过去。

线上版 / Live: [检测器](https://hot.yqspay.com/payroute/) ·
[费率计算器](https://hot.yqspay.com/payroute/fee-calculator.html)
（输入单笔金额和月笔数，算各路线真实到手成本）。

## How the rules work

`providers.json` is the single source of truth: fees, seller-country
eligibility, MoR status, license keys, charging models, migration notes —
each provider carries `sources` and the dataset carries a `checkedAt` date.
`engine.js` is a pure function: input profile → ranked routes + reasons +
exclusions + warnings + migration checklist. Unknown data is `null` and
surfaces as an "unverified" warning, never a guess.

## Contributing rules

1. Edit `providers.json` only (engine changes need tests).
2. Every fee/eligibility change needs an official-source URL in `sources`
   and a bumped `checkedAt`. Secondary sources must be labelled as reported.
3. If you cannot verify a field, set it to `null` and explain in the note.
4. Add or update a scenario in `test/engine.test.js`; all tests must pass.

## Disclaimer

This tool is for information only and is **not financial, tax, or legal
advice**. Fees, eligibility, and policies change; figures here were checked
on the dataset's `checkedAt` date from the listed sources and may already be
stale. Always confirm current pricing and supported-country lists on each
provider's official pages before applying or migrating.

## Name candidates (domains unverified)

1. **RouteCheck** — literally checks your payment route.
2. **PayRoute** — short, route metaphor, developer-friendly.
3. **MoR Compass** — compass for choosing a merchant of record.
4. **CheckoutAtlas** — atlas/map of global checkout options.
5. **SettlePath** — the path money settles along, payout leg included.
