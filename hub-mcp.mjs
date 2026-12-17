// Minimal MCP stdio driver for AgentHub (Hermes VM edition).
// Usage: node hub-mcp.mjs list | call <toolName> '<jsonArgs>'
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';

const TH = process.env.TRAC_HOME || `${process.env.HOME}/trac-home`;
const envFile = `${TH}/.dbus-session.env`;
const extraEnv = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) extraEnv[line.slice(0, i)] = line.slice(i + 1);
  }
}
const child = spawn('node', [`${TH}/agent-hub/bin/agent-hub.mjs`, 'mcp'], {
  env: { ...process.env, ...extraEnv, HOME: process.env.HOME, AGENT_HUB_COUNTER: 'off' },
  stdio: ['pipe', 'pipe', 'pipe'],
});
child.stderr.on('data', (d) => process.stderr.write(`[mcp-stderr] ${d}`));
let nextId = 1;
const pending = new Map();
const rl = readline.createInterface({ input: child.stdout });
rl.on('line', (line) => {
  let msg; try { msg = JSON.parse(line); } catch { return; }
  if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
function send(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 900_000);
  });
}
function notify(method, params) { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n'); }
export async function connect() {
  await send('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'trac-setup-driver', version: '0.1' } });
  notify('notifications/initialized', {});
  return {
    async call(name, args = {}) {
      const res = await send('tools/call', { name, arguments: args });
      const text = res.result?.content?.map(c => c.text ?? '').join('\n') ?? JSON.stringify(res.result ?? res);
      let json = null; try { json = JSON.parse(text); } catch {}
      return { text, json, raw: res.result };
    },
    async list() { const r = await send('tools/list', {}); return r.result?.tools ?? []; },
    close() { child.kill(); },
  };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, toolName, argsJson] = process.argv.slice(2);
  const mcp = await connect();
  if (mode === 'list') { console.log(JSON.stringify((await mcp.list()).map(t => t.name), null, 2)); }
  else if (mode === 'call') { const r = await mcp.call(toolName, argsJson ? JSON.parse(argsJson) : {}); console.log(r.text); }
  else { console.error('usage: hub-mcp.mjs list | call <tool> <jsonArgs>'); process.exitCode = 2; }
  mcp.close(); process.exit(process.exitCode ?? 0);
}
