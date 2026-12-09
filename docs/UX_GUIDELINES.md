# MarPilot 2.0 — UX & Accessibility Guidelines

## 1. Truthfulness & Provenance UX
- Every SKU and KPI clearly distinguishes **Actual (User/Observed)**, **Estimated / AI Hypothesis**, and **Demo / Simulated** via `DataBadge`, Dataset Mode selector, and the Data Health strip in `SpotlightFilterBar`.
- Tax determinations display explicit **`UNKNOWN`** vs **`ESTIMATE`** banners and never imply legal customs finality.
- Trading Position Sizing is visually ring-fenced inside a dashed Sandbox card explicitly separated from Business Cash.
- Long-running analysis (`ReanalyzeModal`) reports **real** per-step durations (zero fake sleeps) and provides a live **`Dừng tác vụ`** cancellation button.

## 2. Layout, Visual Consistency & Typography
- Self-hosted variable fonts (`Inter` and `JetBrains Mono` in `public/fonts/`) eliminate layout flicker and offline build failures.
- Every visible section heading (`h2`, `h3`, `h4`) inside `<main>` MUST use `<SectionTitle as="h2|h3|h4" icon="...">` so every heading carries a consistent icon (enforced by E2E test `workspace.spec.ts`).
- Shared toolbar controls align to `--control-height: 36px` (`h-9`).
- Header stays uncluttered: no persistent storage banner and no redundant "Quick Command" button (`Ctrl/⌘ K` opens Command Palette).

## 3. Accessibility & Print/PDF Fidelity
- Modals trap focus (`Tab` / `Shift+Tab`), close on `Escape`, and restore focus to the invoking control (`useModalAccessibility`).
- Custom selects and Command Palette support full keyboard arrow navigation and `Enter`/`Esc`.
- Mobile Product Inspector renders as a dismissible drawer/dialog rather than pushing content below the list.
- PDF export (`printCurrentView`) snapshots Chart.js canvases to PNG, preserves light/dark typography and control labels, and excludes sensitive AI key inputs.
