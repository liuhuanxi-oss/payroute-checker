#!/usr/bin/env node
/* PayRoute MCP server (zero dependencies, stdio JSON-RPC).
   Wraps the existing PayRoute Checker engine so coding agents
   (Claude Code / Codex / Cursor) can call it as a tool.
   Data: providers.json from the pay-route-checker repo (checkedAt inside).
   Nothing here publishes or phones home; it only reads local files. */
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');

function findRepo() {
  const candidates = [
    process.env.PAYROUTE_DIR,
    path.join(__dirname, '..'), // repo root when run as mcp/server.js
    __dirname,
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'engine.js')) &&
        fs.existsSync(path.join(dir, 'providers.json'))) return dir;
  }
  throw new Error('pay-route-checker engine.js/providers.json not found; set PAYROUTE_DIR');
}
const repo = findRepo();
const data = JSON.parse(fs.readFileSync(path.join(repo, 'providers.json'), 'utf8'));
const { evaluate } = require(path.join(repo, 'engine.js'));

const TOOLS = [
  {
    name: 'check_payment_route',
    description:
      'Rank payment routes for an indie developer / small team: global checkout & merchant-of-record platforms, payout/FX legs, and domestic China routes (Alipay 直付通 / WeChat 收付通). Returns ranked routes with reasons, exclusions, warnings, fee notes, official sources and a migration checklist. Dataset checkedAt is included; unverified fields surface as warnings, never guesses. Not financial/tax/legal advice.',
    inputSchema: {
      type: 'object',
      properties: {
        entityCountry: { type: 'string', description: 'ISO country code of the selling entity, e.g. CN, US, HK', default: 'CN' },
        targetMarket: { type: 'string', enum: ['global', 'domestic-cn'], description: 'global = sell worldwide; domestic-cn = sell to mainland China customers in RMB', default: 'global' },
        productType: { type: 'string', enum: ['saas', 'app', 'game', 'digital', 'ecommerce', 'service'], default: 'saas' },
        charging: { type: 'string', enum: ['subscription', 'one-time', 'usage', 'credits'], default: 'subscription' },
        needsMoR: { type: 'boolean', description: 'Need a merchant of record to handle global sales tax/VAT', default: false },
        needsLicenseKeys: { type: 'boolean', default: false },
        hasPayPalSubs: { type: 'boolean', description: 'Existing PayPal subscriptions to migrate', default: false },
        monthlyVolumeUSD: { type: 'number', description: 'Approx monthly volume in USD', default: 0 },
        currentProvider: { type: 'string', description: 'e.g. lemon-squeezy, stripe, paddle', default: '' },
        topN: { type: 'number', description: 'How many ranked routes to return (default 5)', default: 5 },
      },
    },
  },
  {
    name: 'list_payment_routes',
    description: 'List all payment routes in the PayRoute dataset with leg (checkout/payout/domestic), headline fee and sources, plus the dataset checkedAt date.',
    inputSchema: { type: 'object', properties: {} },
  },
];

function callTool(name, args) {
  args = args || {};
  if (name === 'list_payment_routes') {
    return {
      checkedAt: data.checkedAt,
      note: data.note || null,
      routes: data.providers.map(p => ({
        id: p.id, name: p.name, leg: p.leg, mor: !!p.mor,
        feePercent: p.feePercent, feeFixedUSD: p.feeFixedUSD,
        feeNote: p.feeNote, sources: p.sources,
      })),
    };
  }
  if (name === 'check_payment_route') {
    const input = {
      entityCountry: String(args.entityCountry || 'CN').toUpperCase(),
      targetMarket: args.targetMarket || 'global',
      productType: args.productType || 'saas',
      charging: args.charging || 'subscription',
      needsMoR: !!args.needsMoR,
      needsLicenseKeys: !!args.needsLicenseKeys,
      hasPayPalSubs: !!args.hasPayPalSubs,
      monthlyVolumeUSD: Number(args.monthlyVolumeUSD) || 0,
      currentProvider: args.currentProvider || '',
    };
    const r = evaluate(input, data);
    const topN = Math.max(1, Math.min(14, Number(args.topN) || 5));
    return {
      input, checkedAt: r.checkedAt,
      disclaimer: 'Information only, not financial/tax/legal advice. Re-verify fees and eligibility on official pages before applying.',
      ranked: r.ranked.slice(0, topN),
      excluded: r.excluded.map(x => ({ id: x.id, name: x.name, exclusions: x.exclusions })),
      checklist: r.checklist,
    };
  }
  throw new Error('unknown tool: ' + name);
}

function send(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', line => {
  line = line.trim();
  if (!line) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // notification
  try {
    let result;
    if (method === 'initialize') {
      result = {
        protocolVersion: (params && params.protocolVersion) || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'payroute-checker', version: '0.2.0' },
      };
    } else if (method === 'ping') {
      result = {};
    } else if (method === 'tools/list') {
      result = { tools: TOOLS };
    } else if (method === 'tools/call') {
      const out = callTool(params.name, params.arguments);
      result = { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] };
    } else {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found: ' + method } });
      return;
    }
    send({ jsonrpc: '2.0', id, result });
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: -32000, message: String(e && e.message || e) } });
  }
});
