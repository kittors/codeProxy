# Design System

This document defines the layout grid, type scale, control dimensions, component rules, and automated guards for the control panel. It preserves the panel's compact density, dark mode support, and user appearance settings (quiet/colorful palette, icon hue, progress bar style, control radius `6`/`8`/`10`/pill, UI scale, text scale, and weight shift).

## 1. Pixel Grid & Spacing

- **Root font size:** `16px` by default on all platforms (`--ui-scale: 1`). Every `rem` value and Tailwind spacing step resolves to whole pixels. User-selected scaling in **Appearance Settings** multiplies from `16px`; "Auto" resolves to `100%`.
- **Structural spacing:** Use multiples of `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64`) for page, section, card, table, dialog, and form padding, margins, and gaps.
- **In-control micro-spacing:** `2px` (`0.5`) and `6px` (`1.5`) are permitted only inside controls (icon-to-label gap, badge/kbd padding). Avoid `2`, `6`, `10`, `14`, `18` (`*-2.5`, `*-3.5`, or arbitrary pixel spacing) for structural layout.
- **No optical pixel nudges:** Avoid `1–3px` or fractional adjustments such as `mt-px`, `top-[1px]`, `-translate-y-[0.5px]`, or `-mt-0.5`. Fix alignment with flex/grid layout and matching heights instead.
- **Borders:** `1px`; focus rings follow Satin defaults.

**Paths:** `apps/admin-panel/src/styles/index.css`, `apps/admin-panel/src/app/layout/shell/appearance/AppearanceSettings.tsx`, `packages/ui/src/theme/appearance.ts`.

## 2. Typography

All sizes are expressed in pixels at the default `16px` root font size (`font-size / line-height`). Every line height is a multiple of `4px`, and font weights are restricted to `400`, `500`, and `600`.

| Token | Size / Line height | Typical use |
| :-- | :-- | :-- |
| `text-2xs` | `11 / 16` | Badges, `kbd`, chart axis labels, and dense secondary table lines (e.g., request logs) |
| `text-xs` | `12 / 16` | Descriptions, table headers, helper text, tags, `xs`/`sm` buttons |
| `text-sm` | `13 / 20` | Default UI text: body, table cells, inputs, buttons, menus, tabs |
| `text-base` | `15 / 24` | Card titles and dialog titles |
| `text-lg` | `16 / 24` | Large dialog titles (rare) |
| `text-xl` | `18 / 24` | Page titles (uniform across all admin pages) |
| `text-2xl` | `22 / 28` | Primary KPI figures |
| `text-3xl` | `28 / 36` | Donut / ring chart center values |
| `text-4xl` | `34 / 40` | Sole hero figure on a page |

- **Floor & rhythm:** Minimum font size is `11px`. Monospace text uses the same scale. CJK text uses no extra letter-spacing. Numeric values use `tabular-nums`.
- **Preferences:** Tokens multiply by `--sn-pref-text-scale` and add `--sn-pref-weight-shift`.
- **Arbitrary sizes:** `text-[..]`, `leading-[..]`, and inline `fontSize` are restricted to charts and the display login screen, and must remain integers.

**Paths:** `apps/admin-panel/src/styles/index.css`, `apps/admin-panel/src/styles/fonts.css`, `scripts/check-design-tokens.mjs`.

## 3. Controls

| Size | Height | Font | Icon | Horizontal padding (square / pill) | Usage |
| :-- | :-- | :-- | :-- | :-- | :-- |
| `xs` | `24px` | `12 / 16` | `12px` | `8 / 8` | Tiny actions inside tags or table headers |
| `sm` | `28px` | `12 / 16` | `14px` | `8 / 12` | Inside cards, table rows, and compact dialog tools |
| `md` (default) | `32px` | `13 / 20` | `16px` | `12 / 16` | Page headers, toolbars, filters, forms, dialog footers, pagination |
| `lg` | `36px` | `13 / 20` | `16px` | `16 / 20` | Rare emphasis actions |
| `xl` | `44px` | `15 / 24` | `20px` | `16 / 20` | Sign-in form |

