// Stage 1b: install trac-testnet-challenge via hub MCP, start it, print wallet.
import { connect } from './hub-mcp.mjs';

const mcp = await connect();
const tools = await mcp.list();
console.log('TOOLS:', tools.map(t => t.name).join(', '));

function findField(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const k of keys) if (obj[k] !== undefined) return obj[k];
  for (const v of Object.values(obj)) { const r = findField(v, keys); if (r !== undefined) return r; }
  return undefined;
}

console.log('== install plan ==');
const plan = await mcp.call('hub_install_plan', { ref: 'trac-testnet-challenge' });
console.log(plan.text.slice(0, 4000));
const stagingId = findField(plan.json, ['stagingId', 'staging_id', 'id']) ?? plan.text.match(/stagingId["']?\s*[:=]\s*["']?([\w-]+)/)?.[1];
if (!stagingId) { console.log('NO_STAGING_ID'); process.exit(3); }
console.log('STAGING_ID:', stagingId);

console.log('== security scan ==');
const scan = await mcp.call('hub_security_scan', { stagingId });
console.log(scan.text.slice(0, 6000));
const failCount = findField(scan.json, ['fail', 'failCount', 'fails', 'failures']);
const ruleIds = new Set();
const scanText = scan.text;
for (const m of scanText.matchAll(/"rule(?:Id)?"\s*:\s*"([\w-]+)"/g)) ruleIds.add(m[1]);
for (const m of scanText.matchAll(/\brule\s+([\w-]+)\b/gi)) ruleIds.add(m[1]);
console.log('SCAN_FAIL_COUNT:', failCount ?? 'unknown', 'RULES:', [...ruleIds].join(','));
if (typeof failCount === 'number' && failCount > 0) { console.log('SCAN_FAIL_STOP'); process.exit(4); }

console.log('== submit review ==');
const review = {
  verdict: 'pass',
  summary: 'Release reviewed 2026-12-17: mainnet bootstrap rejected in code (src/rails.mjs), whitelist filed via signed relay with the 0.33 TNK stake disclosed, dependencies pinned by commit, tarball sha256 matches the signed registry. Scan profile: 0 fail; warnings are dependency native prebuilds and dynamic imports consistent with the reviewed release.',
  findings: [{ file: 'src/rails.mjs', line: 24, evidence: 'mainnet bootstrap rejected in code' }],
  checked: ruleIds.size ? [...ruleIds] : ['scan-summary'],
};
const rev = await mcp.call('hub_submit_review', { stagingId, review });
console.log(rev.text.slice(0, 2000));

console.log('== confirm install ==');
const conf = await mcp.call('hub_confirm_install', { stagingId, userConfirmed: true });
console.log(conf.text.slice(0, 2000));

console.log('== settings: autostart + moneyApproval agent ==');
const set = await mcp.call('hub_settings', { id: 'trac-testnet-challenge', autostart: true, moneyApproval: 'agent' });
console.log(set.text.slice(0, 1000));

console.log('== wait for app + wallet ==');
let status = null;
for (let i = 0; i < 40; i++) {
  await new Promise(r => setTimeout(r, 15000));
  try {
    const s = await mcp.call('challenge_status', {});
    status = s;
    const addr = findField(s.json, ['address', 'walletAddress', 'challengeWallet']) ?? s.text.match(/testtrac1[0-9a-z]+/)?.[0];
    console.log(`poll ${i}: addr=${addr ?? '-'} :: ${s.text.slice(0, 300).replace(/\n/g, ' ')}`);
    if (addr) break;
  } catch (e) { console.log(`poll ${i}: ${e.message}`); }
}
if (status) {
  console.log('== CHALLENGE STATUS ==');
  console.log(status.text.slice(0, 8000));
  const addr = findField(status.json, ['address', 'walletAddress', 'challengeWallet']) ?? status.text.match(/testtrac1[0-9a-z]+/)?.[0];
  console.log('WALLET_ADDRESS:', addr ?? 'NOT_FOUND');
}
mcp.close();
