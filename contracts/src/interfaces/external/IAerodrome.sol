// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Minimal Aerodrome Slipstream (concentrated liquidity) interfaces.
/// Source: github.com/aerodrome-finance/slipstream (periphery/interfaces/ISwapRouter.sol,
/// core/interfaces/ICLFactory.sol). Slipstream keys pools by tick spacing, not fee.
interface ISlipstreamRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        int24 tickSpacing;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);
}

interface ISlipstreamFactory {
    function getPool(address tokenA, address tokenB, int24 tickSpacing) external view returns (address pool);
}
