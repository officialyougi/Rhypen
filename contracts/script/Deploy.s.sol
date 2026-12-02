// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {RhypenRegistry} from "../src/RhypenRegistry.sol";
import {GoalVaultFactory} from "../src/GoalVaultFactory.sol";

/// Deploys the registry and factory, then lists the basket.
/// Env: ADMIN, OPERATOR, SWAPPER, LENDING_CONNECTOR, ASSETS (comma list), FEEDS (comma list, same order)
/// Run (owner wallet signs in the browser via --interactive or a hardware wallet; never paste keys):
///   forge script script/Deploy.s.sol --rpc-url base --broadcast --interactives 1
contract Deploy is Script {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    function run() external {
        address admin = vm.envAddress("ADMIN");
        address operator = vm.envAddress("OPERATOR");
        address swapper = vm.envAddress("SWAPPER");
        address connector = vm.envAddress("LENDING_CONNECTOR");
        address[] memory assets = vm.envAddress("ASSETS", ",");
        address[] memory feeds = vm.envAddress("FEEDS", ",");
        require(assets.length == feeds.length, "assets/feeds length");

        vm.startBroadcast();
        RhypenRegistry registry = new RhypenRegistry(admin, USDC, operator, swapper, connector);
        for (uint256 i; i < assets.length; ++i) registry.setAsset(assets[i], true, feeds[i], 26 hours);
        GoalVaultFactory factory = new GoalVaultFactory(registry);
        vm.stopBroadcast();

        console2.log("registry", address(registry));
        console2.log("factory ", address(factory));
        console2.log("block   ", block.number);
    }
}
