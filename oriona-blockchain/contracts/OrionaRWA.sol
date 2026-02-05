// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Burnable.sol";
import "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

/**
 * @title Oriona Real-World Asset (RWA) Token
 * @author Scarlet Technology
 * @notice Handles fractionalized real estate assets for the Oriona platform.
 */
contract OrionaRWA is ERC1155, Ownable, ERC1155Burnable, ERC1155Supply {
    using Strings for uint256;

    // Mapping from token ID to its metadata URI
    mapping(uint256 => string) private _tokenURIs;
    
    string public name = "Oriona RWA Fragments";
    string public symbol = "ORWA";

    constructor(string memory baseUri) ERC1155(baseUri) Ownable(msg.sender) {}

    /**
     * @dev Sets a specific URI for a token ID (e.g., link to the property legal docs/3D model).
     */
    function setURI(uint256 tokenId, string memory newuri) public onlyOwner {
        _tokenURIs[tokenId] = newuri;
    }

    /**
     * @dev Returns the metadata URI for a specific asset fragment.
     */
    function uri(uint256 tokenId) public view override returns (string memory) {
        return _tokenURIs[tokenId];
    }

    /**
     * @dev Minting function: Creates fragments for a new property.
     * @param account The backend wallet address that will hold the fragments initially.
     * @param id The unique Asset ID (e.g., 1 for Urban Micro-Hub).
     * @param amount Total number of fragments (e.g., 250,000).
     * @param data Additional metadata bytes.
     */
    function mint(address account, uint256 id, uint256 amount, bytes memory data)
        public
        onlyOwner
    {
        _mint(account, id, amount, data);
    }

    /**
     * @dev Batch minting for efficiency if onboarding multiple properties at once.
     */
    function mintBatch(address to, uint256[] memory ids, uint256[] memory amounts, bytes memory data)
        public
        onlyOwner
    {
        _mintBatch(to, ids, amounts, data);
    }

    // Required overrides for ERC1155Supply
    function _update(address from, address to, uint256[] memory ids, uint256[] memory values)
        internal
        override(ERC1155, ERC1155Supply)
    {
        super._update(from, to, ids, values);
    }
}