- **Row alignment:** Controls in the same row (buttons, icon buttons, inputs, selects, segmented controls, search inputs, date pickers) share the exact same outer height and vertical centerline.
- **Icon sizes:** Use only `12`, `14`, `16`, `20`, or `24` (odd sizes shift by half a pixel inside even containers). Empty-state illustrations and large brand artwork are exempt.
- **Button hierarchy:** At most one solid primary button per toolbar or page header, placed rightmost. Secondary text buttons are outlined (`secondary`); icon-only buttons are borderless (`ghost`). Never mix outlined and borderless icon buttons inside the same group.
- **Destructive icons:** Render in neutral secondary color at rest and turn red on hover/focus. Reserve solid danger fills for confirmation buttons inside destructive dialogs.
- **Tabs vs segmented controls:** `Tabs` handles navigation between distinct views; `SegmentedControl` switches how the same dataset is viewed (`md` `32px`, `sm` `28px`). Omit `SegmentedControl` when only one option exists.

**Paths:** `apps/admin-panel/src/styles/satin-bridge.css`, `packages/ui/src/utils/controlStyles.ts`, `packages/ui/src/primitives/Button.tsx`, `packages/ui/src/primitives/Tabs.tsx`, `packages/ui/src/forms/SegmentedControl.tsx`.

## 4. Containers & Surfaces

- **Corner radius** (always routed through `surface()`):
  - Page-level cards, table frames, log views, code blocks, callouts: `12px`
  - Nested sub-containers inside a card: `8px`
  - Modals and drawers: `16px`
  - Menus, selects and popovers: outer `18px` (`--sn-menu-r`), padding `6px` (`--sn-menu-pad`), items `8px` (`--sn-item-r`). Use the tokens or `rounded-menu` / `rounded-menu-item`; never hard-code these values
  - Inline code/path chips: `4px`
  - Badges and status tags: `full`
- **Padding & gaps:** Card padding is `16px` (`default`) or `12px` (`compact`); cards in the same group match. Modal padding is `20px`. Gap between sibling cards is `12px`; gap between major page sections is `16px`. Cards in the same row share equal height.
- **Single-layer rule:** Avoid nesting bordered cards inside cards unless representing list rows or code blocks.
- **Loading bar:** Card top-edge progress indicators wait `300ms` before appearing and use a muted neutral tone to avoid flashing during background polls.

**Paths:** `packages/ui/src/primitives/Surface.tsx`, `packages/ui/src/primitives/Card.tsx`, `scripts/check-surface-usage.mjs`.

## 5. Page Shell & Header

- **Outer page padding:** Managed centrally on `<main>` in the app shell: `24px` horizontal (`16px` below `lg`), `16px` top, `24px` bottom. Scrollbars must not offset the right edge of page content relative to the top bar.
- **Top bar & sidebar header:** `44px` tall with every control aligned on the same height and centerline.
- **Sidebar navigation:** Item height `28px` with `2px` vertical spacing (`30px` row pitch) to maintain compact density.
- **Standard `PageHeader`:**
  - Row 1 (`min-height: 32px`): `<h2>` title (`18 / 24`, `600`), optional inline `meta` (status or count), and right-aligned `actions` on the same centerline. No leading icon on the page title; the title matches the sidebar label.
  - Row 2 (optional): single-line `description` (`13 / 20`, secondary color), `4px` below row 1.
  - Row 3 (optional): tabs or filter controls (`children`), `12px` below the rows above, outer height `32px`.
  - Bottom spacing: `16px` between `PageHeader` and page content. Below `640px`, actions wrap left-aligned below the title.

**Paths:** `apps/admin-panel/src/app/layout/AppShell.tsx`, `apps/admin-panel/src/app/layout/DashboardLayout.tsx`, `apps/admin-panel/src/app/layout/shell/ShellTopBar.tsx`, `apps/admin-panel/src/app/layout/shell/Sidebar.tsx`, `packages/ui/src/layout/PageHeader.tsx`.

## 6. Cards & Card Headers

- **Header row (`28px`):** Left side holds title (`15 / 24`, `600`) plus optional inline `meta` (`12 / 16`, secondary color, baseline-aligned with the title). Right side holds controls (`sm`, `28px`), vertically centered against the title row.
- **Description:** Optional `12 / 16` secondary line `4px` below the title; body content starts `12px` below the header.
- **Flat cards:** Use the same header hierarchy as bordered cards; only `PageHeader` owns page-level titles.
- **Header icons:** Optional, `16px`, secondary color, consistent across cards on the same page.

