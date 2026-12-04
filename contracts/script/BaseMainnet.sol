// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ISlipstreamFactory} from "../src/interfaces/external/IAerodrome.sol";
import {IPriceFeed} from "../src/interfaces/IRhypen.sol";

/// Real Base mainnet addresses, each cross-checked against two sources and EIP-55 checksums.
/// Stocks: base.org/stocks + Coinbase API (api.coinbase.com/v1/tokenized-stocks) + Aave address book.
/// Feeds: Coinbase API /v1/tokenized-stocks/nav-feeds (Chainlink, 8 decimals, price per token).
/// Aerodrome: github.com/aerodrome-finance/slipstream README. Aave: aave-dao/aave-address-book AaveV4Base.sol.
library BaseMainnet {
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address internal constant AAPLc = 0xb200000000000000000000C2e324d24d7eEcd1fb;
    address internal constant MSFTc = 0xB200000000000000000000Ab99cFa739E253872B;
    address internal constant GOOGLc = 0xb2000000000000000000002D0BA3164cc74f58B7;
    address internal constant AMZNc = 0xb200000000000000000000d9192b6B456483C2E8;
    address internal constant NVDAc = 0xb20000000000000000000078ee7ce2fE4908108C;

    address internal constant AAPLc_FEED = 0x787f13dEa48Db0897CbCDD985de77809D837F988;
    address internal constant MSFTc_FEED = 0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c;
    address internal constant GOOGLc_FEED = 0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2;
    address internal constant AMZNc_FEED = 0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295;
    address internal constant NVDAc_FEED = 0x04689a41629776563E6822F76f2e57D148d28513;

    /// Aave V4 Equities Hub, "MAG7" spoke: one USDC reserve, the stocks as collateral.
    address internal constant AAVE_V4_SPOKE = 0x17905Db0e4A3514467539956c084180616AE7B8D;

    /// Aerodrome Slipstream deployments (factory, router), newest first.
    address internal constant CL_FACTORY_V3 = 0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef;
    address internal constant CL_ROUTER_V3 = 0x698Cb2b6dd822994581fEa6eA4Fc755d1363A92F;
    address internal constant CL_FACTORY_V2 = 0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a;
    address internal constant CL_ROUTER_V2 = 0xcbBb8035cAc7D4B3Ca7aBb74cF7BdF900215Ce0D;
    address internal constant CL_FACTORY_V1 = 0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A;
    address internal constant CL_ROUTER_V1 = 0xBE6D8f0d05cC4be24d5167a3eF062215bE6D18a5;

    function basket() internal pure returns (address[] memory a, address[] memory f) {
        a = new address[](5);
        f = new address[](5);
        (a[0], f[0]) = (AAPLc, AAPLc_FEED);
        (a[1], f[1]) = (MSFTc, MSFTc_FEED);
        (a[2], f[2]) = (GOOGLc, GOOGLc_FEED);
        (a[3], f[3]) = (AMZNc, AMZNc_FEED);
        (a[4], f[4]) = (NVDAc, NVDAc_FEED);
    }

    /// Finds the deepest stock/USDC Slipstream pool across all three deployments and
    /// common tick spacings. Depth = USD value held (USDC + stock at the Chainlink price),
    /// because a concentrated-liquidity pool can sit mostly on one side.
    function bestRoute(address asset, address feed)
        internal
        view
        returns (address router, int24 tickSpacing, address pool, uint256 depth)
    {
        address[3] memory factories = [CL_FACTORY_V3, CL_FACTORY_V2, CL_FACTORY_V1];
        address[3] memory routers = [CL_ROUTER_V3, CL_ROUTER_V2, CL_ROUTER_V1];
        int24[6] memory spacings = [int24(1), 10, 50, 100, 200, 2000];
        (, int256 px,,,) = IPriceFeed(feed).latestRoundData();
        for (uint256 i; i < 3; ++i) {
            for (uint256 j; j < 6; ++j) {
                address p;
                try ISlipstreamFactory(factories[i]).getPool(USDC, asset, spacings[j]) returns (address got) {
                    p = got;
                } catch {
                    continue;
                }
                if (p == address(0)) continue;
                // stock has 8 decimals, feed 8 decimals -> USD with 6 decimals
                uint256 d = IERC20(USDC).balanceOf(p) + (IERC20(asset).balanceOf(p) * uint256(px)) / 1e10;
                if (d > depth) (router, tickSpacing, pool, depth) = (routers[i], spacings[j], p, d);
            }
        }
    }
}
