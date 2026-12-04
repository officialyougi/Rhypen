// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ILendingConnector} from "../interfaces/IRhypen.sol";
import {IAaveV4Spoke} from "../interfaces/external/IAaveV4Spoke.sol";

/// Safety-net loans from Aave V4's Equities Hub on Base (one USDC reserve,
/// stocks as collateral only). The vault DELEGATECALLs this, so `address(this)`
/// is the vault and the vault itself owns the Aave position. No storage is used
/// here: everything is immutable (lives in code), so it can't clash with the
/// vault's storage.
contract AaveV4Connector is ILendingConnector {
    using SafeERC20 for IERC20;

    IAaveV4Spoke public immutable spoke;
    address public immutable usdc;
    uint256 public immutable usdcReserveId;

    error ReserveNotFound(address asset);

    constructor(IAaveV4Spoke spoke_, address usdc_) {
        spoke = spoke_;
        usdc = usdc_;
        usdcReserveId = _find(spoke_, usdc_);
    }

    function supplyCollateral(address asset, uint256 amount) external {
        uint256 id = reserveIdOf(asset);
        IERC20(asset).forceApprove(address(spoke), amount);
        spoke.supply(id, amount, address(this));
        (bool usingAsCollateral,) = spoke.getUserReserveStatus(id, address(this));
        if (!usingAsCollateral) spoke.setUsingAsCollateral(id, true, address(this));
    }

    function withdrawCollateral(address asset, uint256 amount) external {
        spoke.withdraw(reserveIdOf(asset), amount, address(this));
    }

    function borrowUsdc(uint256 amount) external {
        spoke.borrow(usdcReserveId, amount, address(this));
    }

    function repayUsdc(uint256 amount) external {
        IERC20(usdc).forceApprove(address(spoke), amount);
        spoke.repay(usdcReserveId, amount, address(this));
        IERC20(usdc).forceApprove(address(spoke), 0);
    }

    function debtOf(address account) external view returns (uint256) {
        return spoke.getUserTotalDebt(usdcReserveId, account);
    }

    /// Never reverts: a basket stock Aave doesn't list simply has no collateral,
    /// so the vault's value views keep working.
    function collateralOf(address account, address asset) external view returns (uint256) {
        (bool found, uint256 id) = _tryFind(spoke, asset);
        return found ? spoke.getUserSuppliedAssets(id, account) : 0;
    }

    /// Reserve ids are looked up live (the hub has a handful of reserves), so
    /// stocks Aave adds later work without redeploying.
    function reserveIdOf(address asset) public view returns (uint256) {
        return _find(spoke, asset);
    }

    function _find(IAaveV4Spoke s, address asset) private view returns (uint256 id) {
        bool found;
        (found, id) = _tryFind(s, asset);
        if (!found) revert ReserveNotFound(asset);
    }

    function _tryFind(IAaveV4Spoke s, address asset) private view returns (bool, uint256) {
        uint256 n = s.getReserveCount();
        for (uint256 i; i < n; ++i) {
            if (s.getReserve(i).underlying == asset) return (true, i);
        }
        return (false, 0);
    }
}