**Paths:** `packages/ui/src/primitives/Card.tsx`, `packages/ui/src/primitives/Surface.tsx`.

## 7. Numbers & Formatting

- **Animated numbers (`NumberFlow`):** Each digit keeps an invisible in-flow `0` providing a real text baseline, clips with `clip-path: inset(0)` instead of `overflow: hidden`, aligns via `baseline`, and omits negative `vertical-align` offsets. Across any line, baseline and left-edge drift versus plain text stay within `0.5px`, and the component never inflates row height.
- **Compact counts:** Uppercase suffix with one decimal place (`1.4K`, `3.2M`, `7.9B`).
- **Currency (USD):** `0` → `$0.00`; values in `(0, 1)` → up to 4 decimals (`$0.0528`); values `>= 1` → 2 decimals with thousands separators (`$3,818.92`). Use English digit grouping across all locales. Model unit prices and compact chart axes are configured via options on the same shared formatter rather than ad-hoc page helpers.
- **Units in Chinese:** Insert a space between numbers and Chinese units (`4 天 15 小时`).
- **No ad-hoc display `toFixed`:** Keep raw numeric values unchanged for API payloads, sorting, filtering, and exports; use shared formatters for rendered text.

**Paths:** `packages/ui/src/feedback/NumberFlow.tsx`, `packages/ui/src/feedback/AnimatedNumber.tsx`, `packages/domain/src/usage/formatters.ts`, `packages/domain/src/quota/formatters.ts`, `e2e/satin-number-flow.spec.ts`.

## 8. Tables (`DataGrid`)

- **Typography & row height:** Primary text `13 / 20`, secondary line `12 / 16` (`11 / 16` on dense tables such as request logs). Row heights follow Satin's `40 / 52 / 60` scale.
- **Vertical centering:** Single-line cells, two-line cells, checkboxes, avatars, and row actions are all vertically centered on the same row midline. Avoid `align-top` / `items-start` overrides.
- **Two-line cells:** Use `GridTwoLineCell` with a fixed `20px` primary row + `16px` secondary row and no extra gap so both baselines align across every column. Progress bars and small badges in the second row also sit centered inside a `16px` slot.
- **Monospace values:** Apply `font-mono leading-none` to inline `<span>` elements rather than the cell container so line boxes follow body font metrics and baselines stay aligned.
- **Alignment:** Text left, numbers right, status left, actions right, selection centered; header alignment matches cell alignment.
- **Column sizing:** Give flexible `grow` width to the longest text column; keep time, status, numeric, and action columns fixed or bounded. Do not truncate IPs, paths, IDs, or prices while adjacent columns hold empty space.
- **Viewport fit:** At `1280px–1470px` with sidebar expanded, list pages avoid horizontal scrolling (dense tables with many columns such as channel groups may scroll horizontally at `1280px`; request logs auto-hide the throughput column when the viewport cannot fit all default columns). Below `640px`, the action column stops pinning right so it never covers content.
- **Row actions & chrome:** Inline row actions are `28×28` icon buttons with `16px` icons and `4px` gap. Toolbar and pagination controls use `md` (`32px`) on a single centerline; the page-size select hugs its label (~`104px`). Ellipsis-truncated cells expose full text on hover via `GridCellTooltip`.

**Paths:** `packages/ui/src/data-grid/DataGrid.tsx`, `packages/ui/src/data-grid/GridTwoLineCell.tsx`, `packages/ui/src/data-grid/GridRowActions.tsx`, `packages/ui/src/data-grid/DataGridToolbar.tsx`, `packages/ui/src/data-grid/DataGridPagination.tsx`, `packages/ui/src/data-grid/GridCellTooltip.tsx`, `packages/ui/src/data-grid/gridModel.ts`, `packages/ui/src/data-grid/types.ts`.

## 9. Overlays & Forms

