// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ISwapper} from "../interfaces/IRhypen.sol";
import {ISlipstreamRouter} from "../interfaces/external/IAerodrome.sol";

/// Swaps stock <-> USDC on Aerodrome Slipstream, where most tokenized-stock
/// liquidity on Base sits. Each stock has one admin-set route (router + tick
/// spacing). Holds nothing between calls. The vault prices every trade against
/// Chainlink and checks what actually arrived, so a bad route can make a trade
/// fail but can't take money.
contract AerodromeSwapper is ISwapper {
    using SafeERC20 for IERC20;

    struct Route {
        address router;
        int24 tickSpacing;
    }

    address public immutable usdc;
    address public admin;
    address public pendingAdmin;
    mapping(address => Route) public routeOf;

    event RouteSet(address indexed asset, address router, int24 tickSpacing);
    event AdminProposed(address next);
    event AdminChanged(address admin);

    error NotAdmin();
    error NoRoute(address asset);
    error NotUsdcPair();

    constructor(address usdc_, address admin_) {
        usdc = usdc_;
        admin = admin_;
        emit AdminChanged(admin_);
    }

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    function setRoute(address asset, address router, int24 tickSpacing) external onlyAdmin {
        routeOf[asset] = Route(router, tickSpacing);
        emit RouteSet(asset, router, tickSpacing);
    }

    function proposeAdmin(address next) external onlyAdmin {
        pendingAdmin = next;
        emit AdminProposed(next);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin) revert NotAdmin();
        admin = msg.sender;
        pendingAdmin = address(0);
        emit AdminChanged(msg.sender);
    }

    function swapExactIn(address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut, address recipient)
        external
        returns (uint256 amountOut)
    {
        address asset;
        if (tokenIn == usdc) asset = tokenOut;
        else if (tokenOut == usdc) asset = tokenIn;
        else revert NotUsdcPair();
        Route memory r = routeOf[asset];
        if (r.router == address(0)) revert NoRoute(asset);

        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        IERC20(tokenIn).forceApprove(r.router, amountIn);
        amountOut = ISlipstreamRouter(r.router).exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams({
                tokenIn: tokenIn,
                tokenOut: tokenOut,
                tickSpacing: r.tickSpacing,
                recipient: recipient,
                deadline: block.timestamp,
                amountIn: amountIn,
                amountOutMinimum: minOut,
                sqrtPriceLimitX96: 0
            })
        );
        IERC20(tokenIn).forceApprove(r.router, 0);
    }
}
