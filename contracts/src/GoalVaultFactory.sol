// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {GoalVault} from "./GoalVault.sol";
import {RhypenRegistry} from "./RhypenRegistry.sol";

/// Creates one cheap vault (a minimal clone) per goal. The caller becomes the owner.
contract GoalVaultFactory {
    using SafeERC20 for IERC20;

    RhypenRegistry public immutable registry;
    address public immutable implementation;

    mapping(address => address[]) private _goalsOf;
    mapping(address => bool) public isVault;

    event DepositedTo(address indexed vault, address indexed from, uint256 amount);
    event GoalCreated(address indexed owner, address indexed vault, uint256 target, uint64 dueDate, uint8 profile, string name);

    error DueDateInPast();
    error ZeroTarget();
    error NoAssets();
    error NotVault();

    constructor(RhypenRegistry registry_) {
        registry = registry_;
        implementation = address(new GoalVault());
    }

    /// `name` is only emitted so the app can show it; it is not stored onchain.
    function createGoal(
        string calldata name,
        uint256 target,
        uint64 dueDate,
        address recipient,
        uint8 profile,
        address[] calldata assets
    ) external returns (address vault) {
        if (dueDate <= block.timestamp) revert DueDateInPast();
        if (target == 0) revert ZeroTarget();
        if (assets.length == 0) revert NoAssets();
        vault = Clones.clone(implementation);
        GoalVault(vault).initialize(msg.sender, registry, target, dueDate, recipient == address(0) ? msg.sender : recipient, profile, assets);
        _goalsOf[msg.sender].push(vault);
        isVault[vault] = true;
        emit GoalCreated(msg.sender, vault, target, dueDate, profile, name);
    }

    /// Adds USDC to any Rhypen goal. Routed through the factory so the gas sponsor
    /// only has to allowlist two addresses (this factory and USDC), not every vault.
    /// USDC goes straight from the sender to the vault; the factory never holds it.
    function depositTo(address vault, uint256 amount) external {
        if (!isVault[vault]) revert NotVault();
        IERC20(registry.usdc()).safeTransferFrom(msg.sender, vault, amount);
        emit DepositedTo(vault, msg.sender, amount);
    }

    function goalsOf(address owner) external view returns (address[] memory) {
        return _goalsOf[owner];
    }
}
