// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {RhypenRegistry} from "../src/RhypenRegistry.sol";
import {GoalVaultFactory} from "../src/GoalVaultFactory.sol";
import {AerodromeSwapper} from "../src/adapters/AerodromeSwapper.sol";
import {AaveV4Connector} from "../src/adapters/AaveV4Connector.sol";
import {IAaveV4Spoke} from "../src/interfaces/external/IAaveV4Spoke.sol";
import {BaseMainnet as B} from "./BaseMainnet.sol";

/// Deploys Rhypen on Base mainnet with the real stocks, feeds, Aerodrome routes and Aave V4.
/// The broadcaster must be ADMIN (it lists the basket and sets routes).
/// Dry run (no keys, no money):  forge script script/Deploy.s.sol --fork-url $BASE_RPC_URL --hardfork base:Denim
contract Deploy is Script {
    address constant ADMIN = 0x90e0280f7a94c8Baf3c20afa21f4c61e0953Dc55;
    address constant OPERATOR = 0xAEFED6F8e0E07d036b7cd681337f8F0230fdac38;
    /// Feeds update at least every 24h during market hours and freeze when closed;
    /// trades wait for a fresh price after weekends and holidays.
    uint32 constant MAX_STALENESS = 26 hours;

    function run() external returns (address registry, address factory, address swapper, address connector) {
        address admin = vm.envOr("ADMIN", ADMIN);
        address operator = vm.envOr("OPERATOR", OPERATOR);
        (address[] memory assets, address[] memory feeds) = B.basket();

        vm.startBroadcast(admin);
        AerodromeSwapper s = new AerodromeSwapper(B.USDC, admin);
        for (uint256 i; i < assets.length; ++i) {
            (address router, int24 ts, address pool, uint256 depth) = B.bestRoute(assets[i], feeds[i]);
            require(router != address(0), "no Aerodrome pool");
            s.setRoute(assets[i], router, ts);
            console2.log("route", assets[i], pool, depth);
        }
        AaveV4Connector c = new AaveV4Connector(IAaveV4Spoke(B.AAVE_V4_SPOKE), B.USDC);
        RhypenRegistry r = new RhypenRegistry(admin, B.USDC, operator, address(s), address(c));
        for (uint256 i; i < assets.length; ++i) r.setAsset(assets[i], true, feeds[i], MAX_STALENESS);
        GoalVaultFactory f = new GoalVaultFactory(r);
        vm.stopBroadcast();

        (registry, factory, swapper, connector) = (address(r), address(f), address(s), address(c));
        console2.log("NEXT_PUBLIC_FACTORY_ADDRESS", factory);
        console2.log("NEXT_PUBLIC_FACTORY_BLOCK  ", block.number);
        console2.log("registry ", registry);
        console2.log("swapper  ", swapper);
        console2.log("connector", connector);
    }
}
