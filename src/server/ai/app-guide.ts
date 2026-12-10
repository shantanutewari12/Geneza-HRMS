/**
 * Friendly “where to click in Geneza” guides when Ask AI can’t fetch personal/app data.
 */

type Guide = {
    id: string;
    patterns: RegExp[];
    reply: string;
};

const GUIDES: Guide[] = [
    {
        id: "payslip",
        patterns: [
            /\bpay\s*slips?\b/i,
            /\bsalary\s*slips?\b/i,
            /\bpayslips?\b/i,
            /\bsalary\b/i,
            /\bpayroll\b/i,
            /\bwages?\b/i,
            /\bnet\s*pay\b/i,
        ],
        reply: [
            "💸 I can’t open your payslip from chat (personal payroll stays private) — but it’s easy to find:",
            "",
            "1. Look at the left sidebar",
            "2. Open **Self-service** → **My payslips**",
            "3. Pick the month you need and download/view it",
            "",
            "Shortcut path: `/payroll`",
            "",
            "If a month is missing, check with Payroll/HR — it may not be published yet 😊",
        ].join("\n"),
    },
    {
        id: "leave",
        patterns: [/\bapply\s+(for\s+)?leave\b/i, /\brequest\s+leave\b/i, /\bleave\s+balance\b/i, /\bmy\s+leave\b/i],
        reply: [
            "🌴 Want to apply for leave or check your balance? Here’s where:",
            "",
            "1. Left sidebar → **Leave** → **My leave**",
            "2. Check your balance at the top",
            "3. Tap **Apply** / new request, pick dates, and submit",
            "",
            "Path: `/leave`",
            "",
            "I can still answer leave *policy* questions (like how many casual days) from indexed policies ✨",
        ].join("\n"),
    },
    {
        id: "attendance",
        patterns: [
            /\bpunch\b/i,
            /\bclock\s*in\b/i,
            /\bclock\s*out\b/i,
            /\battendance\b/i,
            /\bcheck\s*in\b/i,
            /\bcheck\s*out\b/i,
        ],
        reply: [
            "🕒 Attendance & punches live on the attendance page:",
            "",
            "1. Sidebar → **Attendance and timesheet** → **My attendance**",
            "2. Use punch in/out from there",
            "3. Scroll for your recent punches / corrections",
            "",
            "Path: `/attendance`",
            "",
            "Need a correction? Open the same page and raise a correction request 🙂",
        ].join("\n"),
    },
    {
        id: "timesheet",
        patterns: [/\btimesheets?\b/i, /\btime\s*sheet\b/i],
        reply: [
            "⏱️ Timesheets are here:",
            "",
            "1. Sidebar → **Attendance and timesheet** → **Timesheet**",
            "2. Fill your hours for the period",
            "3. Submit when ready",
            "",
            "Path: `/timesheet`",
        ].join("\n"),
    },
    {
        id: "profile",
        patterns: [/\bmy\s+profile\b/i, /\bupdate\s+profile\b/i, /\bchange\s+(my\s+)?(phone|address|bank)\b/i],
        reply: [
            "👤 Profile updates are under People:",
            "",
            "1. Sidebar → **People** → **My profile**",
            "2. Edit what you need",
            "3. Some changes go through **Profile requests** for approval",
            "",
            "Paths: `/profile` and `/profile/requests`",
        ].join("\n"),
    },
    {
        id: "documents",
        patterns: [/\bdocuments?\b/i, /\bupload\s+(my\s+)?(id|pan|aadhaar|file)\b/i, /\boffer\s+letter\b/i],
        reply: [
            "📄 Personal documents aren’t shown in chat, but you can open them here:",
            "",
            "1. Sidebar → **Self-service** → **Documents**",
            "2. View or upload what’s allowed for you",
            "",
            "Path: `/documents`",
        ].join("\n"),
    },
    {
        id: "offboarding",
        patterns: [/\boffboard/i, /\bexit\s+process\b/i, /\bresignation\b/i],
        reply: [
            "🚪 Offboarding lives under Workplace:",
            "",
            "1. Sidebar → **Workplace** → **My offboarding**",
            "",
            "Path: `/offboarding`",
        ].join("\n"),
    },
    {
        id: "id-card",
        patterns: [/\bdigital\s+id\b/i, /\bid\s*card\b/i, /\bemployee\s+id\b/i],
        reply: [
            "🪪 Your digital ID is one click away:",
            "",
            "1. Sidebar → **Self-service** → **Digital ID**",
            "",
            "Path: `/id-card`",
        ].join("\n"),
    },
    {
        id: "helpdesk",
        patterns: [/\bhelpdesk\b/i, /\bticket\b/i, /\braise\s+(a\s+)?ticket\b/i, /\bit\s+support\b/i],
        reply: [
            "🎧 Need help from the team?",
            "",
            "1. Sidebar → **Workplace** → **Helpdesk**",
            "2. Create a ticket and track replies there",
            "",
            "Path: `/helpdesk`",
        ].join("\n"),
    },
    {
        id: "assets",
        patterns: [/\bassets?\b/i, /\blaptop\b/i, /\bcompany\s+device\b/i],
        reply: [
            "💻 Company assets show up here:",
            "",
            "1. Sidebar → **Workplace** → **My assets**",
            "",
            "Path: `/assets`",
        ].join("\n"),
    },
    {
        id: "performance",
        patterns: [/\bperformance\b/i, /\breview\b/i, /\bgoals?\b/i, /\bappraisal\b/i],
        reply: [
            "🎯 Performance & goals:",
            "",
            "1. Sidebar → **Workplace** → **My performance**",
            "",
            "Path: `/performance`",
            "",
            "I won’t share private review details in chat — open that page to see yours 😊",
        ].join("\n"),
    },
    {
        id: "approvals",
        patterns: [/\bapprovals?\b/i, /\bpending\s+requests?\b/i],
        reply: [
            "✅ Approvals inbox:",
            "",
            "1. Sidebar → **Overview** → **Approvals**",
            "",
            "Path: `/approvals`",
            "",
            "(You’ll only see this if your role can approve things.)",
        ].join("\n"),
    },
    {
        id: "calendar",
        patterns: [/\bcalendar\b/i, /\bholidays?\s+list\b/i, /\bcompany\s+events?\b/i],
        reply: [
            "📅 Company calendar / holidays:",
            "",
            "1. Sidebar → **Self-service** → **Calendar**",
            "",
            "Path: `/calendar`",
            "",
            "I can also answer holiday *policy* questions from indexed docs if you ask that way 🎉",
        ].join("\n"),
    },
    {
        id: "announcements",
        patterns: [/\bannouncements?\b/i, /\bcompany\s+news\b/i],
        reply: [
            "📢 Announcements:",
            "",
            "1. Sidebar → **Workplace** → **Announcements**",
            "",
            "Path: `/announcements`",
        ].join("\n"),
    },
];

