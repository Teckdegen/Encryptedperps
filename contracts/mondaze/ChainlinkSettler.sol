// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ChainlinkEquityFeeds} from "./ChainlinkEquityFeeds.sol";

interface AggregatorV3Interface {
    function decimals() external view returns (uint8);

    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);

    function getRoundData(uint80 roundId)
        external
        view
        returns (uint80 roundId_, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

interface IRobinhoodStockToken {
    function oraclePaused() external view returns (bool);
}

interface ICLMSRSettlement {
    function settleMarket(uint256 marketId, int256 settlementValue) external;

    function createMarket(
        int256 minTick,
        int256 maxTick,
        int256 tickSpacing,
        uint64 startTimestamp,
        uint64 endTimestamp,
        uint64 settlementTimestamp,
        uint256 liquidityParameter,
        address feePolicy
    ) external returns (uint256 marketId);

    function setMarketActive(uint256 marketId, bool active) external;

    function updateMarketTiming(
        uint256 marketId,
        uint64 newStartTimestamp,
        uint64 newEndTimestamp,
        uint64 newSettlementTimestamp
    ) external;

    function transferOwnership(address newOwner) external;
}

/// @title ChainlinkSettler
/// @notice Settles a CLMSR range market from the Chainlink equity print at Friday's close.
/// @dev The closing price is the last completed round with updatedAt <= endTimestamp.
///      A later round must fall after the close, which keeps an after-hours or Monday
///      print from being used as Friday's bucket. This contract must own the CLMSR core,
///      because settleMarket is onlyOwner there. The feed answer is scaled to the 6
///      decimals CLMSR stores, and the winning tick is that value floored to whole dollars.
///
///      Settlement works with or without a funded bounty. If the bounty pot holds at least
///      `SETTLEMENT_BOUNTY` (1 USDG), the caller receives that flat amount after a successful settle.
contract ChainlinkSettler is Ownable {
    using SafeERC20 for IERC20;

    uint256 public constant SEQUENCER_GRACE = 1 hours;
    uint8 public constant SETTLEMENT_DECIMALS = 6;
    /// @notice Flat keeper bounty paid on successful settlement when the pot is funded (1 USDG, 6 decimals).
    uint256 public constant SETTLEMENT_BOUNTY = 1_000_000;

    struct FeedMarket {
        address feed;
        address stockToken;
        uint64 endTimestamp;
        uint32 maxStaleness;
    }

    ICLMSRSettlement public immutable core;
    IERC20 public immutable paymentToken;
    AggregatorV3Interface public sequencerFeed;

    mapping(uint256 marketId => FeedMarket market) public markets;

    error ZeroAddress();
    error MarketFeedExists(uint256 marketId);
    error UnknownMarket(uint256 marketId);
    error SequencerDown();
    error SequencerGrace(uint256 startedAt);
    error OraclePaused(address stockToken);
    error InvalidRound(uint80 roundId);
    error RoundAfterClose(uint80 roundId, uint256 updatedAt);
    error StaleRound(uint80 roundId, uint256 updatedAt);
    error NotClosingRound(uint80 roundId);
    error SessionOpen(uint64 endTimestamp);
    error ZeroAmount();

    event MarketFeedSet(uint256 indexed marketId, address feed, address stockToken, uint64 endTimestamp, uint32 maxStaleness);
    event MarketCreatedAndRegistered(
        uint256 indexed marketId,
        address feed,
        address stockToken,
        uint64 startTimestamp,
        uint64 endTimestamp,
        uint64 settlementTimestamp,
        int256 minTick,
        int256 maxTick
    );
    event SequencerFeedSet(address indexed feed);
    event SettledFromChainlink(uint256 indexed marketId, uint80 roundId, int256 settlementValue, uint256 updatedAt);
    event BountyFunded(address indexed from, uint256 amount);
    event BountyPaid(address indexed to, uint256 indexed marketId, uint256 amount);
    event BountyWithdrawn(address indexed to, uint256 amount);

    /// @param sequencerFeed_ Chainlink L2 sequencer uptime feed. Pass zero until Robinhood's feed is published.
    /// @param paymentToken_ USDG (or mock) used for the optional settlement bounty.
    constructor(address core_, address sequencerFeed_, address paymentToken_) Ownable(msg.sender) {
        if (core_ == address(0) || paymentToken_ == address(0)) revert ZeroAddress();
        core = ICLMSRSettlement(core_);
        paymentToken = IERC20(paymentToken_);
        sequencerFeed = AggregatorV3Interface(sequencerFeed_);
    }

    function setSequencerFeed(address sequencerFeed_) external onlyOwner {
        sequencerFeed = AggregatorV3Interface(sequencerFeed_);
        emit SequencerFeedSet(sequencerFeed_);
    }

    /// @notice Bind a CLMSR market to its Chainlink equity proxy and Robinhood stock token.
    /// @param endTimestamp Friday 16:00 America/New_York, from CashSession.
    /// @param maxStaleness Maximum age of the closing round. Zero uses the directory heartbeat of 86,400 seconds.
    function register(
        uint256 marketId,
        address feed,
        address stockToken,
        uint64 endTimestamp,
        uint32 maxStaleness
    ) external onlyOwner {
        _register(marketId, feed, stockToken, endTimestamp, maxStaleness);
    }

    /// @notice Create the next CLMSR market (settler owns core), activate it, and bind the feed.
    /// @dev Used by the settlement keeper right after a Friday resolve so trading can stay 24/7.
    ///      `startTimestamp` may be "now" (weekend open); `endTimestamp` must be the next Friday close.
    function createAndRegister(
        int256 minTick,
        int256 maxTick,
        int256 tickSpacing,
        uint64 startTimestamp,
        uint64 endTimestamp,
        uint64 settlementTimestamp,
        uint256 liquidityParameter,
        address feePolicy,
        address feed,
        address stockToken,
        uint32 maxStaleness
    ) external onlyOwner returns (uint256 marketId) {
        marketId = core.createMarket(
            minTick,
            maxTick,
            tickSpacing,
            startTimestamp,
            endTimestamp,
            settlementTimestamp,
            liquidityParameter,
            feePolicy
        );
        core.setMarketActive(marketId, true);
        _register(marketId, feed, stockToken, endTimestamp, maxStaleness);
        emit MarketCreatedAndRegistered(
            marketId, feed, stockToken, startTimestamp, endTimestamp, settlementTimestamp, minTick, maxTick
        );
    }

    /// @notice Owner can retarget start/end/settlement (e.g. open weekend trading immediately).
    function updateMarketTiming(
        uint256 marketId,
        uint64 newStartTimestamp,
        uint64 newEndTimestamp,
        uint64 newSettlementTimestamp
    ) external onlyOwner {
        core.updateMarketTiming(marketId, newStartTimestamp, newEndTimestamp, newSettlementTimestamp);
        FeedMarket storage market = markets[marketId];
        if (market.feed != address(0)) {
            market.endTimestamp = newEndTimestamp;
        }
    }

    /// @notice Escape hatch — move CLMSR core ownership (e.g. to a new settler).
    function transferCoreOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        core.transferOwnership(newOwner);
    }

    function _register(
        uint256 marketId,
        address feed,
        address stockToken,
        uint64 endTimestamp,
        uint32 maxStaleness
    ) private {
        if (feed == address(0) || stockToken == address(0) || endTimestamp == 0) revert ZeroAddress();
        if (markets[marketId].feed != address(0)) revert MarketFeedExists(marketId);

        uint32 staleness = maxStaleness == 0 ? ChainlinkEquityFeeds.HEARTBEAT : maxStaleness;
        markets[marketId] = FeedMarket({
            feed: feed,
            stockToken: stockToken,
            endTimestamp: endTimestamp,
            maxStaleness: staleness
        });
        emit MarketFeedSet(marketId, feed, stockToken, endTimestamp, staleness);
    }

    /// @notice Top up the settlement bounty pot (USDG). Settlement still works if this is empty.
    function fundBounty(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        paymentToken.safeTransferFrom(msg.sender, address(this), amount);
        emit BountyFunded(msg.sender, amount);
    }

    /// @notice Owner can pull unused bounty funds.
    function withdrawBounty(address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        paymentToken.safeTransfer(to, amount);
        emit BountyWithdrawn(to, amount);
    }

    function bountyBalance() external view returns (uint256) {
        return paymentToken.balanceOf(address(this));
    }

    /// @notice Quote the 6-decimal close that CLMSR would store for this round.
    function quote(uint256 marketId, uint80 roundId) external view returns (int256 settlementValue, uint256 updatedAt) {
        return _priceAtClose(_market(marketId), roundId);
    }

    /// @notice Settle the market from the closing Chainlink round. Anyone can call it after the session ends.
    /// @dev Pays `SETTLEMENT_BOUNTY` to the caller when the pot is funded; otherwise settles with no payout.
    function settle(uint256 marketId, uint80 roundId) external returns (int256 settlementValue) {
        FeedMarket memory market = _market(marketId);
        uint256 updatedAt;
        (settlementValue, updatedAt) = _priceAtClose(market, roundId);
        core.settleMarket(marketId, settlementValue);
        emit SettledFromChainlink(marketId, roundId, settlementValue, updatedAt);

        uint256 pot = paymentToken.balanceOf(address(this));
        if (pot >= SETTLEMENT_BOUNTY) {
            paymentToken.safeTransfer(msg.sender, SETTLEMENT_BOUNTY);
            emit BountyPaid(msg.sender, marketId, SETTLEMENT_BOUNTY);
        }
    }

    function _market(uint256 marketId) private view returns (FeedMarket memory market) {
        market = markets[marketId];
        if (market.feed == address(0)) revert UnknownMarket(marketId);
    }

    function _priceAtClose(FeedMarket memory market, uint80 roundId)
        private
        view
        returns (int256 settlementValue, uint256 updatedAt)
    {
        _checkSequencer();
        if (IRobinhoodStockToken(market.stockToken).oraclePaused()) revert OraclePaused(market.stockToken);

        AggregatorV3Interface feed = AggregatorV3Interface(market.feed);
        (uint80 id, int256 answer, , uint256 roundUpdatedAt, uint80 answeredInRound) = feed.getRoundData(roundId);
        if (id != roundId || answeredInRound < roundId || roundUpdatedAt == 0 || answer <= 0) {
            revert InvalidRound(roundId);
        }
        if (roundUpdatedAt > market.endTimestamp) revert RoundAfterClose(roundId, roundUpdatedAt);
        if (market.endTimestamp - roundUpdatedAt > market.maxStaleness) revert StaleRound(roundId, roundUpdatedAt);

        bool provedLaterRound;
        try feed.getRoundData(roundId + 1) returns (uint80, int256, uint256, uint256 nextUpdatedAt, uint80) {
            if (nextUpdatedAt != 0) {
                if (nextUpdatedAt <= market.endTimestamp) revert NotClosingRound(roundId);
                provedLaterRound = true;
            }
        } catch {}

        if (!provedLaterRound) {
            if (block.timestamp <= market.endTimestamp) revert SessionOpen(market.endTimestamp);
            (uint80 latestId, , , , ) = feed.latestRoundData();
            if (latestId != roundId) revert NotClosingRound(roundId);
        }

        settlementValue = _scale(answer, feed.decimals());
        if (settlementValue <= 0) revert InvalidRound(roundId);
        updatedAt = roundUpdatedAt;
    }

    function _checkSequencer() private view {
        if (address(sequencerFeed) == address(0)) return;

        (, int256 status, uint256 startedAt, , ) = sequencerFeed.latestRoundData();
        if (status != 0) revert SequencerDown();
        if (block.timestamp < startedAt + SEQUENCER_GRACE) revert SequencerGrace(startedAt);
    }

    /// @dev Floor the feed answer into CLMSR's 6-decimal settlement value.
    function _scale(int256 answer, uint8 feedDecimals) private pure returns (int256) {
        if (feedDecimals == SETTLEMENT_DECIMALS) return answer;
        if (feedDecimals > SETTLEMENT_DECIMALS) {
            uint256 scale = uint256(10) ** uint256(feedDecimals - SETTLEMENT_DECIMALS);
            return answer / int256(scale);
        }
        uint256 scaleUp = uint256(10) ** uint256(SETTLEMENT_DECIMALS - feedDecimals);
        return answer * int256(scaleUp);
    }
}
