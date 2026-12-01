// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

contract MockChainlinkFeed {
    uint8 public decimals = 8;
    uint80 public latestRoundId;

    struct Round {
        int256 answer;
        uint256 updatedAt;
        uint80 answeredInRound;
        bool exists;
    }

    mapping(uint80 => Round) public rounds;

    error RoundMissing(uint80 roundId);

    function setDecimals(uint8 nextDecimals) external {
        decimals = nextDecimals;
    }

    function setRound(uint80 roundId, int256 answer, uint256 updatedAt) external {
        rounds[roundId] = Round({answer: answer, updatedAt: updatedAt, answeredInRound: roundId, exists: true});
        if (roundId > latestRoundId) latestRoundId = roundId;
    }

    function setAnsweredInRound(uint80 roundId, uint80 answeredInRound) external {
        rounds[roundId].answeredInRound = answeredInRound;
    }

    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        return getRoundData(latestRoundId);
    }

    function getRoundData(uint80 roundId)
        public
        view
        returns (uint80, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        Round memory round = rounds[roundId];
        if (!round.exists) revert RoundMissing(roundId);
        return (roundId, round.answer, round.updatedAt, round.updatedAt, round.answeredInRound);
    }
}

contract MockSequencerFeed {
    int256 public status;
    uint256 public startedAt = 1;

    function set(int256 nextStatus, uint256 nextStartedAt) external {
        status = nextStatus;
        startedAt = nextStartedAt;
    }

    function latestRoundData()
        external
        view
        returns (uint80, int256, uint256, uint256, uint80)
    {
        return (1, status, startedAt, startedAt, 1);
    }
}

contract MockStockToken {
    bool public oraclePaused;

    function setPaused(bool paused) external {
        oraclePaused = paused;
    }
}

contract MockCLMSRCore {
    uint256 public lastMarketId;
    int256 public lastSettlementValue;
    uint256 public calls;
    uint256 public nextMarketId = 1;
    uint256 public lastCreatedMarketId;
    bool public lastActive;

    function settleMarket(uint256 marketId, int256 settlementValue) external {
        lastMarketId = marketId;
        lastSettlementValue = settlementValue;
        calls += 1;
    }

    function createMarket(
        int256,
        int256,
        int256,
        uint64,
        uint64,
        uint64,
        uint256,
        address
    ) external returns (uint256 marketId) {
        marketId = nextMarketId;
        nextMarketId += 1;
        lastCreatedMarketId = marketId;
    }

    function setMarketActive(uint256, bool active) external {
        lastActive = active;
    }

    function updateMarketTiming(uint256, uint64, uint64, uint64) external {}

    function transferOwnership(address) external {}
}
