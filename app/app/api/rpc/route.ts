// Base JSON-RPC, served from rhypen.xyz. Some networks (Nigeria, for one) block
// Coinbase-run hosts, so the browser never talks to an RPC provider directly.
import { NextResponse } from 'next/server';

const READ_ONLY = /^(eth_(blockNumber|call|chainId|estimateGas|feeHistory|gasPrice|getBalance|getBlockBy\w+|getCode|getLogs|getStorageAt|getTransactionBy\w+|getTransactionCount|getTransactionReceipt|maxPriorityFeePerGas|sendRawTransaction)|net_version|web3_clientVersion)$/;

export async function POST(req: Request) {
  const upstream = process.env.BASE_RPC_URL || 'https://mainnet.base.org';
  const body = await req.json().catch(() => null);
  const calls = Array.isArray(body) ? body : [body];
  if (!body || calls.length > 50 || calls.some((c) => !c || typeof c.method !== 'string' || !READ_ONLY.test(c.method))) {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32601, message: 'Method not allowed' } }, { status: 400 });
  }
  try {
    const res = await fetch(upstream, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    return new NextResponse(await res.text(), { status: res.status, headers: { 'content-type': 'application/json' } });
  } catch {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Base network unreachable, try again' } }, { status: 502 });
  }
}
