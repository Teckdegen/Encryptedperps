// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IStakingRewardsNotify {
    function notifyRewardAmount(uint256 reward) external;
}

/**
 * @title ProtocolFeeRouter
 * @notice CLMSR `feeRecipient` sink. Holds trade fees, then splits them.
 * @dev When staking is enabled (stakingRewards != 0): 50% → stakers via StakingRewards,
 *      50% → protocol treasury. When staking is disabled: 100% → protocol treasury.
 *      Anyone may call `distribute()` after the core pushes fee tokens here.
 */
contract ProtocolFeeRouter is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant BPS = 10_000;
    /// @notice Share of fees routed to stakers when staking is enabled.
    uint256 public constant STAKER_SHARE_BPS = 5_000;

    IERC20 public immutable paymentToken;
    address public protocolTreasury;
    IStakingRewardsNotify public stakingRewards;

    error ZeroAddress();
    error NothingToDistribute();

    event ProtocolTreasuryUpdated(address indexed treasury);
    event StakingRewardsUpdated(address indexed stakingRewards);
    event FeesDistributed(uint256 toProtocol, uint256 toStakers);

    constructor(address paymentToken_, address protocolTreasury_, address owner_) Ownable(owner_) {
        if (paymentToken_ == address(0) || protocolTreasury_ == address(0) || owner_ == address(0)) {
            revert ZeroAddress();
        }
        paymentToken = IERC20(paymentToken_);
        protocolTreasury = protocolTreasury_;
    }

    function stakingEnabled() public view returns (bool) {
        return address(stakingRewards) != address(0);
    }

    function setProtocolTreasury(address protocolTreasury_) external onlyOwner {
        if (protocolTreasury_ == address(0)) revert ZeroAddress();
        protocolTreasury = protocolTreasury_;
        emit ProtocolTreasuryUpdated(protocolTreasury_);
    }

    /// @notice Set staking rewards contract. Pass address(0) to disable the staker split.
    function setStakingRewards(address stakingRewards_) external onlyOwner {
        stakingRewards = IStakingRewardsNotify(stakingRewards_);
        emit StakingRewardsUpdated(stakingRewards_);
    }

    /// @notice Split the full payment-token balance according to staking status.
    function distribute() external nonReentrant {
        uint256 bal = paymentToken.balanceOf(address(this));
        if (bal == 0) revert NothingToDistribute();

        if (!stakingEnabled()) {
            paymentToken.safeTransfer(protocolTreasury, bal);
            emit FeesDistributed(bal, 0);
            return;
        }

        uint256 toStakers = (bal * STAKER_SHARE_BPS) / BPS;
        uint256 toProtocol = bal - toStakers;

        if (toProtocol > 0) {
            paymentToken.safeTransfer(protocolTreasury, toProtocol);
        }
        if (toStakers > 0) {
            paymentToken.safeTransfer(address(stakingRewards), toStakers);
            stakingRewards.notifyRewardAmount(toStakers);
        }
        emit FeesDistributed(toProtocol, toStakers);
    }
}