- **Modal widths:** Four presets: `sm` (`400px`, confirmations), `md` (`560px`, simple forms), `lg` (`720px`, standard forms), `xl` (`960px`, workbenches/lists). Max height is `100vh - 64px`. Centered dialogs snap `top` and `left` to integer pixels. Padding is `20px`.
- **Header:** Title `15 / 24` or `16 / 24`, aligned with the close button centerline; description `13 / 20`. Omit decorative icons before titles (brand icons and warning/danger confirmation icons are allowed).
- **Unified footer:** Optional left note; right side holds outlined **Cancel** button plus solid primary action with `8px` gap. Shared across `Modal`, `ConfirmModal`, `Drawer`, and `SecretRevealModal`.
- **Tabs inside dialogs:** Reuse `Tabs` rather than custom underlined tab bars.
- **Fields:** Label `13 / 20` (`500`). Required fields place a red `*` `4px` after the label via `FormField`'s `required` prop; optional fields show muted "Optional" via `optional`. Remove `(required)` / `(optional)` text from labels and placeholders. Helper descriptions sit `4px` **below** the control (`12 / 16`) and errors replace them without layout jump. Field spacing is `16px`; section spacing is `24px`. Side-by-side fields align at the control top edge.
- **Selects:** `Select`, `SearchableSelect`, `MultiSelect`, and `SearchableCheckboxMultiSelect` fill their column by default, match text inputs visually, render selected values at weight `400`, show placeholder color when unset, and center `16px` chevrons with the text.
- **Validation timing:** Do not render errors on untouched fields before the user edits or submits.

**Paths:** `packages/ui/src/overlays/Modal.tsx`, `packages/ui/src/overlays/ConfirmModal.tsx`, `packages/ui/src/overlays/Drawer.tsx`, `packages/ui/src/overlays/SecretRevealModal.tsx`, `packages/ui/src/overlays/OverlayFooter.tsx`, `packages/ui/src/primitives/Form.tsx`, `packages/ui/src/forms/FormSection.tsx`, `packages/ui/src/forms/SettingRow.tsx`, `packages/ui/src/primitives/Select.tsx`, `packages/ui/src/primitives/SearchableSelect.tsx`, `packages/ui/src/primitives/MultiSelect.tsx`, `packages/ui/src/primitives/SearchableCheckboxMultiSelect.tsx`.

## 10. Badges & Callouts

- **Status tags (`StatusTag`):** Single size: height `20px`, horizontal padding `8px`, `12 / 16` (`500`), `full` radius, `6px` leading dot. Normal states (active/healthy/enabled/success) use a neutral surface with a green dot; warning uses a subtle amber tint; danger uses a subtle red tint; inactive/disabled uses a neutral surface with a gray dot.
- **Category tags (`Tag`):** Same `20px` height and `12 / 16` (`500`) scale without a dot; neutral by default, optional semantic/plan/brand colors.
- **Count badges (`CountBadge`):** Height `16px`, min-width `16px`, horizontal padding `4px`, `11 / 16`, inline `6px` to the right of its label on the same centerline (including inside `Tabs`).
- **Callouts (`Callout`):** Radius `12px`, padding `12px / 16px`, `16px` icon centered with the first line (`20px` slot). `neutral` and `info` use the lightest neutral fill with a `1px` border; `warning` and `danger` use an ~8% semantic tint with a matching hairline border. Actions center vertically for single-line messages and top-align for multi-line messages.

**Paths:** `packages/ui/src/feedback/StatusTag.tsx`, `packages/ui/src/feedback/Tag.tsx`, `packages/ui/src/feedback/CountBadge.tsx`, `packages/ui/src/forms/Callout.tsx`.

## 11. Icon Semantics

- One concept maps to one icon. Do not reuse the same glyph (such as a pulse/waveform icon) for unrelated concepts on the same screen.
- Sidebar navigation items, page-level references, and command palette entries share identical icons for the same destination.

**Paths:** `apps/admin-panel/src/app/layout/shell/SidebarNav.tsx`, `apps/admin-panel/src/app/layout/shell/ShellCommandPalette.tsx`.

## 12. Copy & Localization

- Use one consistent name per concept matching the sidebar navigation label (for example, "Outbound Proxies" everywhere instead of "Proxy Management").
- Primary list creation buttons use **New …** (`新建××` / `Создать …`); attaching existing records uses **Add …** (`添加××` / `Добавить …`).
- Use full-width punctuation in Chinese, `→` instead of `->`, and `…` for in-progress states. Omit trailing colons on field labels.
- Update `en.json`, `zh-CN.json`, and `ru.json` together. Russian must be translated (no copied English values outside the explicit allowlist). Keep product, protocol, and OAuth provider names in English.

