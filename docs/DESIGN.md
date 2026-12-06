# Design

[← README](../README.md) · See also: [Logic](LOGIC.md) · [Accessibility](ACCESSIBILITY.md) · [Contributing](CONTRIBUTING.md)

How the portal looks and behaves, so new parts match the existing ones.

## Principles

1. **Calm and official.** Cream paper, a dark navy header, and blue for actions and links. It should feel like a university document, not an advertisement.
2. **One task per page,** in the order a student works: overview → cluster → courses → lecturers → check.
3. **Status at a glance.** Every bucket and course says what is needed: *Selection needed*, *Pending*, or the status badge.
4. **Nothing is lost.** Choices save by themselves, and dangerous actions ask first.
5. **Every screen.** The same design on a small phone and a large monitor.

## Colour

Colours are named in `:root` at the top of `src/app/(frontend)/styles.css`. The names are grouped by use:

| Role | Variable | Value | Used for |
| --- | --- | --- | --- |
| Header and primary | `--institution-navy`, `--deep` | `#24344d` navy | Top bar; main buttons |
| Page background | `--subject-bg`, `--wash` | `#fdf8ee` cream | Behind everything |
| Cards | `--subject-surface`, `--paper` | `#ffffff` | Panels, tables, dialogs |
| Soft fill | `--subject-soft`, `--pale` | `#fbf3e2` | Table headers, notes |
| Lines | `--subject-border`, `--subject-divider` | `#f3eedf`, `#e9e3d0` | Card and table borders |
| Text | `--subject-text`, `--ink` | `#263449` | Headings and body |
| Quiet text | `--subject-muted`, `--muted` | `#66758a` | Descriptions, labels, hints |
| Faint text | `--subject-faint` | `#8995a5` | Least important text |
| **Accent** | `--subject-blue`, `--green`, `--success` | `#356ae6` blue | Links, focus, ticked items, success |
| Secondary blue | `--subject-blue-secondary`, `--gold` | `#6b8fd6` | Softer highlights |
| Selected | `--subject-selected`, `--subject-selected-text` | `#fef08a` yellow with `#854d0e` text | A chosen option |
| Error | `--error` | `#854d0e` (the selected text colour) | Errors |

Several older sets of names also appear in the stylesheets (`--brand-*`, `--surface-*`). Some older rules use amber (`#d97706`). New code should use the variables above, or Tailwind colours from the same family (`slate` for text, `blue` for actions).

## Type

| Use | Font | Size |
| --- | --- | --- |
| Body, labels, buttons | **DM Sans** | 13–14 px; labels 11–12 px, often capitals with letter-spacing |
| Large headings | **Newsreader**, a serif | 24–78 px |
| Codes and IDs (course codes, IDs) | Monospace | 10–12 px |

> **Font loading:** `styles.css` asks Google Fonts for DM Sans and Newsreader with an `@import` line. The layout also loads Inter and Cormorant Garamond through `next/font`, which are used less. Y24's design notes found that a build can drop the `@import` line, so the fonts may never load. This has **not been checked for this build**. Loading DM Sans and Newsreader through `next/font` would make the intended design certain.

## Spacing and shape

| | Value |
| --- | --- |
| Page padding | About 24 px top and 36 px at the sides on desktop; less on phones |
| Content width | Centred, with a maximum width |
| Card padding | About 22–28 px desktop, 16–18 px phone |
| Corners | About 6 px on buttons and fields; 8–12 px on cards; 14 px on dialogs; round pills for status |
| Shadows | Faint (`0 1px 2px`), stronger only for dialogs and dropdown lists |

## Layout

```text
┌──────────────────────────────────────────────────────────┐
│ Logo + KLEF        Academic Registration Portal   ID  ⇥  │  header (navy)
├──────────────────────────────────────────────────────────┤
│ Overview  Cluster  Courses  Faculty Prefs  Directory  …  │  menu
├──────────────────────────────────────────────────────────┤
│ Page title                                       Action  │
│ Description                                              │
│ ┌──────────────┐ ┌────────────────────────────────────┐  │
│ │ list / steps │ │ main card                          │  │  content (cream)
│ └──────────────┘ └────────────────────────────────────┘  │
├──────────────────────────────────────────────────────────┤
│ KLEF          Designed & Developed by GBS     Portal · CSE-2 │  footer
└──────────────────────────────────────────────────────────┘
```

The sign-in page is split into two columns: the portal's name on the left, the form on the right. On small screens only the form remains, with the KLEF logo above it.

### Screen sizes

The stylesheets have rules at these widths. `src/app/(frontend)/styles/platform-responsive.css` holds most of them and loads after the others:

| Width | Notes |
| --- | --- |
| 460, 480, 600, 640 px | The smallest screens |
| 700, 760, 768 px | Narrow tablets and large phones |
| 860, 900, 960 px | Where the menu changes to a button at 960 px |
| 961–1080 px | A range with its own rules: the menu bar with smaller gaps |
| 1000, 1024, 1050, 1100, 1200, 1250 px | Wider laptops |

Other rules apply on touch screens (`pointer: coarse`), and when the device asks for reduced motion. The exact change at each width is in the stylesheets; check them there rather than relying on this table.

The page itself is meant never to scroll sideways; wide tables scroll inside their own box.

## Components

| Part | File | Notes |
| --- | --- | --- |
| Main button | `.primary-btn` | Navy with a blue edge. One per area. |
| Second button | `.secondary-btn` | White with a border |
| Dropdown | `components/common/Select.jsx` | **Use instead of `<select>`.** Its list opens in a white panel; the highlighted option is pale; the chosen one is marked. It opens upwards when there is no room below. |
| Password field | `components/common/PasswordInput.jsx` | *Show*/*Hide* inside the field |
| Password rules | `components/common/PasswordRules.jsx` | Each rule is marked off while typing |
| Dialog | `components/common/OverlayPortal.jsx` and `.admin-confirm-dialog` | Dark backdrop, white card, title, explanation, buttons on the right |
| Page title | `components/common/PageHeading.jsx` | Title, description and an optional action on the right |
| Status | `.status-pill`, `.badge-*` | One colour per state |
| Message | `.admin-feedback-banner`, `.form-feedback-pill` | Separate styles for success and error; gone after 7 seconds |
| Code chip | `.bucket-code-pill`, `.subject-code-tag` | Monospace on a pale fill |
| Brand | `components/common/Brand.jsx` | KLEF and CSE-2 logos |

Icons come from [Lucide](https://lucide.dev), at 13–18 px.

## Motion

Hover and focus changes are quick; page changes fade and rise; dialogs open a little more slowly. The shared easing is `--motion-fast` (160 ms) and `--motion-standard` (220 ms). When the device asks for reduced motion, movement is switched off.

## Printed and downloaded

| Output | Design |
| --- | --- |
| Faculty Directory PDF | A4 table made with jsPDF and jspdf-autotable. Two versions: your own faculty, and the entire directory. |
| My Preference PNG | The table as on screen, made with `html-to-image`, with the logo |
| Link preview | CSE-2 logo on white, 1200 × 630 |

## Writing

- Short, plain sentences. Say what happened and what to do next: *"Your cluster is still pending verification."*
- Button labels say the action: *Save Record*, *Confirm Reset*, *Download PNG*, *Finalize*.
- Titles in Title Case; labels in capitals; messages in sentence case.
- Never blame the user, and never show technical errors. Those go to the server log.

## Adding something new

1. Start from the components above, not a new style.
2. Use Tailwind classes or the variables above for new parts.
3. Check a small phone, a tablet and a laptop, and a phone held sideways.
4. Check it with the keyboard alone.
