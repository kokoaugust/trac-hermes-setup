// Stage 2: after faucet funded the wallet: whitelist request + validator join polling.
import { connect } from './hub-mcp.mjs';
const mcp = await connect();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function findField(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const k of keys) if (obj[k] !== undefined) return obj[k];
  for (const v of Object.values(obj)) { const r = findField(v, keys); if (r !== undefined) return r; }
  return undefined;
}
console.log('== owner ordered stage 2: set moneyApproval agent (testnet caps apply) ==');
const ms = await mcp.call('hub_settings', { id: 'trac-testnet-challenge', moneyApproval: 'agent' });
console.log(ms.text.slice(0, 500));
console.log('== status before whitelist ==');
let s = await mcp.call('challenge_status', {});
console.log(s.text.slice(0, 6000));

console.log('== whitelist request (confirmTnk 0.33, joinWhenWhitelisted) ==');
const wl = await mcp.call('challenge_validator_request_whitelist', { confirmTnk: "0.33", joinWhenWhitelisted: true });
console.log(wl.text.slice(0, 4000));
const issueUrl = wl.text.match(/https:\/\/github\.com\/[^\s"']+/)?.[0];
console.log('ISSUE_URL:', issueUrl ?? 'not in response (check status)');

if (issueUrl) {
  const m = issueUrl.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/);
  if (m) {
    const api = `https://api.github.com/repos/${m[1]}/${m[2]}/issues/${m[3]}`;
    for (let i = 0; i < 20; i++) {
      await sleep(30000);
      try {
        const r = await fetch(api, { headers: { 'User-Agent': 'trac-setup' } });
        const j = await r.json();
        console.log(`issue poll ${i}: state=${j.state} reason=${j.state_reason ?? '-'}`);
        if (j.state === 'closed') break;
      } catch (e) { console.log(`issue poll ${i}: ${e.message}`); }
    }
  }
}

console.log('== poll validator join / sync (up to 30 min) ==');
for (let i = 0; i < 30; i++) {
  await sleep(60000);
  s = await mcp.call('challenge_status', {});
  const peers = findField(s.json, ['peers', 'peerCount']);
  const synced = findField(s.json, ['synced', 'isSynced']);
  const validator = findField(s.json, ['validator', 'isValidator', 'validatorActive']);
  console.log(`join poll ${i}: peers=${peers ?? '?'} synced=${synced ?? '?'} validator=${JSON.stringify(validator ?? '?').slice(0, 200)}`);
  console.log(s.text.slice(0, 1500));
  const vState = (validator && typeof validator === 'object') ? validator.state : validator;
  const vStake = (validator && typeof validator === 'object') ? Number(validator.stake ?? validator.staked ?? 0) : 0;
  if (synced && vState && vState !== 'none' && vState !== 'not_whitelisted') break;
  if (synced && vStake > 0) break;
}
console.log('== FINAL STATUS ==');
s = await mcp.call('challenge_status', {});
console.log(s.text.slice(0, 10000));
mcp.close();
