# CounselOne design system (Phase 1)

## Brand colors (CSS tokens)

| Token | Hex | Usage |
|---|---|---|
| `midnight-navy` | `#172B3A` | Sidebar, primary actions, headings |
| `muted-gold` | `#B89A62` | Active nav, focus rings |
| `warm-ivory` | `#F4F2ED` | Application background |
| `slate-teal` | `#344B50` | Secondary actions, accents |
| `surface` | `#FFFFFF` | Cards, tables, dialogs |

Defined in `src/index.css` via Tailwind v4 `@theme`.

## Typography

- **UI:** Inter (Google Fonts)
- **Brand display:** Playfair Display — logo and auth hero only

Avoid muted gold for small body text on light backgrounds.

## Layout

- Full-width desktop workspace (`AppShell`)
- Collapsible sidebar (72px / 256px)
- Persistent top bar: firm switcher, breadcrumbs, profile menu
- Future-phase controls (search, notifications, quick create) shown disabled with explicit phase labels