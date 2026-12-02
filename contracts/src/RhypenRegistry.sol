// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Global settings Rhypen controls. Deliberately small: the admin can list
/// stocks for NEW goals, change the swap route, set the robot (operator) and
/// pause the robot. The admin can never move a user's money, and a pause
/// never blocks a user from withdrawing.
contract RhypenRegistry {
    struct Asset {
        bool listed;
        address feed;          // Chainlink-style feed, 8 decimals
        uint32 maxStaleness;   // seconds; feeds have a 24h heartbeat
    }

    address public admin;
    address public pendingAdmin;
    address public operator;   // the keeper robot
    address public swapper;
    address public lendingConnector; // snapshotted into each new vault
    address public immutable usdc;
    bool public paused;

    mapping(address => Asset) public assets;
    address[] public assetList;

    event AdminProposed(address indexed next);
    event AdminChanged(address indexed admin);
    event OperatorSet(address indexed operator);
    event SwapperSet(address indexed swapper);
    event LendingConnectorSet(address indexed connector);
    event AssetSet(address indexed asset, bool listed, address feed, uint32 maxStaleness);
    event Paused(bool paused);

    error NotAdmin();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor(address admin_, address usdc_, address operator_, address swapper_, address connector_) {
        admin = admin_;
        usdc = usdc_;
        operator = operator_;
        swapper = swapper_;
        lendingConnector = connector_;
        emit AdminChanged(admin_);
        emit OperatorSet(operator_);
        emit SwapperSet(swapper_);
        emit LendingConnectorSet(connector_);
    }

    function proposeAdmin(address next) external onlyAdmin {
        pendingAdmin = next;
        emit AdminProposed(next);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin) revert NotAdmin();
        admin = pendingAdmin;
        pendingAdmin = address(0);
        emit AdminChanged(admin);
    }

    function setOperator(address next) external onlyAdmin {
        operator = next;
        emit OperatorSet(next);
    }

    function setSwapper(address next) external onlyAdmin {
        swapper = next;
        emit SwapperSet(next);
    }

    function setLendingConnector(address next) external onlyAdmin {
        lendingConnector = next;
        emit LendingConnectorSet(next);
    }

    function setAsset(address asset, bool listed, address feed, uint32 maxStaleness) external onlyAdmin {
        if (!assets[asset].listed && assets[asset].feed == address(0)) assetList.push(asset);
        assets[asset] = Asset(listed, feed, maxStaleness);
        emit AssetSet(asset, listed, feed, maxStaleness);
    }

    function setPaused(bool p) external onlyAdmin {
        paused = p;
        emit Paused(p);
    }

    function assetCount() external view returns (uint256) {
        return assetList.length;
    }
}