/** Policy-style questions should stay on the RAG path even if they mention “leave”. */
const POLICY_QUESTION =
    /\b(how many|entitled|carry forward|policy|floating holiday|compensatory|medical certificate|half[- ]?day)\b/i;

export function matchAppGuide(question: string): string | null {
    const text = question.trim();
    if (!text) return null;
    // Leave/holiday policy Qs are not “where is the page?” guides.
    if (POLICY_QUESTION.test(text) && !/\b(pay\s*slip|payslip|salary|payroll|punch|timesheet|ticket|asset)\b/i.test(text)) {
        return null;
    }
    for (const guide of GUIDES) {
        if (guide.patterns.some((pattern) => pattern.test(text))) {
            return guide.reply;
        }
    }
    return null;
}

export function buildUnknownTopicGuide(question: string): string {
    const preview = question.trim().slice(0, 80);
    return [
        `🤔 I couldn’t pull a direct answer for “${preview}${question.trim().length > 80 ? "…" : ""}” from indexed HR policies.`,
        "",
        "Here’s the usual map so you can find things yourself:",
        "",
        "• 💸 Payslips → **Self-service → My payslips** (`/payroll`)",
        "• 🌴 Leave apply/balance → **Leave → My leave** (`/leave`)",
        "• 🕒 Attendance / punch → **Attendance and timesheet → My attendance** (`/attendance`)",
        "• ⏱️ Timesheet → **Attendance and timesheet → Timesheet** (`/timesheet`)",
        "• 📄 Documents → **Self-service → Documents** (`/documents`)",
        "• 🎧 Helpdesk → **Workplace → Helpdesk** (`/helpdesk`)",
        "• 👤 Profile → **People → My profile** (`/profile`)",
        "",
        "Ask me leave/holiday *policy* questions anytime — or open the page above for your personal stuff 😊",
    ].join("\n");
}
