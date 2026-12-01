export const clmsrMarketCoreAbi = [
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "trader",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "name": "PositionClosed",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "trader",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "sellQuantity",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "newQuantity",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "name": "PositionDecreased",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "trader",
        "type": "address"
      },
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "marketId",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "int256",
        "name": "lowerTick",
        "type": "int256"
      },
      {
        "indexed": false,
        "internalType": "int256",
        "name": "upperTick",
        "type": "int256"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "quantity",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "cost",
        "type": "uint256"
      }
    ],
    "name": "PositionOpened",
    "type": "event"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      }
    ],
    "name": "calculateCloseProceeds",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "internalType": "uint128",
        "name": "sellQuantity",
        "type": "uint128"
      }
    ],
    "name": "calculateDecreaseProceeds",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "marketId",
        "type": "uint256"
      },
      {
        "internalType": "int256",
        "name": "lowerTick",
        "type": "int256"
      },
      {
        "internalType": "int256",
        "name": "upperTick",
        "type": "int256"
      },
      {
        "internalType": "uint128",
        "name": "quantity",
        "type": "uint128"
      }
    ],
    "name": "calculateOpenCost",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "cost",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "marketId",
        "type": "uint256"
      },
      {
        "internalType": "int256",
        "name": "lowerTick",
        "type": "int256"
      },
      {
        "internalType": "int256",
        "name": "upperTick",
        "type": "int256"
      },
      {
        "internalType": "uint256",
        "name": "cost",
        "type": "uint256"
      }
    ],
    "name": "calculateQuantityFromCost",
    "outputs": [
      {
        "internalType": "uint128",
        "name": "quantity",
        "type": "uint128"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "minProceeds",
        "type": "uint256"
      }
    ],
    "name": "closePosition",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "internalType": "uint128",
        "name": "sellQuantity",
        "type": "uint128"
      },
      {
        "internalType": "uint256",
        "name": "minProceeds",
        "type": "uint256"
      }
    ],
    "name": "decreasePosition",
    "outputs": [
      {
        "internalType": "uint128",
        "name": "newQuantity",
        "type": "uint128"
      },
      {
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "marketId",
        "type": "uint256"
      }
    ],
    "name": "getMarket",
    "outputs": [
      {
        "components": [
          {
            "internalType": "bool",
            "name": "isActive",
            "type": "bool"
          },
          {
            "internalType": "bool",
            "name": "settled",
            "type": "bool"
          },
          {
            "internalType": "uint64",
            "name": "startTimestamp",
            "type": "uint64"
          },
          {
            "internalType": "uint64",
            "name": "endTimestamp",
            "type": "uint64"
          },
          {
            "internalType": "int256",
            "name": "settlementTick",
            "type": "int256"
          },
          {
            "internalType": "int256",
            "name": "minTick",
            "type": "int256"
          },
          {
            "internalType": "int256",
            "name": "maxTick",
            "type": "int256"
          },
          {
            "internalType": "int256",
            "name": "tickSpacing",
            "type": "int256"
          },
          {
            "internalType": "uint32",
            "name": "numBins",
            "type": "uint32"
          },
          {
            "internalType": "uint256",
            "name": "liquidityParameter",
            "type": "uint256"
          },
          {
            "internalType": "uint32",
            "name": "positionEventsCursor",
            "type": "uint32"
          },
          {
            "internalType": "bool",
            "name": "positionEventsEmitted",
            "type": "bool"
          },
          {
            "internalType": "int256",
            "name": "settlementValue",
            "type": "int256"
          },
          {
            "internalType": "uint64",
            "name": "settlementTimestamp",
            "type": "uint64"
          },
          {
            "internalType": "address",
            "name": "feePolicy",
            "type": "address"
          }
        ],
        "internalType": "struct ICLMSRMarketCore.Market",
        "name": "market",
        "type": "tuple"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "marketId",
        "type": "uint256"
      },
      {
        "internalType": "int256",
        "name": "lowerTick",
        "type": "int256"
      },
      {
        "internalType": "int256",
        "name": "upperTick",
        "type": "int256"
      },
      {
        "internalType": "uint128",
        "name": "quantity",
        "type": "uint128"
      },
      {
        "internalType": "uint256",
        "name": "maxCost",
        "type": "uint256"
      }
    ],
    "name": "openPosition",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "marketId",
        "type": "uint256"
      },
      {
        "internalType": "int256",
        "name": "lowerTick",
        "type": "int256"
      },
      {
        "internalType": "int256",
        "name": "upperTick",
        "type": "int256"
      },
      {
        "internalType": "uint128",
        "name": "quantity",
        "type": "uint128"
      },
      {
        "internalType": "uint256",
        "name": "cost",
        "type": "uint256"
      }
    ],
    "name": "previewOpenFee",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "fee",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "positionId",
        "type": "uint256"
      },
      {
        "internalType": "uint128",
        "name": "sellQuantity",
        "type": "uint128"
      },
      {
        "internalType": "uint256",
        "name": "proceeds",
        "type": "uint256"
      }
    ],
    "name": "previewSellFee",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "fee",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "getPositionContract",
    "outputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "getPaymentToken",
    "outputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const;
