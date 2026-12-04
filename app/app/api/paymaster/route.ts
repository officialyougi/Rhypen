// Gas sponsor + bundler, served from rhypen.xyz: forwards to Coinbase's paymaster
// so the secret URL never reaches the browser, users never need ETH for gas, and
// it works on networks that block Coinbase-run hosts. Which contracts get sponsored
// is restricted in the CDP portal's paymaster allowlist (Rhypen's factory and USDC).
import { NextResponse } from 'next/server';

const ALLOWED_METHODS = new Set([
  'pm_getPaymasterStubData', 'pm_getPaymasterData', 'pm_sponsorUserOperation',
  'eth_sendUserOperation', 'eth_estimateUserOperationGas', 'eth_getUserOperationByHash',
  'eth_getUserOperationReceipt', 'eth_supportedEntryPoints', 'eth_chainId',
]);

export async function POST(req: Request) {
  const url = process.env.CDP_PAYMASTER_URL;
  if (!url) return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Paymaster not configured' } }, { status: 503 });
  const body = await req.json().catch(() => null);
  if (!body || !ALLOWED_METHODS.has(body.method)) {
    return NextResponse.json({ jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32601, message: 'Method not allowed' } }, { status: 400 });
  }
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return new NextResponse(await res.text(), { status: res.status, headers: { 'content-type': 'application/json' } });
}
