// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPriceFeed, ISwapper, ILendingConnector} from "./interfaces/IRhypen.sol";
import {RhypenRegistry} from "./RhypenRegistry.sol";

/// One vault per goal ("Rent 2027"). The user owns it. Rhypen's robot (the
/// operator) can only rebalance inside hard limits written here:
///   - trades must be within maxSlippageBps of the oracle price,
///   - prices must be fresh,
///   - the safety-net loan is only allowed in the final window and never
///     above maxBorrowBps of the stock posted,
///   - payout goes only to the recipient the owner chose, and not before the due date.
/// The owner can switch the robot off and take everything out at any time.
contract GoalVault {
    using SafeERC20 for IERC20;

    struct AssetCfg {
        address feed;
        uint32 maxStaleness;
        uint8 decimals;
        uint8 feedDecimals;
        bool allowed;
    }

    uint16 public constant MAX_SLIPPAGE_BPS = 150;  // 1.5%
    uint16 public constant MAX_BORROW_BPS = 3000;   // loan <= 30% of posted stock value
    uint32 public constant BORROW_WINDOW = 21 days;

    address public owner;
    RhypenRegistry public registry;
    IERC20 public usdc;
    address public connector;      // fixed at creation
    address public recipient;
    uint256 public target;         // USDC, 6 decimals
    uint64 public dueDate;
    uint8 public profile;          // 0 careful, 1 balanced, 2 bold (read by the robot)
    bool public operatorEnabled;
    bool public paid;
    bool private initialized;
    uint256 private locked = 1;

    address[] public assets;
    mapping(address => AssetCfg) public cfg;

    event Initialized(address indexed owner, uint256 target, uint64 dueDate, address recipient, uint8 profile);
    event Deposited(address indexed from, uint256 amount);
    event Bought(address indexed asset, uint256 usdcIn, uint256 amountOut);
    event Sold(address indexed asset, uint256 amountIn, uint256 usdcOut);
    event CollateralPosted(address indexed asset, uint256 amount);
    event CollateralReleased(address indexed asset, uint256 amount);
    event Borrowed(uint256 usdcAmount, uint256 debtAfter);
    event Repaid(uint256 usdcAmount, uint256 debtAfter);
    event GoalPaid(address indexed recipient, uint256 amount);
    event GoalUpdated(uint256 target, uint64 dueDate);
    event RecipientSet(address indexed recipient);
    event OperatorEnabled(bool enabled);
    event Withdrawn(address indexed token, uint256 amount, address indexed to);

    error AlreadyInitialized();
    error NotOwner();
    error NotOperator();
    error NotAllowed();
    error Reentrant();
    error AssetNotAllowed(address asset);
    error StalePrice(address asset);
    error BadPrice(address asset);
    error MinOutTooLow(uint256 minOut, uint256 floor);
    error ReceivedTooLittle(uint256 got, uint256 minOut);
    error OutsideBorrowWindow();
    error LoanTooLarge(uint256 debt, uint256 limit);
    error TooEarly();
    error AlreadyPaid();
    error ZeroAddress();

    /// The template itself can never be initialized; only its clones can.
    constructor() {
        initialized = true;
    }

    modifier nonReentrant() {
        if (locked != 1) revert Reentrant();
        locked = 2;
        _;
        locked = 1;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyOperator() {
        if (msg.sender != registry.operator() || !operatorEnabled || registry.paused()) revert NotOperator();
        _;
    }

    modifier onlyOwnerOrOperator() {
        if (msg.sender != owner && !(msg.sender == registry.operator() && operatorEnabled && !registry.paused())) {
            revert NotAllowed();
        }
        _;
    }

    /// Called once by the factory right after cloning.
    function initialize(
        address owner_,
        RhypenRegistry registry_,
        uint256 target_,
        uint64 dueDate_,
        address recipient_,
        uint8 profile_,
        address[] calldata assets_
    ) external {
        if (initialized) revert AlreadyInitialized();
        if (owner_ == address(0) || recipient_ == address(0)) revert ZeroAddress();
        initialized = true;
        locked = 1;
        owner = owner_;
        registry = registry_;
        usdc = IERC20(registry_.usdc());
        connector = registry_.lendingConnector();
        target = target_;
        dueDate = dueDate_;
        recipient = recipient_;
        profile = profile_;
        operatorEnabled = true;
        for (uint256 i; i < assets_.length; ++i) {
            (bool listed, address feed, uint32 maxStaleness) = registry_.assets(assets_[i]);
            if (!listed) revert AssetNotAllowed(assets_[i]);
            cfg[assets_[i]] = AssetCfg({
                feed: feed,
                maxStaleness: maxStaleness,
                decimals: IERC20Metadata(assets_[i]).decimals(),
                feedDecimals: IPriceFeed(feed).decimals(),
                allowed: true
            });
            assets.push(assets_[i]);
        }
        emit Initialized(owner_, target_, dueDate_, recipient_, profile_);
    }

    // ---------------------------------------------------------------- money in

    /// Anyone can add money: the owner, an automatic deposit, a relative's gift.
    function deposit(uint256 amount) external nonReentrant {
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit Deposited(msg.sender, amount);
    }

    // ------------------------------------------------------------- robot moves

    function buy(address asset, uint256 usdcIn, uint256 minOut) external onlyOperator nonReentrant returns (uint256 out) {
        AssetCfg memory c = _cfg(asset);
        uint256 expected = (usdcIn * 10 ** (c.feedDecimals + c.decimals)) / (_price(asset, c) * 1e6);
        _checkMinOut(minOut, expected);
        out = _swap(address(usdc), asset, usdcIn, minOut);
        emit Bought(asset, usdcIn, out);
    }

    function sell(address asset, uint256 amountIn, uint256 minUsdcOut) external onlyOperator nonReentrant returns (uint256 out) {
        out = _sell(asset, amountIn, minUsdcOut);
    }

    /// The safety net: post stock as collateral and borrow the shortfall in USDC.
    function borrow(address[] calldata collateralAssets, uint256[] calldata amounts, uint256 usdcAmount)
        external
        onlyOperator
        nonReentrant
    {
        if (block.timestamp + BORROW_WINDOW < dueDate) revert OutsideBorrowWindow();
        for (uint256 i; i < collateralAssets.length; ++i) {
            _cfg(collateralAssets[i]);
            if (amounts[i] == 0) continue;
            _dc(abi.encodeCall(ILendingConnector.supplyCollateral, (collateralAssets[i], amounts[i])));
            emit CollateralPosted(collateralAssets[i], amounts[i]);
        }
        if (usdcAmount > 0) _dc(abi.encodeCall(ILendingConnector.borrowUsdc, (usdcAmount)));
        (uint256 debtNow, uint256 limit) = loanStatus();
        if (debtNow > limit) revert LoanTooLarge(debtNow, limit);
        emit Borrowed(usdcAmount, debtNow);
    }

    function repay(uint256 amount) external onlyOwnerOrOperator nonReentrant {
        _repay(amount);
    }

    /// Sell posted collateral to shrink the loan. The loan can only get safer.
    function deleverage(address asset, uint256 collateralAmount, uint256 minUsdcOut) external onlyOwnerOrOperator nonReentrant {
        (uint256 debtBefore, uint256 limitBefore) = loanStatus();
        _dc(abi.encodeCall(ILendingConnector.withdrawCollateral, (asset, collateralAmount)));
        emit CollateralReleased(asset, collateralAmount);
        uint256 got = _sell(asset, collateralAmount, minUsdcOut);
        _repay(got);
        (uint256 debtAfter, uint256 limitAfter) = loanStatus();
        // ratio after <= ratio before (cross-multiplied), or the loan is gone
        if (debtAfter > 0 && debtAfter * limitBefore > debtBefore * limitAfter && debtAfter > limitAfter) {
            revert LoanTooLarge(debtAfter, limitAfter);
        }
    }

    /// Take collateral back once it is no longer needed.
    function releaseCollateral(address asset, uint256 amount) external onlyOwnerOrOperator nonReentrant {
        _dc(abi.encodeCall(ILendingConnector.withdrawCollateral, (asset, amount)));
        (uint256 debtNow, uint256 limit) = loanStatus();
        if (debtNow > limit) revert LoanTooLarge(debtNow, limit);
        emit CollateralReleased(asset, amount);
    }

    /// Payday. Only to the owner's chosen recipient; the robot can't pay early.
    function payout() external onlyOwnerOrOperator nonReentrant returns (uint256 amount) {
        if (paid) revert AlreadyPaid();
        if (msg.sender != owner && block.timestamp < dueDate) revert TooEarly();
        uint256 bal = usdc.balanceOf(address(this));
        amount = bal < target ? bal : target;
        paid = true;
        usdc.safeTransfer(recipient, amount);
        emit GoalPaid(recipient, amount);
    }

    // --------------------------------------------------------- owner controls

    function setOperatorEnabled(bool on) external onlyOwner {
        operatorEnabled = on;
        emit OperatorEnabled(on);
    }

    function setRecipient(address next) external onlyOwner {
        if (next == address(0)) revert ZeroAddress();
        recipient = next;
        emit RecipientSet(next);
    }

    function updateGoal(uint256 target_, uint64 dueDate_) external onlyOwner {
        target = target_;
        dueDate = dueDate_;
        paid = false;
        emit GoalUpdated(target_, dueDate_);
    }

    function withdraw(address token, uint256 amount, address to) external onlyOwner nonReentrant {
        IERC20(token).safeTransfer(to, amount);
        emit Withdrawn(token, amount, to);
    }

    /// Everything back to the owner: repay any loan, pull collateral, send all.
    function exit() external onlyOwner nonReentrant {
        operatorEnabled = false;
        emit OperatorEnabled(false);
        uint256 d = debt();
        if (d > 0) {
            uint256 cashNow = usdc.balanceOf(address(this));
            _repay(cashNow < d ? cashNow : d);
        }
        // Collateral comes back only once the loan is fully repaid; until then
        // the owner can deposit USDC and call exit() again, or repay() directly.
        bool loanClear = debt() == 0;
        for (uint256 i; i < assets.length; ++i) {
            uint256 posted = connector == address(0) ? 0 : ILendingConnector(connector).collateralOf(address(this), assets[i]);
            if (posted > 0 && loanClear) _dc(abi.encodeCall(ILendingConnector.withdrawCollateral, (assets[i], posted)));
            uint256 bal = IERC20(assets[i]).balanceOf(address(this));
            if (bal > 0) IERC20(assets[i]).safeTransfer(owner, bal);
        }
        uint256 cash = usdc.balanceOf(address(this));
        if (cash > 0) usdc.safeTransfer(owner, cash);
    }

    // ------------------------------------------------------------------ views

    function assetList() external view returns (address[] memory) {
        return assets;
    }

    function price(address asset) external view returns (uint256) {
        return _price(asset, _cfg(asset));
    }

    function debt() public view returns (uint256) {
        return connector == address(0) ? 0 : ILendingConnector(connector).debtOf(address(this));
    }

    /// Current loan and the most it may be (30% of posted stock value).
    function loanStatus() public view returns (uint256 debtNow, uint256 limit) {
        debtNow = debt();
        uint256 posted;
        for (uint256 i; i < assets.length; ++i) {
            uint256 amt = connector == address(0) ? 0 : ILendingConnector(connector).collateralOf(address(this), assets[i]);
            if (amt > 0) posted += _usdValue(assets[i], amt);
        }
        limit = (posted * MAX_BORROW_BPS) / 10_000;
    }

    /// Net worth of the goal in USDC (6 decimals): cash + stock + posted stock - loan.
    function totalValue() external view returns (uint256 v) {
        v = usdc.balanceOf(address(this));
        for (uint256 i; i < assets.length; ++i) {
            uint256 amt = IERC20(assets[i]).balanceOf(address(this));
            if (connector != address(0)) amt += ILendingConnector(connector).collateralOf(address(this), assets[i]);
            if (amt > 0) v += _usdValue(assets[i], amt);
        }
        uint256 d = debt();
        v = v > d ? v - d : 0;
    }

    // --------------------------------------------------------------- internals

    function _cfg(address asset) internal view returns (AssetCfg memory c) {
        c = cfg[asset];
        if (!c.allowed) revert AssetNotAllowed(asset);
    }

    function _price(address asset, AssetCfg memory c) internal view returns (uint256) {
        (, int256 answer,, uint256 updatedAt,) = IPriceFeed(c.feed).latestRoundData();
        if (answer <= 0) revert BadPrice(asset);
        if (block.timestamp - updatedAt > c.maxStaleness) revert StalePrice(asset);
        return uint256(answer);
    }

    function _usdValue(address asset, uint256 amount) internal view returns (uint256) {
        AssetCfg memory c = cfg[asset];
        (, int256 answer,,,) = IPriceFeed(c.feed).latestRoundData();
        if (answer <= 0) return 0;
        return (amount * uint256(answer) * 1e6) / 10 ** (c.feedDecimals + c.decimals);
    }

    function _checkMinOut(uint256 minOut, uint256 expected) internal pure {
        uint256 floor = (expected * (10_000 - MAX_SLIPPAGE_BPS)) / 10_000;
        if (minOut < floor) revert MinOutTooLow(minOut, floor);
    }

    function _sell(address asset, uint256 amountIn, uint256 minUsdcOut) internal returns (uint256 out) {
        AssetCfg memory c = _cfg(asset);
        uint256 expected = (amountIn * _price(asset, c) * 1e6) / 10 ** (c.feedDecimals + c.decimals);
        _checkMinOut(minUsdcOut, expected);
        out = _swap(asset, address(usdc), amountIn, minUsdcOut);
        emit Sold(asset, amountIn, out);
    }

    function _swap(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut) internal returns (uint256 got) {
        address swapper = registry.swapper();
        uint256 before = IERC20(tokenOut).balanceOf(address(this));
        IERC20(tokenIn).forceApprove(swapper, amountIn);
        ISwapper(swapper).swapExactIn(tokenIn, tokenOut, amountIn, minOut, address(this));
        IERC20(tokenIn).forceApprove(swapper, 0);
        got = IERC20(tokenOut).balanceOf(address(this)) - before;
        if (got < minOut) revert ReceivedTooLittle(got, minOut);
    }

    function _repay(uint256 amount) internal {
        uint256 d = debt();
        if (amount > d) amount = d;
        if (amount == 0) return;
        _dc(abi.encodeCall(ILendingConnector.repayUsdc, (amount)));
        emit Repaid(amount, debt());
    }

    function _dc(bytes memory data) internal {
        (bool ok, bytes memory ret) = connector.delegatecall(data);
        if (!ok) {
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
    }
}
