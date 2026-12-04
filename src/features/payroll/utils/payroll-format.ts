const MONTH_ABBREV = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/**
 * Auto payroll period label: `MMM YYYY`.
 * Example: year=2026, month=12 → "Dec 2026".
 */
export function buildPayrollPeriodLabel(year: number, month: number): string {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw new Error("year must be an integer between 2000 and 2100");
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
        throw new Error("month must be an integer between 1 and 12");
    }
    return `${MONTH_ABBREV[month - 1]} ${year}`;
}

/** Formats a money amount with two decimal places and an optional currency code. */
export function formatMoney(amount: number, currency = "INR"): string {
    if (!Number.isFinite(amount)) return "—";
    const formatted = new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(amount);
    return currency ? `${currency} ${formatted}` : formatted;
}
