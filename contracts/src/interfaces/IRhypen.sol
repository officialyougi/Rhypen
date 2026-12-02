// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Chainlink-style price feed. Coinbase stock feeds return token price
/// (underlying x multiplier) with 8 decimals and freeze outside US hours.
interface IPriceFeed {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

/// Swaps one token for another. The vault checks what actually arrived,
/// so a bad router can at worst make a trade fail, never take funds.
interface ISwapper {
    function swapExactIn(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut, address recipient)
        external
        returns (uint256 amountOut);
}

/// A lending connector is DELEGATECALLED by the vault, so the vault itself
/// owns the loan position. Each vault fixes its connector at creation;
/// nobody can swap it later.
interface ILendingConnector {
    function supplyCollateral(address asset, uint256 amount) external;
    function withdrawCollateral(address asset, uint256 amount) external;
    function borrowUsdc(uint256 amount) external;
    function repayUsdc(uint256 amount) external;
    /// Plain views, called normally with the vault's address.
    function debtOf(address account) external view returns (uint256);
    function collateralOf(address account, address asset) external view returns (uint256);
}
