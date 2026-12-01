// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/// @title RobinhoodUsdg
/// @notice Canonical USDG collateral on Robinhood Chain. CLMSR pays and settles in a 6-decimal token, and USDG is 6 decimals.
library RobinhoodUsdg {
    /// @dev Robinhood Chain mainnet.
    uint256 internal constant CHAIN_ID = 4663;

    /// @dev Robinhood Chain testnet.
    uint256 internal constant TESTNET_CHAIN_ID = 46630;

    /// @dev Global Dollar proxy. Interact with this address; the implementation behind it can change.
    address internal constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;

    uint8 internal constant DECIMALS = 6;
}
