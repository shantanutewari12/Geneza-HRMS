const MONTH_ABBREV = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/**
 * Auto period label from start date: `{weekOfMonth} WEEK {Mon}#{yy}`.
 * weekOfMonth = ceil(dayOfMonth / 7). Example: 2026-12-01 → "1 WEEK Dec#26".
 */
export function buildPeriodLabel(startDate: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        throw new Error("startDate must be YYYY-MM-DD");
    }
    const year = Number(startDate.slice(0, 4));
    const month = Number(startDate.slice(5, 7));
    const day = Number(startDate.slice(8, 10));
    if (month < 1 || month > 12 || day < 1 || day > 31) {
        throw new Error("startDate is not a valid calendar day");
    }
    const weekOfMonth = Math.ceil(day / 7);
    const mon = MONTH_ABBREV[month - 1]!;
    const yy = String(year).slice(-2);
    return `${weekOfMonth} WEEK ${mon}#${yy}`;
}
