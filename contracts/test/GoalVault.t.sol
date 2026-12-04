// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {RhypenRegistry} from "../src/RhypenRegistry.sol";
import {GoalVault} from "../src/GoalVault.sol";
import {GoalVaultFactory} from "../src/GoalVaultFactory.sol";
import {MockToken, MockFeed, MockSwapper, MockLendingPool, MockLendingConnector} from "./mocks/Mocks.sol";

contract GoalVaultTest is Test {
    address user = makeAddr("amara");
    address landlord = makeAddr("landlord");
    address robot = makeAddr("robot");
    address stranger = makeAddr("stranger");

    MockToken usdc;
    MockToken aapl;
    MockFeed feed;
    MockSwapper swapper;
    MockLendingPool pool;
    RhypenRegistry registry;
    GoalVaultFactory factory;
    GoalVault vault;

    uint256 constant TARGET = 2_400e6;
    uint64 due;

    function setUp() public {
        vm.warp(1_790_000_000);
        usdc = new MockToken("USD Coin", "USDC", 6);
        aapl = new MockToken("Apple (Coinbase)", "AAPLc", 18);
        feed = new MockFeed(200e8); // $200
        swapper = new MockSwapper(address(usdc));
        swapper.setFeed(address(aapl), feed);
        pool = new MockLendingPool(address(usdc));
        MockLendingConnector connector = new MockLendingConnector(pool);
        registry = new RhypenRegistry(address(this), address(usdc), robot, address(swapper), address(connector));
        registry.setAsset(address(aapl), true, address(feed), 26 hours);
        factory = new GoalVaultFactory(registry);

        due = uint64(block.timestamp + 365 days);
        address[] memory a = new address[](1);
        a[0] = address(aapl);
        vm.prank(user);
        vault = GoalVault(factory.createGoal("Rent 2027", TARGET, due, landlord, 1, a));

        usdc.mint(user, 10_000e6);
        vm.startPrank(user);
        usdc.approve(address(vault), type(uint256).max);
        vault.deposit(1_000e6);
        vm.stopPrank();
    }

    function _buy(uint256 usdcIn) internal returns (uint256) {
        uint256 expected = (usdcIn * 1e8 * 1e18) / (200e8 * 1e6);
        vm.prank(robot);
        return vault.buy(address(aapl), usdcIn, (expected * 99) / 100);
    }

    function test_depositThroughFactory() public {
        address mum = makeAddr("mum");
        usdc.mint(mum, 100e6);
        vm.startPrank(mum);
        usdc.approve(address(factory), 100e6);
        factory.depositTo(address(vault), 100e6);
        vm.stopPrank();
        assertEq(usdc.balanceOf(address(vault)), 1_100e6);
        assertEq(usdc.balanceOf(address(factory)), 0);
    }

    function test_depositToRejectsNonVault() public {
        vm.prank(user);
        usdc.approve(address(factory), 1e6);
        vm.prank(user);
        vm.expectRevert(GoalVaultFactory.NotVault.selector);
        factory.depositTo(stranger, 1e6);
    }

    function test_createGoal_setsOwnerAndRecipient() public view {
        assertEq(vault.owner(), user);
        assertEq(vault.recipient(), landlord);
        assertEq(vault.target(), TARGET);
        assertTrue(factory.isVault(address(vault)));
        assertEq(factory.goalsOf(user)[0], address(vault));
    }

    function test_cannotReinitialize() public {
        address[] memory a = new address[](0);
        vm.expectRevert(GoalVault.AlreadyInitialized.selector);
        vault.initialize(stranger, registry, 1, due, stranger, 0, a);
    }

    function test_robotBuysWithinSlippage() public {
        uint256 out = _buy(500e6);
        assertEq(out, 2.5e18);
        assertEq(aapl.balanceOf(address(vault)), 2.5e18);
        assertEq(usdc.balanceOf(address(vault)), 500e6);
    }

    function test_buyRejectsDumpPrice() public {
        vm.prank(robot);
        vm.expectRevert();
        vault.buy(address(aapl), 500e6, 1e18); // asks for far less than fair
    }

    function test_badRouterCannotShortchange() public {
        swapper.setHaircut(500); // router keeps 5%
        uint256 expected = 2.5e18;
        vm.prank(robot);
        vm.expectRevert();
        vault.buy(address(aapl), 500e6, (expected * 99) / 100);
    }

    function test_stalePriceBlocksTrading() public {
        vm.warp(block.timestamp + 27 hours);
        vm.prank(robot);
        vm.expectRevert(abi.encodeWithSelector(GoalVault.StalePrice.selector, address(aapl)));
        vault.buy(address(aapl), 100e6, 0.49e18);
    }

    function test_onlyRobotTrades() public {
        vm.prank(stranger);
        vm.expectRevert(GoalVault.NotOperator.selector);
        vault.buy(address(aapl), 100e6, 0.49e18);
        vm.prank(user);
        vm.expectRevert(GoalVault.NotOperator.selector);
        vault.buy(address(aapl), 100e6, 0.49e18);
    }

    function test_ownerCanSwitchRobotOff() public {
        vm.prank(user);
        vault.setOperatorEnabled(false);
        vm.prank(robot);
        vm.expectRevert(GoalVault.NotOperator.selector);
        vault.buy(address(aapl), 100e6, 0.49e18);
    }

    function test_pauseStopsRobotButNotOwner() public {
        _buy(500e6);
        registry.setPaused(true);
        vm.prank(robot);
        vm.expectRevert(GoalVault.NotOperator.selector);
        vault.sell(address(aapl), 1e18, 196e6);
        vm.prank(user);
        vault.exit();
        assertEq(aapl.balanceOf(user), 2.5e18);
        assertEq(usdc.balanceOf(address(vault)), 0);
    }

    function test_borrowOnlyInFinalWindow() public {
        _buy(500e6);
        address[] memory a = new address[](1);
        a[0] = address(aapl);
        uint256[] memory amt = new uint256[](1);
        amt[0] = 2.5e18;
        vm.prank(robot);
        vm.expectRevert(GoalVault.OutsideBorrowWindow.selector);
        vault.borrow(a, amt, 100e6);
    }

    function test_safetyNetLoanCappedAt30Percent() public {
        _buy(500e6); // 2.5 AAPL = $500
        vm.warp(due - 5 days);
        feed.set(160e8); // market falls 20%: stock now $400
        address[] memory a = new address[](1);
        a[0] = address(aapl);
        uint256[] memory amt = new uint256[](1);
        amt[0] = 2.5e18;
        vm.prank(robot);
        vm.expectRevert(abi.encodeWithSelector(GoalVault.LoanTooLarge.selector, 130e6, 120e6));
        vault.borrow(a, amt, 130e6);
        vm.prank(robot);
        vault.borrow(a, amt, 120e6);
        (uint256 d, uint256 limit) = vault.loanStatus();
        assertEq(d, 120e6);
        assertEq(limit, 120e6);
        assertEq(aapl.balanceOf(address(vault)), 0); // shares kept, not sold
    }

    function test_payoutGoesToRecipientOnlyFromDueDate() public {
        vm.prank(user);
        vault.deposit(1_400e6);
        vm.prank(robot);
        vm.expectRevert(GoalVault.TooEarly.selector);
        vault.payout();
        vm.warp(due);
        vm.prank(robot);
        vault.payout();
        assertEq(usdc.balanceOf(landlord), TARGET);
        assertTrue(vault.paid());
        vm.prank(robot);
        vm.expectRevert(GoalVault.AlreadyPaid.selector);
        vault.payout();
    }

    function test_repayThenReleaseCollateral() public {
        _buy(500e6);
        vm.warp(due - 3 days);
        address[] memory a = new address[](1);
        a[0] = address(aapl);
        uint256[] memory amt = new uint256[](1);
        amt[0] = 2.5e18;
        vm.prank(robot);
        vault.borrow(a, amt, 100e6);
        vm.prank(robot);
        vm.expectRevert();
        vault.releaseCollateral(address(aapl), 2.5e18); // can't strip collateral under a loan
        vm.prank(robot);
        vault.repay(100e6);
        vm.prank(robot);
        vault.releaseCollateral(address(aapl), 2.5e18);
        assertEq(aapl.balanceOf(address(vault)), 2.5e18);
        assertEq(vault.debt(), 0);
    }

    function test_strangerCannotWithdraw() public {
        vm.prank(stranger);
        vm.expectRevert(GoalVault.NotOwner.selector);
        vault.withdraw(address(usdc), 1, stranger);
        vm.prank(robot);
        vm.expectRevert(GoalVault.NotOwner.selector);
        vault.withdraw(address(usdc), 1, robot);
    }

    function test_totalValue() public {
        _buy(500e6);
        assertEq(vault.totalValue(), 1_000e6);
        feed.set(220e8);
        assertEq(vault.totalValue(), 1_050e6);
    }

    function testFuzz_buyNeverAcceptsWorseThan150bps(uint256 usdcIn, uint256 minOut) public {
        usdcIn = bound(usdcIn, 1e6, 1_000e6);
        uint256 expected = (usdcIn * 1e8 * 1e18) / (200e8 * 1e6);
        minOut = bound(minOut, 0, (expected * 9849) / 10_000);
        vm.prank(robot);
        vm.expectRevert();
        vault.buy(address(aapl), usdcIn, minOut);
    }
}