**Paths:** `packages/i18n/src/locales/en.json`, `packages/i18n/src/locales/zh-CN.json`, `packages/i18n/src/locales/ru.json`, `packages/i18n/src/__tests__/`.

## 13. States & Feedback

- **Empty states (`EmptyState`):** Single layout (illustration, title, description, optional action) spaced on multiples of `4px`, plus a `compact` variant for dialogs and small cards.
- **Skeletons (`Skeleton`):** Match loaded dimensions and corner radii (`12px` cards, `8px` rows, text bars equal to font height) so layout does not jump when data arrives.
- **Truncated text:** Ellipsis-truncated values show full content on hover via tooltips.

**Paths:** `packages/ui/src/feedback/EmptyState.tsx`, `packages/ui/src/feedback/Skeleton.tsx`, `packages/ui/src/overlays/Tooltip.tsx`, `packages/ui/src/data-grid/GridCellTooltip.tsx`.

## 14. Measurement & Verification

The panel checks layout geometry using twelve metrics across desktop (`1470×830`, `1280×720`) and narrow (`390×844`) viewports, in light and dark themes, including content below the fold:

- **Sub-pixel & type:** `fracBox` (fractional box top/height), `fracFont` (fractional `fontSize`), `fracSpace` (fractional padding/margin/gap), `tiny` (visible text `< 11px`).
- **Alignment:** `baseSame` (same-size inline/row text baseline delta `>= 0.75px`), `ctrlHeights` (mismatched control heights in a row), `ctrlCenter` (mismatched control midlines in a row), `iconText` (icon-to-text center offset `> 1px`).
- **Clipping & overflow:** `hardClip` (horizontal text clipping by a non-scrolling ancestor, including left overflow), `vClip` (vertical clipping), `overlap` (horizontal text overlap `> 2px`), `hscroll` (horizontal scroll inside `#main-content` or `[role=dialog]`).

At the default `1.0` scale, all 12 metrics must be `0`. At `0.9` UI scale, clipping and horizontal overflow must remain `0`. At `1.25` UI scale, tables may scroll horizontally inside their containers, while clipping must remain `0`. Density (vertical distance between corresponding text elements relative to baseline) should stay compact (`<= 1.04`), and no previously untruncated labels should become truncated.

## 15. Automated Guards

| Guard | Location | What it enforces |
| :-- | :-- | :-- |
| Design tokens & appearance | `scripts/check-design-tokens.mjs`, `scripts/check-appearance-variants.mjs` (`bun run design:check`) | Font sizes, corner radii, and dark-mode variants stay aligned |
| Surface usage | `scripts/check-surface-usage.mjs` (`bun run surface:check`) | Card and container surfaces go through `surface()` |
| Import boundaries | `scripts/check-import-boundaries.mjs` (`bun run boundary:imports`) | Layer dependency rules across `pages/`, `features/`, and `packages/` |
| File size ratchet | `scripts/check-file-size.mjs` (`bun run size:check`) | New files stay under 800 lines; legacy oversized files only shrink |
| Static UI grid guard | `apps/admin-panel/src/test/ui-grid-guard.test.ts` (runs in `bun run test:ci`) | Allowed icon sizes, no 1–3px optical nudges, spacing scale, `PageHeader`/badge primitives, and no ad-hoc currency `toFixed` |
| Browser pixel-grid guard | `e2e/ui-pixel-grid.spec.ts` + `e2e/fixtures/pixelGrid.ts` | Live Chromium geometry checks across six core pages at `1.0`, `0.9`, and `1.25` UI scales |
| NumberFlow baseline spec | `e2e/satin-number-flow.spec.ts` | Same-line baseline and left-edge parity for `NumberFlow` formats |
| Locale coverage | `packages/i18n/src/__tests__/` (runs in `bun run test:ci`) | Key parity and Russian translation completeness |
| Bundle diff | `scripts/bundle-diff.mjs` (`bun run bundle:diff`) | Tracked chunk gzip size against `docs/internal-review/bundle-baseline.md` |

Run the full PR verification pipeline locally with `./scripts/ci-pr.sh` (set `SKIP_E2E_CRITICAL=1` when Playwright's bundled browser is unavailable and run the `@critical` specs with your local browser config).
