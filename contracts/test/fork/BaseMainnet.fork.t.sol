// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {RhypenRegistry} from "../../src/RhypenRegistry.sol";
import {GoalVault} from "../../src/GoalVault.sol";
import {GoalVaultFactory} from "../../src/GoalVaultFactory.sol";
import {AerodromeSwapper} from "../../src/adapters/AerodromeSwapper.sol";
import {AaveV4Connector} from "../../src/adapters/AaveV4Connector.sol";
import {IAaveV4Spoke} from "../../src/interfaces/external/IAaveV4Spoke.sol";
import {IPriceFeed} from "../../src/interfaces/IRhypen.sol";
import {BaseMainnet as B} from "../../script/BaseMainnet.sol";

/// Runs Rhypen against a live copy of Base mainnet: real Coinbase stock tokens
/// (B20 precompiles), real Chainlink feeds, real Aerodrome pools, real Aave V4.
/// Needs Foundry >= v1.9.0 and the Base hardfork:
///   BASE_RPC_URL=... FOUNDRY_PROFILE=fork forge test --match-path 'test/fork/*' -vv
/// Skips itself when BASE_RPC_URL is not set.
contract BaseMainnetForkTest is Test {
    address user = makeAddr("amara");
    address robot = makeAddr("robot");
    address landlord = makeAddr("landlord");

    bool forked;
    RhypenRegistry registry;
    GoalVaultFactory factory;
    AerodromeSwapper swapper;
    AaveV4Connector connector;
    address[] assets;
    address[] feeds;

    function setUp() public {
        string memory rpc = vm.envOr("BASE_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);
        forked = true;

        (assets, feeds) = B.basket();
        swapper = new AerodromeSwapper(B.USDC, address(this));
        for (uint256 i; i < assets.length; ++i) {
            (address router, int24 ts, address pool, uint256 depth) = B.bestRoute(assets[i], feeds[i]);
            require(router != address(0), "no Aerodrome pool");
            swapper.setRoute(assets[i], router, ts);
            console2.log("pool", IERC20Metadata(assets[i]).symbol(), pool);
            console2.log("  depth ($)", depth / 1e6, "tickSpacing", uint256(int256(ts)));
        }
        connector = new AaveV4Connector(IAaveV4Spoke(B.AAVE_V4_SPOKE), B.USDC);
        registry = new RhypenRegistry(address(this), B.USDC, robot, address(swapper), address(connector));
        // CI can run on weekends when feeds are frozen, so allow a week here.
        for (uint256 i; i < assets.length; ++i) registry.setAsset(assets[i], true, feeds[i], 7 days);
        factory = new GoalVaultFactory(registry);
    }

    modifier onFork() {
        if (!forked) vm.skip(true);
        _;
    }

    function test_realStocksAndFeeds() public onFork {
        for (uint256 i; i < assets.length; ++i) {
            IERC20Metadata t = IERC20Metadata(assets[i]);
            assertEq(t.decimals(), 8, "stock decimals");
            assertGt(t.totalSupply(), 0, "stock supply");
            IPriceFeed f = IPriceFeed(feeds[i]);
            assertEq(f.decimals(), 8, "feed decimals");
            (, int256 answer,, uint256 updatedAt,) = f.latestRoundData();
            assertGt(answer, 0, "price");
            console2.log(t.symbol(), uint256(answer) / 1e6, "cents; hours since update", (block.timestamp - updatedAt) / 3600);
        }
    }

    function test_aaveListsEveryBasketStock() public onFork {
        assertEq(IAaveV4Spoke(B.AAVE_V4_SPOKE).getReserve(connector.usdcReserveId()).underlying, B.USDC);
        for (uint256 i; i < assets.length; ++i) {
            uint256 id = connector.reserveIdOf(assets[i]);
            assertEq(IAaveV4Spoke(B.AAVE_V4_SPOKE).getReserve(id).underlying, assets[i]);
        }
    }

    /// The whole life of a goal on real markets: deposit, buy the basket, safety-net
    /// loan against real shares on Aave, repay, sell back, payday, exit.
    /// A stock whose pool is more than 1.5% off Chainlink is refused by the vault
    /// (off-hours pools drift); the robot skips it and carries on, so the test does too.
    function test_fullGoalJourney() public onFork {
        uint64 due = uint64(block.timestamp + 10 days); // inside the 21-day safety-net window
        vm.prank(user);
        GoalVault vault = GoalVault(factory.createGoal("Rent", 100e6, due, landlord, 1, assets));

        deal(B.USDC, user, 2_000e6);
        vm.startPrank(user);
        IERC20(B.USDC).approve(address(factory), 1_500e6);
        factory.depositTo(address(vault), 1_500e6);
        vm.stopPrank();
        assertEq(IERC20(B.USDC).balanceOf(address(vault)), 1_500e6);

        // 1. Robot buys $250 of each stock, never accepting worse than 1.5% under Chainlink.
        address[] memory held = new address[](assets.length);
        uint256 nHeld;
        for (uint256 i; i < assets.length; ++i) {
            uint256 expected = (250e6 * 1e16) / (_price(i) * 1e6);
            vm.prank(robot);
            try vault.buy(assets[i], 250e6, (expected * 9850) / 10_000) returns (uint256 got) {
                held[nHeld++] = assets[i];
                console2.log("bought", IERC20Metadata(assets[i]).symbol(), got, _bps(got, expected));
            } catch {
                console2.log("skipped (pool >1.5% off Chainlink, vault refused)", IERC20Metadata(assets[i]).symbol());
            }
        }
        assertGe(nHeld, 3, "most of the basket bought at fair prices");
        uint256 worth = vault.totalValue();
        console2.log("goal worth after buying ($)", worth / 1e6);
        assertApproxEqRel(worth, 1_500e6, 0.03e18);

        // 2. Safety net: post the first two stocks held on Aave V4, borrow 15% of their value.
        address[] memory col = new address[](2);
        uint256[] memory amt = new uint256[](2);
        (col[0], col[1]) = (held[0], held[1]);
        (amt[0], amt[1]) = (IERC20(col[0]).balanceOf(address(vault)), IERC20(col[1]).balanceOf(address(vault)));
        uint256 loan = 75e6; // 15% of ~$500 posted
        vm.prank(robot);
        vault.borrow(col, amt, loan);
        assertGe(vault.debt(), loan - 1, "debt recorded");
        assertEq(connector.collateralOf(address(vault), col[0]), amt[0], "collateral posted");
        assertEq(IERC20(col[0]).balanceOf(address(vault)), 0, "shares kept on Aave, not sold");
        (uint256 debtNow, uint256 limit) = vault.loanStatus();
        console2.log("loan / limit ($)", debtNow / 1e6, limit / 1e6);

        // ...and the 30% cap holds on real collateral.
        vm.prank(robot);
        vm.expectRevert();
        vault.borrow(new address[](0), new uint256[](0), limit);

        // 3. Repay in full, take the shares back.
        vm.prank(robot);
        vault.repay(type(uint256).max);
        assertEq(vault.debt(), 0, "loan cleared");
        for (uint256 i; i < 2; ++i) {
            uint256 posted = connector.collateralOf(address(vault), col[i]);
            vm.prank(robot);
            vault.releaseCollateral(col[i], posted);
        }
        assertApproxEqAbs(IERC20(col[0]).balanceOf(address(vault)), amt[0], 1, "shares back");

        // 4. Glide into dollars: sell back within 1.5% of Chainlink (skip any drifting pool).
        uint256 sold;
        for (uint256 i; i < assets.length; ++i) {
            uint256 bal = IERC20(assets[i]).balanceOf(address(vault));
            if (bal == 0) continue;
            uint256 expected = (bal * _price(i) * 1e6) / 1e16;
            vm.prank(robot);
            try vault.sell(assets[i], bal, (expected * 9850) / 10_000) returns (uint256 got) {
                ++sold;
                console2.log("sold", IERC20Metadata(assets[i]).symbol(), got, _bps(got, expected));
            } catch {
                console2.log("kept (pool >1.5% off Chainlink, vault refused)", IERC20Metadata(assets[i]).symbol());
            }
        }
        assertGe(sold, 2, "sold back at fair prices");
        uint256 after_ = vault.totalValue();
        console2.log("goal worth after round trip ($ cents)", after_ / 1e4);
        assertApproxEqRel(after_, 1_500e6, 0.03e18, "round trip cost under 3%");

        // 5. Payday: only to the landlord, only from the due date.
        vm.prank(robot);
        vm.expectRevert(GoalVault.TooEarly.selector);
        vault.payout();
        vm.warp(due);
        vm.prank(robot);
        vault.payout();
        assertEq(IERC20(B.USDC).balanceOf(landlord), 100e6);

        // 6. Exit: everything left (dollars and any unsold shares) goes home to the owner.
        vm.prank(user);
        vault.exit();
        assertEq(IERC20(B.USDC).balanceOf(address(vault)), 0);
        for (uint256 i; i < assets.length; ++i) assertEq(IERC20(assets[i]).balanceOf(address(vault)), 0);
        assertGt(IERC20(B.USDC).balanceOf(user), 500e6);
    }

    function _price(uint256 i) internal view returns (uint256) {
        (, int256 answer,,,) = IPriceFeed(feeds[i]).latestRoundData();
        return uint256(answer);
    }

    /// Fill vs Chainlink, in basis points (10000 = exactly the oracle price).
    function _bps(uint256 got, uint256 expected) internal pure returns (uint256) {
        return (got * 10_000) / expected;
    }
}
