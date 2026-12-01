// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/// @title CashSession
/// @notice Regular NYSE/Nasdaq cash session for one Monday-Friday range market.
/// @dev Wall-clock times are America/New_York, including US daylight saving:
///      trading opens Monday 09:30 and closes Friday 16:00.
///      CLMSR requires settlementTimestamp > endTimestamp, so the settlement
///      gate is one second after the Friday close print.
///      Exchange holidays are not skipped. If Monday or Friday is a full close,
///      pass the week's actual session bounds into the market instead of this window.
library CashSession {
    uint256 internal constant OPEN_HOUR = 9;
    uint256 internal constant OPEN_MINUTE = 30;
    uint256 internal constant CLOSE_HOUR = 16;
    uint256 internal constant CLOSE_MINUTE = 0;

    struct Window {
        uint64 startTimestamp;
        uint64 endTimestamp;
        uint64 settlementTimestamp;
    }

    error NotAMonday(uint256 weekday);
    error InvalidDate();

    /// @param year Calendar year of the week's Monday in America/New_York.
    /// @param month Month of that Monday, 1-12.
    /// @param mondayDay Day of that Monday, 1-31.
    function window(uint256 year, uint256 month, uint256 mondayDay) internal pure returns (Window memory) {
        _requireDate(year, month, mondayDay);
        uint256 dow = _weekday(year, month, mondayDay);
        if (dow != 1) revert NotAMonday(dow);

        uint64 startTimestamp = _easternToUnix(year, month, mondayDay, OPEN_HOUR, OPEN_MINUTE, 0);

        (uint256 fridayYear, uint256 fridayMonth, uint256 fridayDay) =
            _civilFromDays(_daysFromCivil(year, month, mondayDay) + 4);
        uint64 endTimestamp = _easternToUnix(fridayYear, fridayMonth, fridayDay, CLOSE_HOUR, CLOSE_MINUTE, 0);

        return Window({
            startTimestamp: startTimestamp,
            endTimestamp: endTimestamp,
            settlementTimestamp: endTimestamp + 1
        });
    }

    function _easternToUnix(
        uint256 year,
        uint256 month,
        uint256 day,
        uint256 hour,
        uint256 minute,
        uint256 second
    ) private pure returns (uint64) {
        // EDT is UTC-4, EST is UTC-5. Add that many seconds to the wall clock.
        uint256 shift = _isEasternDaylight(year, month, day) ? 4 hours : 5 hours;
        uint256 ts = _daysFromCivil(year, month, day) * 1 days + hour * 1 hours + minute * 1 minutes + second + shift;
        return uint64(ts);
    }

    /// @dev True on weekdays that fall in US daylight time. Transitions are Sunday 02:00, so a Mon-Fri cash week never straddles one.
    function _isEasternDaylight(uint256 year, uint256 month, uint256 day) private pure returns (bool) {
        if (month < 3 || month > 11) return false;
        if (month > 3 && month < 11) return true;

        if (month == 3) {
            return day > _nthWeekday(year, 3, 0, 2);
        }
        return day < _nthWeekday(year, 11, 0, 1);
    }

    /// @dev 0 = Sunday ... 6 = Saturday. Sakamoto's method.
    function _weekday(uint256 year, uint256 month, uint256 day) private pure returns (uint256) {
        uint256 y = year;
        if (month < 3) y -= 1;
        return (y + y / 4 - y / 100 + y / 400 + _sakamoto(month) + day) % 7;
    }

    function _nthWeekday(uint256 year, uint256 month, uint256 weekdayTarget, uint256 n) private pure returns (uint256) {
        uint256 first = _weekday(year, month, 1);
        uint256 delta = (weekdayTarget + 7 - first) % 7;
        return 1 + delta + (n - 1) * 7;
    }

    function _sakamoto(uint256 month) private pure returns (uint256) {
        if (month == 1) return 0;
        if (month == 2) return 3;
        if (month == 3) return 2;
        if (month == 4) return 5;
        if (month == 5) return 0;
        if (month == 6) return 3;
        if (month == 7) return 5;
        if (month == 8) return 1;
        if (month == 9) return 4;
        if (month == 10) return 6;
        if (month == 11) return 2;
        return 4;
    }

    function _requireDate(uint256 year, uint256 month, uint256 day) private pure {
        if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > _daysInMonth(year, month)) {
            revert InvalidDate();
        }
    }

    function _daysInMonth(uint256 year, uint256 month) private pure returns (uint256) {
        if (month == 1 || month == 3 || month == 5 || month == 7 || month == 8 || month == 10 || month == 12) {
            return 31;
        }
        if (month == 4 || month == 6 || month == 9 || month == 11) return 30;
        bool leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
        return leap ? 29 : 28;
    }

    /// @dev Howard Hinnant's civil-from-days, days since 1970-01-01.
    function _daysFromCivil(uint256 year, uint256 month, uint256 day) private pure returns (uint256) {
        int256 y = int256(year);
        if (month <= 2) y -= 1;
        int256 era = y / 400;
        uint256 yoe = uint256(y - era * 400);
        uint256 moy = month > 2 ? month - 3 : month + 9;
        uint256 doy = (153 * moy + 2) / 5 + day - 1;
        uint256 doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        return uint256(era * 146097 + int256(doe) - 719468);
    }

    function _civilFromDays(uint256 z) private pure returns (uint256 year, uint256 month, uint256 day) {
        int256 z2 = int256(z) + 719468;
        int256 era = z2 / 146097;
        uint256 doe = uint256(z2 - era * 146097);
        uint256 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        int256 y = int256(yoe) + era * 400;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        uint256 d = doy - (153 * mp + 2) / 5 + 1;
        uint256 m = mp < 10 ? mp + 3 : mp - 9;
        if (m <= 2) y += 1;
        return (uint256(y), m, d);
    }
}

/// @notice External reader for the Monday-open / Friday-close window.
contract CashSessionLens {
    function window(uint16 year, uint8 month, uint8 mondayDay)
        external
        pure
        returns (uint64 startTimestamp, uint64 endTimestamp, uint64 settlementTimestamp)
    {
        CashSession.Window memory session = CashSession.window(year, month, mondayDay);
        return (session.startTimestamp, session.endTimestamp, session.settlementTimestamp);
    }
}
