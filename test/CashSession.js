const { expect } = require("chai");
const { ethers } = require("hardhat");

function easternToUnix(year, month, day, hour, minute, second) {
  const timeZone = "America/New_York";
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const offset = (instant) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(instant));
    const pick = (type) => Number(parts.find((part) => part.type === type).value);
    const asUtc = Date.UTC(pick("year"), pick("month") - 1, pick("day"), pick("hour") % 24, pick("minute"), pick("second"));
    return asUtc - instant;
  };
  const once = wallAsUtc - offset(wallAsUtc);
  return Math.floor((wallAsUtc - offset(once)) / 1000);
}

const MONDAYS = [
  [2026, 1, 5],
  [2026, 3, 2],
  [2026, 3, 9],
  [2026, 3, 30],
  [2026, 10, 12],
  [2026, 10, 26],
  [2026, 11, 2],
];

describe("CashSession", function () {
  let lens;

  before(async function () {
    lens = await ethers.deployContract("CashSessionLens");
    await lens.waitForDeployment();
  });

  for (const [year, month, monday] of MONDAYS) {
    it(`opens ${year}-${month}-${monday} at 09:30 ET and closes that Friday at 16:00 ET`, async function () {
      const start = easternToUnix(year, month, monday, 9, 30, 0);
      const friday = new Date(start * 1000);
      friday.setUTCDate(friday.getUTCDate() + 4);
      const session = await lens.window(year, month, monday);

      const fridayClose = easternToUnix(
        friday.getUTCFullYear(),
        friday.getUTCMonth() + 1,
        friday.getUTCDate(),
        16,
        0,
        0
      );

      expect(session.startTimestamp).to.equal(BigInt(start));
      expect(session.endTimestamp).to.equal(BigInt(fridayClose));
      expect(session.settlementTimestamp).to.equal(session.endTimestamp + 1n);
      expect(session.endTimestamp - session.startTimestamp).to.equal(4n * 86400n + (16n - 9n) * 3600n - 30n * 60n);
    });
  }

  it("rejects a day that is not Monday", async function () {
    await expect(lens.window(2026, 10, 15)).to.be.reverted;
  });

  it("rejects a calendar date that does not exist", async function () {
    await expect(lens.window(2026, 2, 30)).to.be.reverted;
  });
});
