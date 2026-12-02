// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {GoalVault} from "./GoalVault.sol";
import {RhypenRegistry} from "./RhypenRegistry.sol";

/// Creates one cheap vault (a minimal clone) per goal. The caller becomes the owner.
contract GoalVaultFactory {
    RhypenRegistry public immutable registry;
    address public immutable implementation;

    mapping(address => address[]) private _goalsOf;
    mapping(address => bool) public isVault;

    event GoalCreated(address indexed owner, address indexed vault, uint256 target, uint64 dueDate, uint8 profile, string name);

    error DueDateInPast();
    error ZeroTarget();
    error NoAssets();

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

    function goalsOf(address owner) external view returns (address[] memory) {
        return _goalsOf[owner];
    }
}
