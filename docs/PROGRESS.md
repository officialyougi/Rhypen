# Progress and handoff

Read this first in any new session. Keep it current.

## Deadlines
- Hackathon form: 5 Dec 2026, 11:59pm EST.
- Build: 12 Dec 2026.

## Decisions
- Name: Rhypen. Brand identity canvas: https://claude.ai/artifact/W5HnkFwsqXS55AXZjB5vtT (Plum Night #1B1026, Mango #FFA23A, Sprout #B9E35A, Bloom #CDB8FF, Pulp #FFF4E4; Fraunces soft + Geist).
- One vault per goal (minimal clone). User owns it; robot (operator) acts only within onchain limits.
- Lending connector is delegatecalled and fixed per vault at creation, so the vault owns its own loan position.
- Lender: Aave V4 Equities Hub on Base (7 stocks, deepest) first; Morpho Blue as fallback (AAPLc, GOOGLc, NVDAc, METAc only).
- No US users (hackathon rule: projects that enable trading for US users are out of scope).

## Done
- engine/: glide path, market hours (NYSE holidays 2026-2028), planner (incl. "you're short, add $X" nudge), simulator, time machine on real monthly S&P 500 history (2008, 2020, 2022, 2024). 9/9 tests pass.
- app/: Next.js 15 + wagmi 3 + Base Account (passkey) + paymaster proxy. Screens: landing, home (orchard), new goal (5 steps, personas, eligibility check), goal detail (deposit batch, robot toggle, exit, activity), payday, time machine. Runs on marked sample goals until NEXT_PUBLIC_FACTORY_ADDRESS + NEXT_PUBLIC_BASKET are set. `next build` passes.
- keeper/: reads vaults, cost basis from events, runs engine.plan, sends operator txs with 1% min-out, logs to Supabase. GitHub Actions cron every 15 min in US hours (.github/workflows/keeper.yml); dry-run mode.
- supabase/migrations/0001_init.sql: goals, activity, keeper_runs; public read, service-role write.
- contracts/script/Deploy.s.sol.
- contracts/: RhypenRegistry, GoalVault, GoalVaultFactory, mocks, Foundry unit + fuzz tests. Compiles with solc 0.8.28. Foundry tests run in CI.
- CI workflow (.github/workflows/ci.yml).

## Next
1. Push to GitHub (waiting on repo access), watch CI go green.
2. Real integrations, verified on a Base mainnet fork in CI:
   - B20 stock token addresses, Chainlink feeds, can a contract hold them (compliance policy).
   - Aave V4 Spoke connector (supply / setUsingAsCollateral / borrow / repay / views); confirm function names on fork.
   - Aerodrome swap adapter (stock/USDC pools).
   - Note: standard forge can't simulate B20 precompiles; fork tests need Base's base-forge/base-anvil build.
3. Auto-deposits (Base Account spend permissions) and card top-up (Coinbase Onramp).
4. Deploy contracts to Base mainnet from the owner wallet; connect Vercel + domain.
5. Demo script + video.

## Config received (public)
GitHub repo officialyougi/rhypen. CDP client key + project id, Supabase URL + publishable key: in app/.env.example.

## Waiting on Princess
Link GitHub to Claude (claude.ai Settings > Connectors). Run supabase migration (SQL editor). Owner + operator wallet addresses. Vercel import + secrets. Domain. Funds only before mainnet deploy (~9-10 Dec).

## Mainnet decision (4 Dec 2026)
- Going to Base mainnet (testnet allowed by rules, but real stock tokens, feeds, Aave and Aerodrome only exist on mainnet).
- ADMIN (owner, MetaMask): 0x90e0280f7a94c8Baf3c20afa21f4c61e0953Dc55
- OPERATOR (robot, MetaMask): 0xAEFED6F8e0E07d036b7cd681337f8F0230fdac38
- BASE_RPC_URL GitHub secret added (CDP Node, Base Mainnet).
- Deposits now go through GoalVaultFactory.depositTo(vault, amount) so the CDP paymaster allowlist is just factory + USDC. Owner-only vault calls (robot toggle, exit) are unsponsored.

## Real integrations (4 Dec 2026)
- Stocks (8 decimals, B20 precompiles): AAPLc 0xb200000000000000000000C2e324d24d7eEcd1fb, MSFTc 0xB200000000000000000000Ab99cFa739E253872B, GOOGLc 0xb2000000000000000000002D0BA3164cc74f58B7, AMZNc 0xb200000000000000000000d9192b6B456483C2E8, NVDAc 0xb20000000000000000000078ee7ce2fE4908108C. Cross-checked: base.org/stocks, Coinbase API, Aave address book.
- Feeds (Chainlink NAV, 8 dec, price per token incl. multiplier, freeze when market closed): see contracts/script/BaseMainnet.sol.
- Swaps: AerodromeSwapper -> Aerodrome Slipstream (where ~80-95% of stock volume trades). Deepest USDC pool per stock is discovered onchain across the 3 Slipstream deployments (BaseMainnet.bestRoute) at deploy time.
- Loans: AaveV4Connector -> Aave V4 Equities Hub MAG7 spoke 0x17905Db0e4A3514467539956c084180616AE7B8D (reserve ids looked up live).
- Fork test test/fork/BaseMainnet.fork.t.sol: full goal journey on a copy of mainnet. Needs Foundry >= v1.9.0 + hardfork base:Denim (FOUNDRY_PROFILE=fork). CI job "fork" + deploy rehearsal; ci.yml must be pasted by hand (connector can't write workflows).
- App basket defaults to the five real addresses; only NEXT_PUBLIC_FACTORY_ADDRESS/BLOCK needed after deploy.
- Deploy: script/Deploy.s.sol, ADMIN/OPERATOR baked in. Plan for signing: a /deploy page in the app so the owner signs in MetaMask (no keys in a terminal).
