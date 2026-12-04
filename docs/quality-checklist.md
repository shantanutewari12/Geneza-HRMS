# Quality checklist (Phase 12)

Lightweight responsive / UI checks that are not covered by a real device lab in CI.
Run through these on a phone-width viewport (Chrome DevTools ≈ 375×812) and a desktop width before release.

## Mobile navigation

- [ ] Sidebar collapses behind the mobile menu control; primary routes remain reachable.
- [ ] Active route highlights correctly after navigating Leave, Attendance, Payroll, Helpdesk.
- [ ] Dashboard widgets stack without horizontal overflow.

## Punch (attendance)

- [ ] Clock in / out controls remain fully visible above the floating AI FAB.
- [ ] Location permission prompt does not clip punch buttons on small screens.
- [ ] Offline queue banner (if shown) does not cover the punch CTA.

## Leave apply

- [ ] Apply-leave dialog fits the viewport; date pickers and reason field remain usable.
- [ ] Half-day controls wrap cleanly; submit stays reachable without sideways scroll.

## Payslip

- [ ] My payslips list scrolls; PDF download control is tappable (≥44px hit target).
- [ ] Empty state for unpublished months does not overflow.

## Floating AI FAB

- [ ] FAB sits fixed bottom-right (`right-4 bottom-4`, `sm:right-6 sm:bottom-6`) and does not cover primary CTAs.
- [ ] Opening the panel keeps the dialog within the safe area (`100dvh` capped height).
- [ ] Escape closes the panel; backdrop clicks do not trap focus on mobile.

## Automated coverage (CI)

- Vitest: RBAC audit, Phase 12 smoke, PWA never-cache routes, security headers / AUTH_SECRET / AI rules.
- RTL smoke: `ai-chat-widget.test.tsx` asserts fixed bottom-right FAB classes.
- Full gate: `pnpm verify` (format, lint, typecheck, tests). CI also runs `pnpm build`.

## Intentional gaps

- No BrowserStack / real iOS–Android device matrix in CI.
- No Lighthouse performance budget enforced in the pipeline (see README Phase 12 for hotspot notes).
