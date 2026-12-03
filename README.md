# Rhypen

Ready when it's due. Rhypen grows savings for a dated bill (rent, school fees, a wedding) in Coinbase tokenized US stocks on Base, moves it into USDC step by step as the date nears, and, if the market drops in the final weeks, borrows a small capped amount against the shares instead of selling them low. Built for Base's Stocks Maxxing hackathon (Programmable Stock Markets track). Not available to US persons.

## How it fits together

```
 app/  (Next.js, Base Account passkeys, gasless)      user creates goals, deposits, watches them ripen
   |
contracts/  GoalVaultFactory -> GoalVault (one per goal, owned by the user)
   |            guards: oracle-checked slippage, fresh prices, 30% loan cap,
   |            21-day borrow window, payout only to the owner's recipient
   |
keeper/   (scheduled job)  reads each vault, asks engine/ what to do, sends the robot's transactions
   |
engine/   pure TypeScript: glide path, US market hours, lock-in, safety net, time-machine simulator
```

## The trader's rules (engine/src)

- Basket, never one stock: AAPLc 25%, MSFTc 25%, GOOGLc 20%, AMZNc 20%, NVDAc 10%.
- Glide path (balanced): 70% stocks at 12+ months, 50% at 6, 25% at 3, 10% at 1, 0% in the last two weeks. Never above 80%.
- Only trade in US market hours, skipping the first and last 15 minutes, holidays and stale or disagreeing prices.
- Spread selling: at most 10% of the goal's value per day.
- You've already won: if the goal's value reaches the target early, everything locks into USDC.
- Final 21 days: if stocks are down 5%+ from cost, hold them; two days before the due date the safety net borrows the shortfall, capped at 30% of the shares' value. Anything the loan can't safely cover is sold.
- Loans are repaid from new deposits, or by selling once prices recover. If the loan passes 45% of collateral value, shares are sold to bring it back.

## Run the tests

```
cd engine && npm test
cd contracts && npm install && git clone --depth 1 https://github.com/foundry-rs/forge-std lib/forge-std && forge test
```

## Deploy the app (Vercel)

Import the repo, set Root Directory to `app`, keep the Next.js preset, and add the variables from `app/.env.example`. The app runs on clearly marked sample goals until `NEXT_PUBLIC_FACTORY_ADDRESS` and `NEXT_PUBLIC_BASKET` are set.
