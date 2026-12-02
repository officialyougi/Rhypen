// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPriceFeed, ISwapper, ILendingConnector} from "../../src/interfaces/IRhypen.sol";

contract MockToken is ERC20 {
    uint8 private immutable _dec;

    constructor(string memory n, string memory s, uint8 d) ERC20(n, s) {
        _dec = d;
    }

    function decimals() public view override returns (uint8) {
        return _dec;
    }

    function mint(address to, uint256 amt) external {
        _mint(to, amt);
    }
}

contract MockFeed is IPriceFeed {
    int256 public answer;
    uint256 public updatedAt;

    constructor(int256 a) {
        answer = a;
        updatedAt = block.timestamp;
    }

    function set(int256 a) external {
        answer = a;
        updatedAt = block.timestamp;
    }

    function setUpdatedAt(uint256 t) external {
        updatedAt = t;
    }

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }
}

/// Swaps at the feed price minus `haircutBps`, minting output tokens.
contract MockSwapper is ISwapper {
    mapping(address => MockFeed) public feedOf;
    address public usdc;
    uint256 public haircutBps;

    constructor(address usdc_) {
        usdc = usdc_;
    }

    function setFeed(address token, MockFeed f) external {
        feedOf[token] = f;
    }

    function setHaircut(uint256 bps) external {
        haircutBps = bps;
    }

    function swapExactIn(address tokenIn, address tokenOut, uint256 amountIn, uint256, address recipient)
        external
        returns (uint256 out)
    {
        IERC20(tokenIn).transferFrom(msg.sender, address(this), amountIn);
        if (tokenIn == usdc) {
            uint256 p = uint256(feedOf[tokenOut].answer());
            out = (amountIn * 1e8 * 1e18) / (p * 1e6);
        } else {
            uint256 p = uint256(feedOf[tokenIn].answer());
            out = (amountIn * p * 1e6) / (1e8 * 1e18);
        }
        out = (out * (10_000 - haircutBps)) / 10_000;
        MockToken(tokenOut).mint(recipient, out);
    }
}

/// A toy lender: positions are keyed by msg.sender (the vault).
contract MockLendingPool {
    address public usdc;
    mapping(address => uint256) public debtOf;
    mapping(address => mapping(address => uint256)) public collateralOf;

    constructor(address usdc_) {
        usdc = usdc_;
    }

    function supply(address asset, uint256 amount) external {
        IERC20(asset).transferFrom(msg.sender, address(this), amount);
        collateralOf[msg.sender][asset] += amount;
    }

    function withdraw(address asset, uint256 amount) external {
        collateralOf[msg.sender][asset] -= amount;
        IERC20(asset).transfer(msg.sender, amount);
    }

    function borrow(uint256 amount) external {
        debtOf[msg.sender] += amount;
        MockToken(usdc).mint(msg.sender, amount);
    }

    function repay(uint256 amount) external {
        IERC20(usdc).transferFrom(msg.sender, address(this), amount);
        debtOf[msg.sender] -= amount;
    }
}

/// Delegatecalled by the vault; holds no storage, only an immutable pool address.
contract MockLendingConnector is ILendingConnector {
    MockLendingPool public immutable pool;

    constructor(MockLendingPool p) {
        pool = p;
    }

    function supplyCollateral(address asset, uint256 amount) external {
        IERC20(asset).approve(address(pool), amount);
        pool.supply(asset, amount);
    }

    function withdrawCollateral(address asset, uint256 amount) external {
        pool.withdraw(asset, amount);
    }

    function borrowUsdc(uint256 amount) external {
        pool.borrow(amount);
    }

    function repayUsdc(uint256 amount) external {
        IERC20(pool.usdc()).approve(address(pool), amount);
        pool.repay(amount);
    }

    function debtOf(address account) external view returns (uint256) {
        return pool.debtOf(account);
    }

    function collateralOf(address account, address asset) external view returns (uint256) {
        return pool.collateralOf(account, asset);
    }
}
