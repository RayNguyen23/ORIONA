// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title OrionaFragments
 * @notice On-chain representation of Oriona fragment ownership.
 *        Asset prices and market logic stay off-chain (Oriona backend).
 *        Only mint/burn by backend; optional transfer for secondary market later.
 */
contract OrionaFragments {
    address public minter; // Oriona backend (or multisig)
    // owner => assetId => fragment balance
    mapping(address => mapping(uint256 => uint256)) private _balances;
    // assetId => total supply (fragments in circulation)
    mapping(uint256 => uint256) public totalSupply;

    event TransferSingle(
        address indexed operator,
        address indexed from,
        address indexed to,
        uint256 assetId,
        uint256 amount
    );
    event Mint(address indexed to, uint256 assetId, uint256 amount);
    event Burn(address indexed from, uint256 assetId, uint256 amount);

    error OnlyMinter();
    error ZeroAddress();
    error ZeroAmount();

    constructor() {
        minter = msg.sender;
    }

    modifier onlyMinter() {
        if (msg.sender != minter) revert OnlyMinter();
        _;
    }

    function setMinter(address _minter) external onlyMinter {
        if (_minter == address(0)) revert ZeroAddress();
        minter = _minter;
    }

    /**
     * @notice Balance of fragments for owner and assetId.
     */
    function balanceOf(address owner, uint256 assetId) external view returns (uint256) {
        return _balances[owner][assetId];
    }

    /**
     * @notice Mint fragments to user (e.g. after buy on Oriona app).
     */
    function mint(address to, uint256 assetId, uint256 amount) external onlyMinter {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        _balances[to][assetId] += amount;
        totalSupply[assetId] += amount;
        emit TransferSingle(msg.sender, address(0), to, assetId, amount);
        emit Mint(to, assetId, amount);
    }

    /**
     * @notice Burn fragments from user (e.g. after sell on Oriona app).
     */
    function burn(address from, uint256 assetId, uint256 amount) external onlyMinter {
        if (from == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (_balances[from][assetId] < amount) revert("Insufficient balance");
        unchecked {
            _balances[from][assetId] -= amount;
            totalSupply[assetId] -= amount;
        }
        emit TransferSingle(msg.sender, from, address(0), assetId, amount);
        emit Burn(from, assetId, amount);
    }
}
