// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/// @title ChainlinkEquityFeeds
/// @notice Chainlink equity and ETF proxy addresses on Robinhood Chain.
/// @dev Taken from Chainlink's Robinhood mainnet reference directory on 2026-10-15:
///      https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json
///      Each feed is 8 decimals with an 86,400 second heartbeat and reports the token's
///      total-return price (share price times the token multiplier). Register that proxy
///      for the ticker being predicted. Do not apply uiMultiplier again.
library ChainlinkEquityFeeds {
    uint8 internal constant DECIMALS = 8;
    uint32 internal constant HEARTBEAT = 86_400;

    address internal constant AAPL = 0x6B22A786bAa607d76728168703a39Ea9C99f2cD0;
    address internal constant AMD = 0x943A29E7ae51A4798823ca9eEd2ed533B2A22C72;
    address internal constant AMZN = 0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C;
    address internal constant ASML = 0xB4106147E8cce40b7d46124090d373A71b70f87D;
    address internal constant BABA = 0x62Cc8F9b5f56a33c9C8A60c8B92779f523c4E984;
    address internal constant CLSK = 0x810c12D3a554Bc47fd39597Fe3b3AAC4941F50eF;
    address internal constant COIN = 0xA3a468A452940B7D6b69991207B508c609a98Ef2;
    address internal constant CRCL = 0x6652eDf64bA3731C4F2D3ce821A0Fb1f1f6b482a;
    address internal constant CRWV = 0xe1b3aABCAFAd1c94708dc1367dcfF8Aa4407487C;
    address internal constant EWY = 0xEFdf54610B62A7753Ec30bDc380847c12D32e1D1;
    address internal constant GME = 0x27C71df6A64fB476468EdF256CF72c038baB5B67;
    address internal constant GOOGL = 0xF6f373a037c30F0e5010d854385cA89185AE638b;
    address internal constant INTC = 0x3f390C5C24628Ac7C489515402235FeAD71D1913;
    address internal constant IONQ = 0x22EfeC4919baf55F360E0EDee4AbEB26DE4971eb;
    address internal constant META = 0x7C38C00C30BEe9378381E7B6135d7283356D71b1;
    address internal constant MSFT = 0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E;
    address internal constant MSTR = 0x396118bdFB181e6240E74D243F266B061c0edc3D;
    address internal constant MU = 0x425EEFdCf05ed6526C3cE61Af99429A228a6d596;
    address internal constant NBIS = 0xE1D87B116Ba0fe898998f1D140339D1fA1E09705;
    address internal constant NVDA = 0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15;
    address internal constant ORCL = 0x0e6a64a2B58A6693a531E6c555f3A5d042eEA844;
    address internal constant PLTR = 0x820ABedFF239034956B7A9d2F0a331f9F075eB4c;
    address internal constant QQQ = 0x80901d846d5D7B030F26B480776EE3b29374C2ae;
    address internal constant RGTI = 0x2A045cF1C49c61c166C036d2f06FA2D2d984f765;
    address internal constant RHDELL = 0x1C6c8cADBe02E19129c39dDB92281cE4c0bf206b;
    address internal constant RKLB = 0x045477BF65Aef6f4F2386ad0164579e48381CC74;
    address internal constant SLV = 0x209b73908e92Ae021826eD79609845451Ecba2ce;
    address internal constant SNDK = 0xfb133Fa4B7b385802B693a293606682Df47109A3;
    address internal constant SPCX = 0xB265810950ba6c5C0Ff821c9963014a56fD8Bffb;
    address internal constant SPY = 0x319724394D3A0e3669269846abE664Cd621f9f6A;
    address internal constant TSLA = 0x4A1166a659A55625345e9515b32adECea5547C38;
    address internal constant TSM = 0x874cF94aa8eC88Fd9560094dD065f2fB3E41Fc2F;
    address internal constant USO = 0x75a9c76Ef439e2C7c2E5a34Ab105EcFe3766431c;
}

/// @notice Exposes the directory pins so deployment scripts and tests can read them.
contract ChainlinkEquityFeedsReader {
    function decimals() external pure returns (uint8) {
        return ChainlinkEquityFeeds.DECIMALS;
    }

    function heartbeat() external pure returns (uint32) {
        return ChainlinkEquityFeeds.HEARTBEAT;
    }

    function aapl() external pure returns (address) {
        return ChainlinkEquityFeeds.AAPL;
    }

    function nvda() external pure returns (address) {
        return ChainlinkEquityFeeds.NVDA;
    }

    function tsla() external pure returns (address) {
        return ChainlinkEquityFeeds.TSLA;
    }

    function spy() external pure returns (address) {
        return ChainlinkEquityFeeds.SPY;
    }
}
