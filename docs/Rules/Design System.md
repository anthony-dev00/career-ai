# MythorneAI Design System

## Complete UI Guidelines, Component Reference & Layout Patterns

**Version:** 2.0
**Last Updated:** April 16, 2026
**Framework:** React 18 + Tailwind CSS v4 + Radix UI Primitives
**Component Library:** shadcn/ui (new-york style, customized)
**Design Source:** [Figma Design System](https://www.figma.com/design/yqTXd8VPPopMzoXRAP4wdm/MyThorne-AI-UI-UX-Design-MAIN-COPY)

---

## Table of Contents

1. [Design Philosophy](#1-design-philosophy)
2. [Brand Identity](#2-brand-identity)
3. [Color System](#3-color-system)
4. [Typography](#4-typography)
5. [Spacing & Layout](#5-spacing--layout)
6. [Grid System & Responsive Design](#6-grid-system--responsive-design)
7. [Component Reference](#7-component-reference)
   - [Buttons](#71-buttons)
   - [Inputs & Text Fields](#72-inputs--text-fields)
   - [Cards](#73-cards)
   - [Dialogs & Modals](#74-dialogs--modals)
   - [Tables & Data Display](#75-tables--data-display)
   - [Form Controls](#76-form-controls)
   - [Navigation](#77-navigation)
   - [Overlays & Floating UI](#78-overlays--floating-ui)
   - [Feedback & Status](#79-feedback--status)
   - [Layout Components](#710-layout-components)
   - [Typography Components](#711-typography-components)
   - [Advanced Components](#712-advanced-components)
8. [Information Architecture](#8-information-architecture)
9. [Accessibility Guidelines](#9-accessibility-guidelines)
10. [Motion & Animation](#10-motion--animation)
11. [Page Layout Patterns](#11-page-layout-patterns)
12. [Dark Mode](#12-dark-mode)
13. [File Structure & Conventions](#13-file-structure--conventions)
14. [Quick Reference Cheat Sheet](#14-quick-reference-cheat-sheet)
15. [Custom Application Components](#15-custom-application-components)
    - [Score & Metric Components](#151-score--metric-components)
    - [Feedback & Advice Components](#152-feedback--advice-components)
    - [Card Containers](#153-card-containers)
    - [Chart Components](#154-chart-components)
    - [Empty States](#155-empty-states)
    - [Icons & Illustrations](#156-icons--illustrations)
    - [Insight Components](#157-insight-components)
    - [Interactive Overlays](#158-interactive-overlays)

---

## 1. Design Philosophy

MythorneAI's design system is built on five core principles:

### 1.1 Clarity First

Every element should communicate its purpose immediately. Learners should never have to guess what a button does, where information lives, or how to navigate. Favor explicit labels over icons alone. Use progressive disclosure to avoid overwhelming the user.

### 1.2 Consistent Rhythm

All spacing, sizing, and alignment should follow the 4px base grid. This creates a visual rhythm that feels stable and predictable. Components should snap to this grid, and whitespace should be intentional.

### 1.3 Accessible by Default

Every component ships with ARIA attributes, keyboard navigation, focus indicators, and proper contrast ratios. Accessibility is not an afterthought -- it is embedded in every primitive.

### 1.4 Composable Architecture

Components are small, focused, and composable. A `Card` contains a `CardHeader`, `CardContent`, and `CardFooter`. A `Dialog` wraps `DialogTrigger`, `DialogContent`, `DialogHeader`, and `DialogFooter`. Build complex interfaces by assembling simple parts.

### 1.5 Learn by Doing

For MythorneAI's educational context, interfaces should guide learners through progressive steps, provide clear feedback for actions, and make the current state of the system visible at all times.

---

## 2. Brand Identity

### 2.1 Logo

The MythorneAI logo is a geometric, segmented mark composed of 7 SVG path fragments arranged in a 2x2 quadrant layout. It is stored in `/src/imports/svg-j1snhgjx0k.ts` and should always be imported from this file.

**Usage Rules:**

- Minimum size: `36px` (sidebar), recommended display size: `100px` (hero sections)
- Primary color fill: `#1e3a8a` (blue-900) on light backgrounds, `white` on dark/primary backgrounds
- Never distort, rotate, or recolor outside the approved palette
- Always maintain the relative positioning of quadrants

```tsx
import svgPaths from "../imports/svg-j1snhgjx0k";

// Each quadrant is absolutely positioned within a relative container
<div className="relative size-[36px] shrink-0">
  <div className="absolute bottom-1/2 left-0 right-1/2 top-0">
    <svg
      className="absolute block size-full"
      fill="none"
      preserveAspectRatio="none"
      viewBox="0 0 102.5 102.5"
    >
      <path d={svgPaths.p1521b8f0} fill="var(--color-blue-900)" />
    </svg>
  </div>
  {/* ... remaining 6 quadrant fragments */}
</div>;
```

### 2.2 Product Name

- Full name: **MythorneAI**
- Casing: Always written as "MythorneAI" (capital M, capital A, capital I)
- Never abbreviate to "MA" or "Mythorne" in user-facing contexts

---

## 3. Color System

All colors are defined as CSS custom properties in `apps/web/src/app/globals.css` under `:root` and mapped to Tailwind via the `@theme inline` directive.

The design system uses a **4-group Figma Color Scale System** with 50-950 steps per group:

### 3.1 Figma Color Scales

#### Accent Blue -- Primary Action

| Token              | Hex       | Usage                          |
| ------------------ | --------- | ------------------------------ |
| `--color-blue-50`  | `#f2f3fd` | Lightest background tint       |
| `--color-blue-100` | `#e4e7fb` | Dashboard card backgrounds     |
| `--color-blue-200` | `#c9cff8` | Light accents, borders         |
| `--color-blue-300` | `#aeb8f5` | Disabled primary fills         |
| `--color-blue-400` | `#91a1f1` | Secondary interactive hints    |
| `--color-blue-500` | `#748aee` | Dark mode primary              |
| `--color-blue-600` | `#4e71e8` | **Primary actions (default)**  |
| `--color-blue-700` | `#335dd3` | Marketing links, hover states  |
| `--color-blue-800` | `#284bad` | Gradient endpoint, dashboard   |
| `--color-blue-900` | `#1e3a8a` | Deep backgrounds, nav active   |
| `--color-blue-950` | `#0e2053` | Darkest, dark mode background  |

#### Accent Yellow -- Secondary Action

| Token                | Hex       | Usage                          |
| -------------------- | --------- | ------------------------------ |
| `--color-yellow-50`  | `#fff5e9` | Cream marketing backgrounds    |
| `--color-yellow-100` | `#feebd2` | Accent highlight, gold border  |
| `--color-yellow-200` | `#fed490` | Chart highlight, soft gold     |
| `--color-yellow-300` | `#fbbf24` | Dashboard amber                |
| `--color-yellow-400` | `#d4a11d` | **Gold primary, brand accent** |
| `--color-yellow-500` | `#b08516` | Gold gradient mid              |
| `--color-yellow-600` | `#8a680f` | Dashboard amber dark           |
| `--color-yellow-700` | `#694e09` | Dark gold text                 |
| `--color-yellow-800` | `#473404` | Deep accent                    |
| `--color-yellow-900` | `#2a1e01` | Darkest gold                   |
| `--color-yellow-950` | `#1b1201` | Near-black gold                |

#### Neutral (Slate) -- Text & UI

| Token                 | Hex       | Usage                          |
| --------------------- | --------- | ------------------------------ |
| `--color-neutral-50`  | `#f8fafc` | Muted backgrounds, surfaces   |
| `--color-neutral-100` | `#f1f5f9` | Secondary backgrounds          |
| `--color-neutral-200` | `#e2e8f0` | Borders, dividers              |
| `--color-neutral-300` | `#cbd5e1` | Switch tracks, placeholders    |
| `--color-neutral-400` | `#94a3b8` | Subtle text, marketing muted   |
| `--color-neutral-500` | `#64748b` | Helper text, captions          |
| `--color-neutral-600` | `#475569` | Body secondary text            |
| `--color-neutral-700` | `#334155` | Readable body text             |
| `--color-neutral-800` | `#1e293b` | Dark borders                   |
| `--color-neutral-900` | `#0f172a` | **Primary body text, headings**|
| `--color-neutral-950` | `#020617` | Darkest text                   |

#### White (Gray) -- Backgrounds

| Token              | Hex       | Usage                          |
| ------------------ | --------- | ------------------------------ |
| `--color-white`    | `#ffffff` | **Page background**            |
| `--color-cream`    | `#fefdfb` | Hero section background        |
| `--color-gray-50`  | `#f9fafb` | Subtle background tint         |
| `--color-gray-100` | `#f3f4f6` | Input backgrounds              |
| `--color-gray-200` | `#e5e7eb` | Light borders                  |
| `--color-gray-300` | `#d1d5db` | Disabled borders               |
| `--color-gray-400` | `#9ca3af` | Disabled text                  |
| `--color-gray-500` | `#6b7280` | Marketing text muted           |
| `--color-gray-600` | `#4b5563` | Marketing text                 |
| `--color-gray-700` | `#374151` | Dark secondary text            |
| `--color-gray-800` | `#1f2937` | Dark backgrounds               |
| `--color-gray-900` | `#111827` | Marketing headings             |

### 3.2 Semantic Color Tokens

Semantic tokens map Figma scales to shadcn/ui conventions:

| Token                      | Light Value (resolved)            | Tailwind Class                | Usage                                |
| -------------------------- | --------------------------------- | ----------------------------- | ------------------------------------ |
| `--primary`                | `var(--color-blue-600)` → `#4e71e8` | `bg-primary`                  | Primary actions, active navigation   |
| `--primary-foreground`     | `var(--color-white)` → `#ffffff`    | `text-primary-foreground`     | Text on primary backgrounds          |
| `--secondary`              | `var(--color-neutral-100)` → `#f1f5f9` | `bg-secondary`                | Secondary surfaces, hover states     |
| `--secondary-foreground`   | `var(--color-neutral-900)` → `#0f172a` | `text-secondary-foreground`   | Text on secondary backgrounds        |
| `--background`             | `var(--color-white)` → `#ffffff`    | `bg-background`               | Page background                      |
| `--foreground`             | `var(--color-neutral-900)` → `#0f172a` | `text-foreground`             | Primary body text                    |
| `--muted`                  | `var(--color-neutral-50)` → `#f8fafc` | `bg-muted`                    | Subdued backgrounds, disabled states |
| `--muted-foreground`       | `var(--color-neutral-500)` → `#64748b` | `text-muted-foreground`       | Helper text, captions, timestamps    |
| `--accent`                 | `var(--color-yellow-100)` → `#feebd2` | `bg-accent`                   | Hover states, active selections      |
| `--accent-foreground`      | `var(--color-neutral-900)` → `#0f172a` | `text-accent-foreground`      | Text on accent backgrounds           |
| `--destructive`            | `#dc2626`                           | `bg-destructive`              | Errors, delete actions, warnings     |
| `--destructive-foreground` | `var(--color-white)` → `#ffffff`    | `text-destructive-foreground` | Text on destructive backgrounds      |
| `--border`                 | `var(--color-neutral-200)` → `#e2e8f0` | `border-border`               | All borders, dividers, separators    |
| `--ring`                   | `var(--color-blue-600)` → `#4e71e8` | `ring-ring`                   | Focus rings, active outlines         |
| `--input`                  | `var(--color-white)` → `#ffffff`    | `bg-input`                    | Input field backgrounds              |
| `--success`                | `#15803d`                           | `bg-success`                  | Success states                       |
| `--warning`                | `#a16207`                           | `bg-warning`                  | Warning states                       |

### 3.3 Chart Colors

For data visualization, use the dedicated chart palette tuned to the brand:

| Token       | Resolved Value                | Usage               |
| ----------- | ----------------------------- | ------------------- |
| `--chart-1` | `var(--color-blue-600)`  → `#4e71e8` | Primary data series |
| `--chart-2` | `var(--color-blue-900)`  → `#1e3a8a` | Secondary series    |
| `--chart-3` | `var(--color-yellow-400)` → `#d4a11d` | Tertiary/highlight  |
| `--chart-4` | `var(--color-neutral-500)` → `#64748b` | Muted series        |
| `--chart-5` | `var(--color-yellow-200)` → `#fed490` | Soft highlight      |

### 3.4 Backward-Compatible Aliases

The following aliases preserve compatibility with older component code:

| Alias                   | Maps To                      | Usage                            |
| ----------------------- | ---------------------------- | -------------------------------- |
| `--color-blue-primary`  | `var(--color-blue-900)`      | Deep blue backgrounds            |
| `--color-gold-primary`  | `var(--color-yellow-400)`    | Gold text, accent borders        |
| `--color-gold-light`    | `var(--color-yellow-100)`    | Light gold backgrounds           |
| `--color-gold-dark`     | `var(--color-yellow-500)`    | Dark gold text, gradients        |
| `--color-gold-elegant`  | `var(--color-yellow-400)`    | Elegant gold accent              |

### 3.5 Color Usage Rules

1. **Never use raw hex values** in component code. Always reference Tailwind semantic classes (`bg-primary`, `text-muted-foreground`, etc.) or CSS custom properties.
2. **Contrast ratios:** All text must meet WCAG AA (4.5:1 for body text, 3:1 for large text). Primary (`#4e71e8`) on white achieves 4.6:1. For maximum contrast, use `--color-neutral-900` (`#0f172a`) on white at 15.4:1.
3. **Use the Figma color scales directly** via CSS variables when you need steps beyond the semantic tokens: `var(--color-blue-600)`, `var(--color-yellow-400)`, etc.
4. **Destructive actions** always use the destructive color to signal danger. Pair with a confirmation dialog.
5. **Don't rely on color alone** to convey meaning. Always pair color with text, icons, or patterns.

---

## 4. Typography

### 4.1 Font Family

**Inter** is the sole typeface for the entire application (UI, display, body, labels). DM Sans has been removed.

Fonts are loaded in `apps/web/src/app/globals.css`:

```css
--font-inter: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI",
  "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Helvetica", "Arial",
  system-ui, sans-serif;
```

| Font      | Usage                                              | Weights Available       |
| --------- | -------------------------------------------------- | ----------------------- |
| **Inter** | All text -- display, headings, body, labels, inputs | 300, 400, 500, 600, 700 |

**OpenDyslexic** is loaded as an accessibility fallback for dyslexia-friendly mode.

### 4.2 Figma Type Scale

All sizes sourced from the Figma Typography design system. Base font size: `16px`.

#### Display Scale

For hero sections and major page titles:

| Token        | Size  | Line Height | Tracking   | Usage                            |
| ------------ | ----- | ----------- | ---------- | -------------------------------- |
| Display 1    | 56px  | 66px        | -1.12px    | Hero titles, landing page         |
| Display 2    | 48px  | 56px        | -0.96px    | Section heroes                    |
| Display 3    | 44px  | 52px        | -0.88px    | Major section headings            |
| Display 4    | 40px  | 48px        | -0.80px    | Dashboard section headers         |

All display sizes support: Regular, Medium, Semibold, Bold weights.

#### Heading Scale

For content hierarchy (defined in `globals.css` base layer):

| Token        | Size  | Line Height | Tracking   | Weight | CSS Element | Usage                        |
| ------------ | ----- | ----------- | ---------- | ------ | ----------- | ---------------------------- |
| Heading 1    | 36px  | 40px        | -0.025em   | 700    | `h1`        | Page titles                  |
| Heading 2    | 32px  | 38px        | -0.02em    | 600    | `h2`        | Section headings             |
| Heading 3    | 28px  | 34px        | -0.015em   | 600    | `h3`        | Subsection headings          |
| Heading 4    | 24px  | 29px        | -0.01em    | 500    | `h4`        | Card titles, group headers   |
| Heading 5    | 20px  | 24px        | -0.4px     | 500    | --          | Small headings, labels       |

#### Body Scale

| Token          | Size  | Line Height | Figma Path             | Usage                            |
| -------------- | ----- | ----------- | ---------------------- | -------------------------------- |
| Body Large     | 18px  | 22px        | Paragraph_Large / P1   | Lead paragraphs, intro text      |
| Body Medium    | 16px  | 19px        | Paragraph_Medium / P2  | Default body text, `p` element   |
| Body Small     | 14px  | 17px        | Paragraph_Small / P3   | Helper text, captions, `text-sm` |

All body sizes support: Regular, Medium, Semibold, Bold weights.

#### Overline

| Token     | Size  | Line Height | Usage                               |
| --------- | ----- | ----------- | ----------------------------------- |
| Overline  | 12px  | 14px        | Labels, badges, `text-xs` elements  |

### 4.3 Element Defaults (from globals.css)

```css
h1 { font-size: 36px; font-weight: 700; line-height: 40px; letter-spacing: -0.025em; }
h2 { font-size: 32px; font-weight: 600; line-height: 38px; letter-spacing: -0.02em; }
h3 { font-size: 28px; font-weight: 600; line-height: 34px; letter-spacing: -0.015em; }
h4 { font-size: 24px; font-weight: 500; line-height: 29px; letter-spacing: -0.01em; }
p  { line-height: 1.625; text-wrap: pretty; }
```

### 4.4 Display Headings (Blue Hero)

For section heroes with the branded blue background:

```tsx
// Display 4 -- used in dashboard section headers
<p className="text-[40px] leading-[48px] tracking-[-0.8px] text-[#4e71e8] font-bold">
  Section Title
</p>

// Full hero banner with blue background
<div className="bg-[var(--color-blue-900)] p-10 rounded-[20px]">
  <p className="text-white text-[72px] leading-[86px] tracking-[-1.44px] font-bold">
    Hero Title
  </p>
  <p className="text-[var(--color-neutral-300)] text-[32px] leading-[43px] tracking-[-0.64px]">
    Subtitle description
  </p>
</div>
```

### 4.5 Typography Best Practices

1. **Line length:** Keep body text between 50-75 characters per line. Use `max-w-prose` (65ch) or `max-w-[1200px]` containers.
2. **Hierarchy:** Use no more than 3 levels of heading on any single view. Combine size + weight + color to create clear hierarchy.
3. **Helper text:** Always use `text-muted-foreground` and `text-sm` for descriptions, captions, and supporting text.
4. **Weight control:** Use `font-bold` (700), `font-semibold` (600), `font-medium` (500), `font-normal` (400) via Tailwind classes.
5. **Letter spacing:** Only apply negative letter spacing on display and heading elements. Body text should use default spacing.
6. **Markdoc article text** uses enhanced readability: `font-size: 1.05rem; line-height: 1.85; letter-spacing: -0.003em;`

---

## 5. Spacing & Layout

### 5.1 Base Unit

All spacing derives from a **4px base unit**. Tailwind's spacing scale maps to this:

| Tailwind | Pixels | Usage                                       |
| -------- | ------ | ------------------------------------------- |
| `1`      | 4px    | Tight gaps (icon-to-text inline)            |
| `1.5`    | 6px    | Compact item gaps                           |
| `2`      | 8px    | Small gaps between related items            |
| `3`      | 12px   | Medium gaps, padding for compact components |
| `4`      | 16px   | Standard padding, gap between sections      |
| `5`      | 20px   | Sidebar padding                             |
| `6`      | 24px   | Card internal padding, content sections     |
| `8`      | 32px   | Section spacing within a page               |
| `10`     | 40px   | Hero section padding                        |

### 5.2 Border Radius

Defined in the theme with a base `--radius: 0.75rem` (12px):

| Token         | Value | Tailwind         | Usage                                     |
| ------------- | ----- | ---------------- | ----------------------------------------- |
| `--radius-sm` | 8px   | `rounded-sm`     | Small elements (checkboxes, toggles)      |
| `--radius-md` | 10px  | `rounded-md`     | Buttons, inputs, badges                   |
| `--radius-lg` | 12px  | `rounded-lg`     | Cards, dialogs, popovers                  |
| `--radius-xl` | 16px  | `rounded-xl`     | Large cards, sidebar items, hero sections |
| Custom        | 17px  | `rounded-[17px]` | Dashboard module cards                    |
| Custom        | 20px  | `rounded-[20px]` | Section header hero banners               |
| Custom        | 24px  | `rounded-[24px]` | Figma typography hero container           |

### 5.3 Shadows

| Level       | Tailwind    | Usage                         |
| ----------- | ----------- | ----------------------------- |
| None        | (default)   | Most flat UI elements         |
| `shadow-xs` | `shadow-xs` | Checkboxes, subtle depth      |
| `shadow-sm` | `shadow-sm` | Slider thumbs                 |
| `shadow-md` | `shadow-md` | Dropdowns, popovers, tooltips |
| `shadow-lg` | `shadow-lg` | Dialogs, sheets, modals       |

### 5.4 Spacing Patterns

```
Page Container:       p-4 lg:p-8
Content Max Width:    max-w-[1200px]
Section Gaps:         space-y-8
Card Padding:         p-6 (via CardHeader/CardContent/CardFooter)
Component Card:       p-6 with border border-border rounded-xl
Inline Gaps:          gap-2 (8px) for related items
Form Fields:          space-y-4 between fields
Button Groups:        gap-2 horizontal, gap-2 vertical
```

---

## 6. Grid System & Responsive Design

### 6.1 Breakpoints

| Breakpoint | Min Width | Usage                            |
| ---------- | --------- | -------------------------------- |
| Default    | 0px       | Mobile-first base styles         |
| `sm`       | 640px     | Small tablets                    |
| `md`       | 768px     | Tablets, dialog footer alignment |
| `lg`       | 1024px    | Desktop, sidebar visible         |

### 6.2 App Shell Layout

The primary layout is a sidebar + main content pattern:

```
+------------------+----------------------------------------+
|                  |  Header (sticky, border-b)             |
|    Sidebar       +----------------------------------------+
|    (260px)       |                                        |
|    Fixed on lg   |  ScrollArea (flex-1, overflow)          |
|    Drawer on     |    Content (max-w-[1200px])            |
|    mobile        |      Section Header (hero)             |
|                  |      Component Grid                    |
|                  |                                        |
+------------------+----------------------------------------+
```

```tsx
<div className="flex h-screen bg-[#f8fafc] overflow-hidden">
  {/* Sidebar: fixed on mobile, static on desktop */}
  <aside className="fixed lg:static inset-y-0 left-0 z-50 w-[260px] bg-white border-r border-border flex flex-col transition-transform duration-300 lg:translate-x-0">
    {/* Logo + nav + footer */}
  </aside>

  {/* Main content */}
  <main className="flex-1 flex flex-col overflow-hidden">
    <header className="shrink-0 ...">...</header>
    <ScrollArea className="flex-1">
      <div className="p-4 lg:p-8 space-y-8 max-w-[1200px]">{/* Content */}</div>
    </ScrollArea>
  </main>
</div>
```

### 6.3 Content Grid Patterns

**Stats Grid (4 columns):**

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
  {/* Stat cards */}
</div>
```

**Two-Column Layout:**

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
  {/* Left column */}
  {/* Right column */}
</div>
```

**Component Demo Grid:**

```tsx
<div className="space-y-6">
  <ComponentCard title="Component Name">{/* Demo content */}</ComponentCard>
</div>
```

### 6.4 Responsive Behavior Summary

| Element           | Mobile (< lg)           | Desktop (lg+)  |
| ----------------- | ----------------------- | -------------- |
| Sidebar           | Hidden, slide-in drawer | Static 260px   |
| Content padding   | `p-4`                   | `p-8`          |
| Stats grid        | 1 column                | 4 columns      |
| Dialog footer     | Stacked vertical        | Horizontal row |
| Pagination labels | Icons only              | Icons + text   |

---

## 7. Component Reference

All components live in `/src/app/components/ui/` and follow the shadcn/ui pattern. Each component:

- Is a plain function component (or forwardRef where needed)
- Uses `data-slot` attributes for styling hooks
- Accepts `className` for extension via `cn()` utility
- Is fully accessible with ARIA attributes and keyboard support

### 7.1 Buttons

**File:** `button.tsx`
**Import:** `import { Button } from "./components/ui/button"`

The Figma design system defines **6 button states** across **2 contexts** (Dashboard and Website), with icon placement variants.

#### Figma Button Specification

**Dimensions:**
- Standard height: **56px** (Figma spec)
- Icon-only: **56x56px** square
- Padding: Default `px-4 py-2`, with icons adds ~28px width per icon

**State Variants (Figma):**

| State          | Background                           | Text Color               | Usage                            |
| -------------- | ------------------------------------ | ------------------------ | -------------------------------- |
| **Primary**    | `var(--color-blue-600)` → `#4e71e8`  | White                    | Primary actions (Submit, Save)   |
| **Outline**    | `transparent` with `border`          | `var(--color-blue-600)`  | Secondary actions, Cancel        |
| **Disabled**   | Muted gray with reduced opacity      | Muted gray               | Inactive/unavailable actions     |
| **Text**       | `transparent`                         | `var(--color-blue-600)`  | Tertiary actions, inline         |
| **Link**       | `transparent`                         | `var(--color-blue-600)`  | Inline text links as buttons     |
| **Icon**       | Matches parent state                 | Matches parent state     | Icon-only square buttons         |

**Interaction States (per variant):**

| State     | Visual Change                                    |
| --------- | ------------------------------------------------ |
| Default   | Base appearance                                  |
| Hover     | Slightly brighter/darker shade, subtle elevation |
| Pressed   | Darker shade, slight scale-down effect           |

**Icon Placement Variants:**
- No icon (text only)
- Right icon (text + trailing icon)
- Left icon (leading icon + text)
- Both side icon (leading + trailing icons)

**Context Differences:**

| Feature         | Dashboard Buttons       | Website Buttons              |
| --------------- | ----------------------- | ---------------------------- |
| Primary width   | ~91px base              | ~115px base                  |
| Additional      | Standard 6 states       | Includes "Primary White" variant |
| Primary White   | --                      | White bg, blue text for dark sections |

#### shadcn/ui Variants (Implementation)

| Variant       | Class                                    | When to Use                              |
| ------------- | ---------------------------------------- | ---------------------------------------- |
| `default`     | `bg-primary text-primary-foreground`     | Primary actions (Submit, Save, Continue) |
| `secondary`   | `bg-secondary text-secondary-foreground` | Secondary actions (Cancel, Back)         |
| `outline`     | `border bg-background text-foreground`   | Tertiary actions, low emphasis           |
| `ghost`       | `hover:bg-accent`                        | Inline actions, toolbar buttons          |
| `destructive` | `bg-destructive text-white`              | Delete, Remove, dangerous actions        |
| `link`        | `text-primary underline-offset-4`        | Inline text links styled as buttons      |

#### Sizes

| Size      | Height | Padding     | When to Use                  |
| --------- | ------ | ----------- | ---------------------------- |
| `default` | 36px   | `px-4 py-2` | Standard UI actions          |
| `sm`      | 32px   | `px-3`      | Compact contexts, table rows |
| `lg`      | 40px   | `px-6`      | Hero CTAs, prominent actions |
| `icon`    | 36x36  | none        | Icon-only buttons            |

#### Usage Patterns

```tsx
// Primary action
<Button>Save Changes</Button>

// With icon
<Button><Plus className="size-4" /> Add Item</Button>

// As a child of another component (asChild pattern)
<Button asChild>
  <a href="/page">Navigate</a>
</Button>

// Loading state (use disabled)
<Button disabled>
  <Loader2 className="size-4 animate-spin" /> Saving...
</Button>

// Icon only
<Button variant="ghost" size="icon">
  <Settings className="size-4" />
</Button>

// Website: Primary White variant (for dark sections)
<Button className="bg-white text-[var(--color-blue-600)] hover:bg-white/90">
  Get Started
</Button>
```

#### Button Hierarchy Rules

1. **One primary button per visible area.** If a form has "Save" and "Cancel", Save is `default`, Cancel is `outline` or `secondary`.
2. **Destructive buttons require confirmation.** Always pair with an AlertDialog.
3. **Ghost buttons for toolbar actions.** Never use ghost for important actions.
4. **Maintain consistent size** within a button group. Don't mix `sm` and `lg`.

---

### 7.2 Inputs & Text Fields

**Files:** `input.tsx`, `textarea.tsx`, `label.tsx`

#### Input

```tsx
<div className="space-y-2">
  <Label htmlFor="email">Email</Label>
  <Input id="email" type="email" placeholder="you@example.com" />
</div>
```

**Key Styles:**

- Height: `h-9` (36px)
- Background: `bg-input-background` (`#f8fafc`)
- Border: `border-input` with `rounded-md`
- Focus: `focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]`
- Error: `aria-invalid:border-destructive aria-invalid:ring-destructive/20`

#### Textarea

```tsx
<div className="space-y-2">
  <Label htmlFor="message">Message</Label>
  <Textarea id="message" placeholder="Type your message..." />
</div>
```

**Key Styles:**

- Min height: `min-h-16` (64px)
- Resizing: `resize-none` by default (uses `field-sizing-content` for auto-grow)
- Same border/focus treatment as Input

#### Label

```tsx
<Label htmlFor="field-id">Field Label</Label>
```

- Font size: `text-sm`
- Weight: `font-medium`
- Automatically greys out when paired with a disabled input via `peer-disabled:opacity-50`

#### Form Field Pattern

Always wrap inputs in a consistent structure:

```tsx
<div className="space-y-2">
  <Label htmlFor="name">Full Name</Label>
  <Input id="name" placeholder="Enter your name" />
  <p className="text-sm text-muted-foreground">
    This will be displayed on your profile.
  </p>
</div>
```

For error states:

```tsx
<div className="space-y-2">
  <Label htmlFor="email">Email</Label>
  <Input id="email" aria-invalid="true" />
  <p className="text-sm text-destructive">
    Please enter a valid email address.
  </p>
</div>
```

---

### 7.3 Cards

**File:** `card.tsx`  
**Import:** `import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, CardAction } from "./components/ui/card"`

#### Anatomy

```
+--Card (rounded-xl, border, bg-card)--------------------+
|  +--CardHeader---------------------------------------+  |
|  |  CardTitle (h4, leading-none)                     |  |
|  |  CardDescription (text-muted-foreground)          |  |
|  |  [CardAction] (top-right slot)                    |  |
|  +---------------------------------------------------+  |
|  +--CardContent--------------------------------------+  |
|  |  (Main content area, px-6)                        |  |
|  +---------------------------------------------------+  |
|  +--CardFooter---------------------------------------+  |
|  |  (Action buttons, px-6 pb-6)                      |  |
|  +---------------------------------------------------+  |
+---------------------------------------------------------+
```

#### Usage

```tsx
<Card>
  <CardHeader>
    <CardTitle>Course Progress</CardTitle>
    <CardDescription>Track your learning journey</CardDescription>
    <CardAction>
      <Button variant="ghost" size="icon">
        <MoreHorizontal />
      </Button>
    </CardAction>
  </CardHeader>
  <CardContent>
    <Progress value={65} />
    <p className="text-sm text-muted-foreground mt-2">65% complete</p>
  </CardContent>
  <CardFooter>
    <Button>Continue Learning</Button>
  </CardFooter>
</Card>
```

#### Card Layout Patterns

**Grid of cards:**

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  <Card>...</Card>
  <Card>...</Card>
  <Card>...</Card>
</div>
```

**Card with separator (add `border-b` class to CardHeader):**

```tsx
<CardHeader className="border-b">
  <CardTitle>Settings</CardTitle>
</CardHeader>
```

---

### 7.4 Dialogs & Modals

**Files:** `dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `drawer.tsx`

#### Dialog (General Purpose Modal)

```tsx
<Dialog>
  <DialogTrigger asChild>
    <Button>Open Dialog</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Edit Profile</DialogTitle>
      <DialogDescription>Make changes to your profile here.</DialogDescription>
    </DialogHeader>
    {/* Form content */}
    <DialogFooter>
      <Button variant="outline">Cancel</Button>
      <Button>Save</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

**Key behaviors:**

- Centers on screen (`top-[50%] left-[50%]`)
- Max width: `sm:max-w-lg`
- Has overlay (`bg-black/50`)
- Close button in top-right corner
- Traps focus, closes on Escape

#### Alert Dialog (Confirmation)

Use for destructive or irreversible actions:

```tsx
<AlertDialog>
  <AlertDialogTrigger asChild>
    <Button variant="destructive">Delete Account</Button>
  </AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
      <AlertDialogDescription>
        This action cannot be undone. This will permanently delete your account.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction>Yes, delete</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

**Key difference from Dialog:** AlertDialog cannot be dismissed by clicking the overlay. The user must explicitly choose an action.

#### Sheet (Side Panel)

Use for secondary content, filters, or settings:

```tsx
<Sheet>
  <SheetTrigger asChild>
    <Button variant="outline">Open Settings</Button>
  </SheetTrigger>
  <SheetContent side="right">
    <SheetHeader>
      <SheetTitle>Settings</SheetTitle>
      <SheetDescription>Adjust your preferences.</SheetDescription>
    </SheetHeader>
    {/* Content */}
    <SheetFooter>
      <Button>Save</Button>
    </SheetFooter>
  </SheetContent>
</Sheet>
```

**Side options:** `"right"` (default), `"left"`, `"top"`, `"bottom"`

#### Drawer (Mobile-Friendly Bottom Sheet)

Powered by `vaul`. Best for mobile touch interactions:

```tsx
<Drawer>
  <DrawerTrigger asChild>
    <Button>Open Drawer</Button>
  </DrawerTrigger>
  <DrawerContent>
    <DrawerHeader>
      <DrawerTitle>Options</DrawerTitle>
      <DrawerDescription>Choose an action below.</DrawerDescription>
    </DrawerHeader>
    {/* Content */}
    <DrawerFooter>
      <DrawerClose asChild>
        <Button variant="outline">Close</Button>
      </DrawerClose>
    </DrawerFooter>
  </DrawerContent>
</Drawer>
```

#### When to Use Which

| Component   | Use Case                                         |
| ----------- | ------------------------------------------------ |
| Dialog      | Forms, editing content, confirmations with input |
| AlertDialog | Destructive confirmations, irreversible actions  |
| Sheet       | Settings panels, filters, secondary navigation   |
| Drawer      | Mobile actions, quick selections, bottom sheets  |

---

### 7.5 Tables & Data Display

**Files:** `table.tsx`, `badge.tsx`

#### Table

```tsx
<Table>
  <TableHeader>
    <TableRow>
      <TableHead>Name</TableHead>
      <TableHead>Status</TableHead>
      <TableHead>Progress</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>Introduction to AI</TableCell>
      <TableCell>
        <Badge>Active</Badge>
      </TableCell>
      <TableCell>75%</TableCell>
    </TableRow>
  </TableBody>
</Table>
```

**Key styles:**

- Full width with `overflow-x-auto` container
- Header cells: `font-medium`, `h-10`, `text-foreground`
- Body cells: `p-2`, `whitespace-nowrap`
- Row hover: `hover:bg-muted/50`
- Selected row: `data-[state=selected]:bg-muted`

#### Badge

| Variant       | Appearance                               | Usage                 |
| ------------- | ---------------------------------------- | --------------------- |
| `default`     | `bg-primary text-primary-foreground`     | Active status, counts |
| `secondary`   | `bg-secondary text-secondary-foreground` | Categories, tags      |
| `destructive` | `bg-destructive text-white`              | Errors, overdue items |
| `outline`     | Border only, `text-foreground`           | Neutral labels        |

```tsx
<Badge>Active</Badge>
<Badge variant="secondary">React</Badge>
<Badge variant="destructive">Overdue</Badge>
<Badge variant="outline">Draft</Badge>
```

---

### 7.6 Form Controls

**Files:** `checkbox.tsx`, `radio-group.tsx`, `switch.tsx`, `slider.tsx`, `select.tsx`

#### Checkbox

```tsx
<div className="flex items-center gap-2">
  <Checkbox id="terms" />
  <Label htmlFor="terms">I agree to the terms</Label>
</div>
```

- Size: `size-4` (16px)
- Checked state: `bg-primary text-primary-foreground`
- Border radius: `rounded-[4px]`

#### Radio Group

```tsx
<RadioGroup defaultValue="option-1">
  <div className="flex items-center gap-2">
    <RadioGroupItem value="option-1" id="opt-1" />
    <Label htmlFor="opt-1">Option 1</Label>
  </div>
  <div className="flex items-center gap-2">
    <RadioGroupItem value="option-2" id="opt-2" />
    <Label htmlFor="opt-2">Option 2</Label>
  </div>
</RadioGroup>
```

- Circular: `rounded-full`, `size-4`
- Selected indicator: Filled `CircleIcon` in `fill-primary`

#### Switch

```tsx
<div className="flex items-center gap-2">
  <Switch id="notifications" />
  <Label htmlFor="notifications">Enable notifications</Label>
</div>
```

- Track: `h-[1.15rem] w-8`
- Checked: `bg-primary`
- Unchecked: `bg-switch-background` (`#cbd5e1`)

#### Slider

```tsx
<Slider defaultValue={[50]} max={100} step={1} />
```

- Track height: `h-4`
- Thumb: `size-4` circle with `border-primary`
- Range fill: `bg-primary`

#### Select

```tsx
<Select>
  <SelectTrigger>
    <SelectValue placeholder="Choose a topic" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="react">React</SelectItem>
    <SelectItem value="vue">Vue</SelectItem>
    <SelectItem value="angular">Angular</SelectItem>
  </SelectContent>
</Select>
```

- Trigger height: `h-9` (default), `h-8` (sm)
- Background: `bg-input-background`
- Dropdown: Animated entry, `rounded-md`, `shadow-md`

#### Form Layout Best Practices

```tsx
{
  /* Vertical form -- most common */
}
<div className="space-y-4">
  <div className="space-y-2">
    <Label>Name</Label>
    <Input />
  </div>
  <div className="space-y-2">
    <Label>Email</Label>
    <Input type="email" />
  </div>
  <div className="flex items-center gap-2">
    <Checkbox id="subscribe" />
    <Label htmlFor="subscribe">Subscribe to newsletter</Label>
  </div>
  <Button>Submit</Button>
</div>;

{
  /* Horizontal form field */
}
<div className="flex items-center justify-between">
  <div>
    <Label>Dark Mode</Label>
    <p className="text-sm text-muted-foreground">Toggle dark theme</p>
  </div>
  <Switch />
</div>;
```

---

### 7.7 Navigation

**Files:** `tabs.tsx`, `breadcrumb.tsx`, `pagination.tsx`, `navigation-menu.tsx`

#### Tabs

```tsx
<Tabs defaultValue="overview">
  <TabsList>
    <TabsTrigger value="overview">Overview</TabsTrigger>
    <TabsTrigger value="analytics">Analytics</TabsTrigger>
    <TabsTrigger value="settings">Settings</TabsTrigger>
  </TabsList>
  <TabsContent value="overview">Overview content</TabsContent>
  <TabsContent value="analytics">Analytics content</TabsContent>
  <TabsContent value="settings">Settings content</TabsContent>
</Tabs>
```

- TabsList: `bg-muted rounded-xl h-9`
- Active trigger: `bg-card` (white), elevated
- Tabs auto-distribute with `flex-1`

#### Breadcrumb

```tsx
<Breadcrumb>
  <BreadcrumbList>
    <BreadcrumbItem>
      <BreadcrumbLink href="/">Home</BreadcrumbLink>
    </BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem>
      <BreadcrumbLink href="/courses">Courses</BreadcrumbLink>
    </BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem>
      <BreadcrumbPage>React Fundamentals</BreadcrumbPage>
    </BreadcrumbItem>
  </BreadcrumbList>
</Breadcrumb>
```

- Separator: `ChevronRight` icon
- Current page: `text-foreground`, `aria-current="page"`
- Links: `text-muted-foreground`, hover to `text-foreground`

#### Pagination

```tsx
<Pagination>
  <PaginationContent>
    <PaginationItem>
      <PaginationPrevious href="#" />
    </PaginationItem>
    <PaginationItem>
      <PaginationLink href="#" isActive>
        1
      </PaginationLink>
    </PaginationItem>
    <PaginationItem>
      <PaginationLink href="#">2</PaginationLink>
    </PaginationItem>
    <PaginationItem>
      <PaginationEllipsis />
    </PaginationItem>
    <PaginationItem>
      <PaginationNext href="#" />
    </PaginationItem>
  </PaginationContent>
</Pagination>
```

- Active page: `variant="outline"` button style
- Previous/Next: Includes text on `sm:` and up

---

### 7.8 Overlays & Floating UI

**Files:** `tooltip.tsx`, `popover.tsx`, `dropdown-menu.tsx`, `hover-card.tsx`, `context-menu.tsx`

#### Tooltip

```tsx
<Tooltip>
  <TooltipTrigger asChild>
    <Button variant="ghost" size="icon">
      <Info className="size-4" />
    </Button>
  </TooltipTrigger>
  <TooltipContent>
    <p>Helpful information here</p>
  </TooltipContent>
</Tooltip>
```

- Background: `bg-primary text-primary-foreground`
- Font size: `text-xs`
- Has arrow pointing to trigger
- Delay: 0ms (instant)
- Animated entry from the side of appearance

#### Popover

```tsx
<Popover>
  <PopoverTrigger asChild>
    <Button variant="outline">Open Popover</Button>
  </PopoverTrigger>
  <PopoverContent>
    <p>Rich content with forms, links, etc.</p>
  </PopoverContent>
</Popover>
```

- Width: `w-72` (288px)
- Background: `bg-popover`, `shadow-md`, `rounded-md`
- Padding: `p-4`

#### Dropdown Menu

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button variant="outline">Options</Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    <DropdownMenuLabel>Actions</DropdownMenuLabel>
    <DropdownMenuSeparator />
    <DropdownMenuItem>Edit</DropdownMenuItem>
    <DropdownMenuItem>Duplicate</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>
```

**Supports:**

- `DropdownMenuCheckboxItem` -- toggleable items
- `DropdownMenuRadioGroup` / `DropdownMenuRadioItem` -- single-select groups
- `DropdownMenuSub` / `DropdownMenuSubTrigger` / `DropdownMenuSubContent` -- nested menus
- `DropdownMenuShortcut` -- keyboard shortcut display

#### Hover Card

```tsx
<HoverCard>
  <HoverCardTrigger asChild>
    <a href="#" className="text-primary underline">
      @username
    </a>
  </HoverCardTrigger>
  <HoverCardContent>
    <div className="flex gap-4">
      <Avatar>
        <AvatarImage src="..." />
        <AvatarFallback>UN</AvatarFallback>
      </Avatar>
      <div>
        <h4>User Name</h4>
        <p className="text-sm text-muted-foreground">Bio text here</p>
      </div>
    </div>
  </HoverCardContent>
</HoverCard>
```

- Width: `w-64`
- Trigger: hover (not click)
- Same styling as Popover

#### When to Use Which Overlay

| Component     | Trigger     | Dismissal         | Content                    |
| ------------- | ----------- | ----------------- | -------------------------- |
| Tooltip       | Hover       | Mouse leave       | Plain text, 1-2 lines      |
| Popover       | Click       | Click outside     | Rich content, small forms  |
| Dropdown Menu | Click       | Selection/outside | Action list, options       |
| Hover Card    | Hover       | Mouse leave       | Preview card, user profile |
| Context Menu  | Right-click | Selection/outside | Contextual actions         |

---

### 7.9 Feedback & Status

**Files:** `alert.tsx`, `progress.tsx`, `skeleton.tsx`, `sonner.tsx`

#### Alert

```tsx
<Alert>
  <Info className="size-4" />
  <AlertTitle>Note</AlertTitle>
  <AlertDescription>This is an informational message.</AlertDescription>
</Alert>

<Alert variant="destructive">
  <AlertCircle className="size-4" />
  <AlertTitle>Error</AlertTitle>
  <AlertDescription>Something went wrong.</AlertDescription>
</Alert>
```

- Default variant: `bg-card` with `border`
- Destructive: `text-destructive`
- Grid layout with icon column

#### Progress

```tsx
<Progress value={65} />
```

- Track: `bg-primary/20 h-2 rounded-full`
- Indicator: `bg-primary`, translates based on value
- Always provide a text label nearby for accessibility

#### Skeleton

```tsx
<div className="space-y-2">
  <Skeleton className="h-4 w-[250px]" />
  <Skeleton className="h-4 w-[200px]" />
  <Skeleton className="h-10 w-full" />
</div>
```

- `bg-accent animate-pulse rounded-md`
- Use to represent loading states of actual content shapes

#### Toast (Sonner)

```tsx
import { toast } from "sonner";

// In your component
toast.success("Changes saved!");
toast.error("Something went wrong");
toast.info("New course available");
toast("Default notification");
```

Setup in App root:

```tsx
import { Toaster } from "sonner";
<Toaster position="top-right" richColors />;
```

---

### 7.10 Layout Components

**Files:** `separator.tsx`, `scroll-area.tsx`, `accordion.tsx`, `collapsible.tsx`, `resizable.tsx`, `aspect-ratio.tsx`

#### Separator

```tsx
<Separator />                              {/* Horizontal, full width */}
<Separator orientation="vertical" />       {/* Vertical, full height */}
<Separator className="my-4" />             {/* With spacing */}
```

#### ScrollArea

```tsx
<ScrollArea className="h-[300px]">{/* Long content */}</ScrollArea>
```

- Root: `relative overflow-hidden`
- Custom styled scrollbar: `w-2.5` with `rounded-full` thumb
- Must have a constrained height to enable scrolling

#### Accordion

```tsx
<Accordion type="single" collapsible>
  <AccordionItem value="item-1">
    <AccordionTrigger>What is MythorneAI?</AccordionTrigger>
    <AccordionContent>
      MythorneAI is an AI-powered learning platform...
    </AccordionContent>
  </AccordionItem>
</Accordion>
```

- `type="single"` -- one item open at a time
- `type="multiple"` -- multiple items can be open
- Chevron rotates 180deg on open
- Animated expand/collapse

#### Collapsible

```tsx
<Collapsible>
  <CollapsibleTrigger asChild>
    <Button variant="ghost">Toggle Section</Button>
  </CollapsibleTrigger>
  <CollapsibleContent>
    {/* Hidden content revealed on toggle */}
  </CollapsibleContent>
</Collapsible>
```

#### Resizable Panels

```tsx
<ResizablePanelGroup direction="horizontal" className="h-[300px]">
  <ResizablePanel defaultSize={50}>Left panel content</ResizablePanel>
  <ResizableHandle withHandle />
  <ResizablePanel defaultSize={50}>Right panel content</ResizablePanel>
</ResizablePanelGroup>
```

---

### 7.11 Typography Components

#### Avatar

```tsx
<Avatar>
  <AvatarImage src="/user.jpg" alt="User" />
  <AvatarFallback>JD</AvatarFallback>
</Avatar>
```

- Default size: `size-10` (40px)
- Shape: `rounded-full`
- Fallback: `bg-muted`, shows initials

**Size variants (via className):**

```tsx
<Avatar className="size-6">...</Avatar>   {/* Small (24px) */}
<Avatar className="size-10">...</Avatar>  {/* Default (40px) */}
<Avatar className="size-16">...</Avatar>  {/* Large (64px) */}
```

#### Toggle & Toggle Group

```tsx
{
  /* Single toggle */
}
<Toggle aria-label="Bold">
  <Bold className="size-4" />
</Toggle>;

{
  /* Toggle group */
}
<ToggleGroup type="single">
  <ToggleGroupItem value="left">
    <AlignLeft />
  </ToggleGroupItem>
  <ToggleGroupItem value="center">
    <AlignCenter />
  </ToggleGroupItem>
  <ToggleGroupItem value="right">
    <AlignRight />
  </ToggleGroupItem>
</ToggleGroup>;
```

Toggle variants: `default` (transparent) and `outline` (bordered)  
Sizes: `default` (36px), `sm` (32px), `lg` (40px)

---

### 7.12 Advanced Components

**Files:** `command.tsx`, `carousel.tsx`, `calendar.tsx`, `input-otp.tsx`, `menubar.tsx`, `form.tsx`

#### Command Palette

A searchable command menu (Cmd+K pattern):

```tsx
<Command>
  <CommandInput placeholder="Search..." />
  <CommandList>
    <CommandEmpty>No results found.</CommandEmpty>
    <CommandGroup heading="Suggestions">
      <CommandItem>Calendar</CommandItem>
      <CommandItem>Search</CommandItem>
    </CommandGroup>
  </CommandList>
</Command>
```

#### Calendar

```tsx
<Calendar mode="single" selected={date} onSelect={setDate} />
```

#### Input OTP

```tsx
<InputOTP maxLength={6}>
  <InputOTPGroup>
    <InputOTPSlot index={0} />
    <InputOTPSlot index={1} />
    <InputOTPSlot index={2} />
  </InputOTPGroup>
  <InputOTPSeparator />
  <InputOTPGroup>
    <InputOTPSlot index={3} />
    <InputOTPSlot index={4} />
    <InputOTPSlot index={5} />
  </InputOTPGroup>
</InputOTP>
```

#### Menubar

Application-style menu bar (File, Edit, View pattern):

```tsx
<Menubar>
  <MenubarMenu>
    <MenubarTrigger>File</MenubarTrigger>
    <MenubarContent>
      <MenubarItem>
        New <MenubarShortcut>Cmd+N</MenubarShortcut>
      </MenubarItem>
      <MenubarItem>
        Open <MenubarShortcut>Cmd+O</MenubarShortcut>
      </MenubarItem>
      <MenubarSeparator />
      <MenubarItem>Exit</MenubarItem>
    </MenubarContent>
  </MenubarMenu>
</Menubar>
```

---

## 8. Information Architecture

### 8.1 Content Hierarchy for Learning

MythorneAI serves learners. Information should flow from broad to specific:

```
Level 1: Section Overview (hero banner + stats)
  Level 2: Topic Cards (grouped by concept)
    Level 3: Interactive Demos (individual components)
      Level 4: Details & Options (expanded states, tooltips)
```

### 8.2 The Section Header Pattern

Every major section begins with the branded hero banner:

```tsx
<SectionHeader title="Section Name" description="Brief description" />
```

This provides:

- Visual anchor (primary blue background with logo watermark)
- Inter display heading at 40px+ (Bold weight)
- Descriptive subtitle in `#cbd5e1`
- Consistent 20px border radius

### 8.3 The Component Card Pattern

Individual component demos are wrapped in `ComponentCard`:

```tsx
<ComponentCard title="Component Name">{/* Interactive demo */}</ComponentCard>
```

This provides:

- White background with `border-border`
- Rounded corners (`rounded-xl`)
- Title in `text-[var(--color-blue-900)]` with bottom border
- Consistent `p-6` padding

### 8.4 Information Flow Rules

1. **Progressive disclosure:** Show summaries first, details on interaction (accordion, collapsible, tabs)
2. **Proximity:** Group related controls together. Labels must be adjacent to their inputs.
3. **Consistency:** Same action, same location. Primary actions always on the right in dialog footers.
4. **Feedback:** Every action must produce visible feedback (toast, state change, animation).
5. **Escape hatches:** Every modal/overlay must have a clear way to dismiss (X button, Cancel, click outside).

### 8.5 Navigation Patterns for Learners

**Sidebar Navigation (Primary):**

- 13 sections organized by component type
- Active state: `bg-primary text-primary-foreground`
- Icons paired with labels for recognition
- Collapsible on mobile with overlay

**Within-Section Navigation:**

- Use `Tabs` to organize sub-categories within a section
- Use `Breadcrumb` when sections have depth > 2 levels
- Use `Pagination` for data tables or long lists

**Quick Actions:**

- Place utility actions (notifications, theme toggles) in the sidebar footer
- Use `DropdownMenu` for overflow actions (3+ options)

---

## 9. Accessibility Guidelines

### 9.1 Keyboard Navigation

All components support full keyboard navigation:

| Key          | Action                                  |
| ------------ | --------------------------------------- |
| `Tab`        | Move focus to next focusable element    |
| `Shift+Tab`  | Move focus to previous element          |
| `Enter`      | Activate buttons, links, menu items     |
| `Space`      | Toggle checkboxes, switches, buttons    |
| `Arrow keys` | Navigate radio groups, tabs, menu items |
| `Escape`     | Close dialogs, dropdowns, popovers      |
| `Home/End`   | Jump to first/last item in a list       |

### 9.2 Focus Management

- **Focus rings:** All interactive elements show `ring-ring/50` (blue) on focus via `focus-visible:ring-[3px]`
- **Focus trap:** Dialogs and AlertDialogs trap focus within the modal
- **Focus restoration:** When a modal closes, focus returns to the trigger element

### 9.3 ARIA Patterns

- All components use appropriate `role` attributes via Radix primitives
- `aria-label` on icon-only buttons: `<Button variant="icon" aria-label="Settings">`
- `aria-invalid="true"` on inputs with errors
- `aria-current="page"` on active breadcrumb/pagination items
- `aria-expanded` on accordion/collapsible triggers (automatic via Radix)

### 9.4 Color Contrast

| Combination                                        | Ratio  | Passes |
| -------------------------------------------------- | ------ | ------ |
| Primary (#4e71e8) on white (#ffffff)               | 4.6:1  | AA     |
| Foreground (#0f172a) on white (#ffffff)            | 15.4:1 | AAA    |
| Muted-foreground (#64748b) on white (#ffffff)      | 4.6:1  | AA     |
| White (#ffffff) on primary (#4e71e8)               | 4.6:1  | AA     |
| White (#ffffff) on blue-900 (#1e3a8a)              | 8.6:1  | AAA    |
| Destructive (#dc2626) on white (#ffffff)           | 4.6:1  | AA     |
| Gold primary (#d4a11d) on blue-900 (#1e3a8a)       | 5.2:1  | AA     |

### 9.5 Screen Reader Guidance

- Use `<span className="sr-only">` for icon-only buttons and close buttons
- AlertDialog close buttons include `<span className="sr-only">Close</span>`
- Pagination ellipsis includes `<span className="sr-only">More pages</span>`
- Breadcrumb nav has `aria-label="breadcrumb"`

---

## 10. Motion & Animation

### 10.1 Animation Tokens

All animations are CSS-based via Tailwind:

| Animation                | Usage                            | Duration |
| ------------------------ | -------------------------------- | -------- |
| `animate-in`             | Dialog/dropdown entry            | 200ms    |
| `animate-out`            | Dialog/dropdown exit             | 200ms    |
| `fade-in-0`              | Opacity 0 -> 1                   | -        |
| `fade-out-0`             | Opacity 1 -> 0                   | -        |
| `zoom-in-95`             | Scale 0.95 -> 1                  | -        |
| `zoom-out-95`            | Scale 1 -> 0.95                  | -        |
| `slide-in-from-*`        | Slide from top/bottom/left/right | -        |
| `slide-out-to-*`         | Slide to direction               | -        |
| `animate-pulse`          | Skeleton loading pulse           | 2s loop  |
| `animate-accordion-down` | Accordion expand                 | 200ms    |
| `animate-accordion-up`   | Accordion collapse               | 200ms    |

### 10.2 Transition Patterns

```
Buttons:     transition-all (color, shadow, background)
Inputs:      transition-[color,box-shadow]
Sidebar:     transition-transform duration-300
Links:       transition-colors
Sheet:       ease-in-out, data-[state=open]:duration-500, data-[state=closed]:duration-300
Slider thumb: transition-[color,box-shadow]
```

### 10.3 Motion Guidelines

1. **Entrances are slower than exits.** Sheet opens in 500ms, closes in 300ms.
2. **Use transform animations** (scale, translate) over layout animations for performance.
3. **Subtle is better.** The zoom-in-95 pattern (5% scale change) is enough to convey entry.
4. **No motion for essential actions.** Animations are decorative; functionality works without them.
5. **Respect `prefers-reduced-motion`.** All Tailwind animations respect this media query.

---

## 11. Page Layout Patterns

### 11.1 Dashboard Layout

```tsx
<div className="space-y-8">
  <SectionHeader title="Dashboard" description="Overview" />

  {/* Stats row */}
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
    <StatCard label="Students" value="1,234" />
    <StatCard label="Courses" value="48" />
    <StatCard label="Completion" value="67%" />
    <StatCard label="Rating" value="4.8" />
  </div>

  {/* Two-column content */}
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
    <div className="lg:col-span-2">
      <Card>{/* Chart */}</Card>
    </div>
    <div>
      <Card>{/* Activity feed */}</Card>
    </div>
  </div>
</div>
```

### 11.2 List/Detail Layout

```tsx
<div className="space-y-4">
  <div className="flex items-center justify-between">
    <h2>Courses</h2>
    <Button>Add Course</Button>
  </div>

  <div className="flex gap-4">
    <Input placeholder="Search..." className="max-w-sm" />
    <Select>
      <SelectTrigger className="w-[180px]">
        <SelectValue placeholder="Filter" />
      </SelectTrigger>
      <SelectContent>...</SelectContent>
    </Select>
  </div>

  <Table>{/* Data rows */}</Table>

  <Pagination>{/* Page controls */}</Pagination>
</div>
```

### 11.3 Form Page Layout

```tsx
<div className="max-w-2xl space-y-8">
  <SectionHeader title="Create Course" description="Fill in the details" />

  <Card>
    <CardHeader>
      <CardTitle>Course Details</CardTitle>
      <CardDescription>Basic information about the course</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="desc">Description</Label>
        <Textarea id="desc" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Category</Label>
          <Select>...</Select>
        </div>
        <div className="space-y-2">
          <Label>Level</Label>
          <Select>...</Select>
        </div>
      </div>
    </CardContent>
    <CardFooter className="justify-end gap-2 border-t pt-6">
      <Button variant="outline">Cancel</Button>
      <Button>Create Course</Button>
    </CardFooter>
  </Card>
</div>
```

### 11.4 Settings Page Layout

```tsx
<div className="max-w-2xl space-y-6">
  <Card>
    <CardHeader>
      <CardTitle>Notifications</CardTitle>
      <CardDescription>Manage your notification preferences</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {/* Each setting row */}
      <div className="flex items-center justify-between">
        <div>
          <Label>Email Notifications</Label>
          <p className="text-sm text-muted-foreground">
            Receive updates via email
          </p>
        </div>
        <Switch />
      </div>
      <Separator />
      <div className="flex items-center justify-between">
        <div>
          <Label>Push Notifications</Label>
          <p className="text-sm text-muted-foreground">
            Browser push notifications
          </p>
        </div>
        <Switch />
      </div>
    </CardContent>
  </Card>
</div>
```

### 11.5 Empty State Pattern

```tsx
<div className="flex flex-col items-center justify-center py-16 text-center">
  <div className="rounded-full bg-muted p-4 mb-4">
    <BookOpen className="size-8 text-muted-foreground" />
  </div>
  <h3 className="mb-1">No courses yet</h3>
  <p className="text-sm text-muted-foreground mb-4 max-w-sm">
    Get started by creating your first course. It only takes a few minutes.
  </p>
  <Button>Create Course</Button>
</div>
```

---

## 12. Dark Mode

Dark mode tokens are defined in `apps/web/src/app/globals.css` under the `.dark` selector. The dark mode variant is configured as `@custom-variant dark (&:is(.dark *))`.

To enable dark mode:

```tsx
// Add "dark" class to a parent element
<div className="dark">{/* All children use dark mode tokens */}</div>
```

### 12.1 Dark Mode Token Overrides

Dark mode uses the **Figma blue scale** for backgrounds and surfaces, creating a deep blue theme:

| Token                    | Dark Value (resolved)             | Purpose                        |
| ------------------------ | --------------------------------- | ------------------------------ |
| `--background`           | `var(--color-blue-950)` → `#0e2053` | Page background              |
| `--foreground`           | `var(--color-white)` → `#ffffff`    | Primary text                 |
| `--card`                 | `var(--color-blue-900)` → `#1e3a8a` | Card backgrounds             |
| `--card-foreground`      | `var(--color-white)` → `#ffffff`    | Card text                    |
| `--popover`              | `var(--color-blue-900)` → `#1e3a8a` | Popover backgrounds          |
| `--popover-foreground`   | `var(--color-white)` → `#ffffff`    | Popover text                 |
| `--primary`              | `var(--color-blue-500)` → `#748aee` | Primary actions (lighter)    |
| `--primary-foreground`   | `var(--color-white)` → `#ffffff`    | Text on primary              |
| `--secondary`            | `var(--color-blue-900)` → `#1e3a8a` | Secondary surfaces           |
| `--secondary-foreground` | `var(--color-white)` → `#ffffff`    | Secondary text               |
| `--muted`                | `var(--color-blue-900)` → `#1e3a8a` | Muted backgrounds            |
| `--muted-foreground`     | `var(--color-neutral-300)` → `#cbd5e1` | Helper text                |
| `--accent`               | `var(--color-yellow-200)` → `#fed490` | Accent highlight (gold)    |
| `--accent-foreground`    | `var(--color-blue-950)` → `#0e2053` | Text on accent               |
| `--destructive`          | `#ef4444`                           | Error red (brighter)         |
| `--border`               | `var(--color-blue-800)` → `#284bad` | Borders                     |
| `--input`                | `var(--color-blue-900)` → `#1e3a8a` | Input backgrounds            |
| `--ring`                 | `var(--color-blue-500)` → `#748aee` | Focus rings                  |
| `--sidebar`              | `var(--color-blue-950)` → `#0e2053` | Sidebar background           |
| `--sidebar-primary`      | `var(--color-blue-500)` → `#748aee` | Sidebar primary actions      |
| `--sidebar-accent`       | `var(--color-blue-900)` → `#1e3a8a` | Sidebar hover                |
| `--sidebar-border`       | `var(--color-blue-800)` → `#284bad` | Sidebar borders              |

### 12.2 Key Dark Mode Behaviors

- **Deep blue theme:** Backgrounds use `blue-950`/`blue-900` for a cohesive dark experience
- **Lighter primary:** Actions shift from `blue-600` to `blue-500` for better visibility on dark backgrounds
- **Gold accent:** Accent color brightens from `yellow-100` to `yellow-200` for contrast
- **Borders:** Use `blue-800` to create subtle depth separation
- **Text:** Primary text is pure white; muted text uses `neutral-300` for readability

---

## 13. File Structure & Conventions

### 13.1 Directory Structure

```
apps/web/src
  /app
    globals.css                       # Design tokens, theme variables, base styles
    layout.tsx                        # Root layout with providers
    /components
      /ui                             # shadcn/ui primitives (DO NOT modify lightly)
        accordion.tsx
        alert.tsx
        alert-dialog.tsx
        ...
        button.tsx
        card.tsx
        ...
        utils.ts                      # cn() utility function
      /dashboard                      # Dashboard-specific components
        new-dashboard/
          module-card.tsx             # Module cards with gradient backgrounds
        RoundScoreMeter.tsx
        ScoreTrendline.tsx
        ...
      /public                         # Public/landing page components
        PublicFaqSection.tsx
        sharedFaqItems.ts
      /cv                             # CV module components
      /insights                       # Coherency insights components
      /onboarding                     # Onboarding flow components
  /lib
    dashboard/
      new-dashboard-types.ts          # TypeScript types for dashboard
    utils.ts                          # Shared utilities
```

**Key design system files:**

| File                                    | Purpose                                    |
| --------------------------------------- | ------------------------------------------ |
| `apps/web/src/app/globals.css`          | All design tokens, themes, base styles     |
| `apps/web/src/components/ui/button.tsx` | shadcn/ui button component                 |
| `docs/Rules/Design System.md`           | This document                              |

### 13.2 Naming Conventions

- **UI components:** PascalCase, matching shadcn naming (`Button`, `Card`, `DialogContent`)
- **Files:** kebab-case for UI primitives (`alert-dialog.tsx`, `dropdown-menu.tsx`)
- **Showcase files:** PascalCase (`ButtonShowcase.tsx`)
- **CSS custom properties:** kebab-case with `--` prefix (`--primary`, `--border`)
- **data-slot attributes:** kebab-case (`data-slot="card-header"`)

### 13.3 Component Authoring Rules

1. Every component accepts `className` and spreads `...props`
2. Use `cn()` from `./utils` to merge classnames
3. Add `data-slot` attribute for styling hooks and debugging
4. Use `React.ComponentProps<"element">` for type-safe props
5. Use `forwardRef` when the component will be used as a child of Radix triggers (Button, etc.)
6. Never use inline styles for colors -- always use Tailwind semantic classes
7. Compose from primitives: build page sections from Card, Table, etc.

### 13.4 The `cn()` Utility

```tsx
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

This merges Tailwind classes intelligently. Always use `cn()` when combining base classes with `className` prop:

```tsx
className={cn("base-classes here", className)}
```

---

## 14. Quick Reference Cheat Sheet

### Common Tailwind Patterns

```
Page background:        bg-background (white)
Card surface:           bg-card border border-border rounded-xl
Section spacing:        space-y-8
Component spacing:      space-y-4
Inline gap:             gap-2
Form field stack:       space-y-2
Muted text:             text-sm text-muted-foreground
Primary action:         bg-primary (blue-600 → #4e71e8) text-primary-foreground
Gold accent:            text-[var(--color-yellow-400)] or .gold-text
Focus ring:             focus-visible:ring-[3px] focus-visible:ring-ring/50
Disabled:               disabled:opacity-50 disabled:pointer-events-none
Active nav:             bg-primary text-primary-foreground
Hover state:            hover:bg-secondary or hover:bg-accent
Blue gradient:          bg-gradient-to-br from-[var(--color-blue-600)] to-[var(--color-blue-800)]
Readable body:          text-[var(--color-neutral-700)] (via .text-readable)
```

### Component Import Cheat Sheet

```tsx
// Buttons & Actions
import { Button } from "./components/ui/button";
import { Toggle, ToggleGroup, ToggleGroupItem } from "./components/ui/toggle";

// Layout
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "./components/ui/card";
import { Separator } from "./components/ui/separator";
import { ScrollArea } from "./components/ui/scroll-area";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "./components/ui/resizable";

// Forms
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Label } from "./components/ui/label";
import { Checkbox } from "./components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "./components/ui/radio-group";
import { Switch } from "./components/ui/switch";
import { Slider } from "./components/ui/slider";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "./components/ui/select";

// Feedback
import { Alert, AlertTitle, AlertDescription } from "./components/ui/alert";
import { Badge } from "./components/ui/badge";
import { Progress } from "./components/ui/progress";
import { Skeleton } from "./components/ui/skeleton";
import { toast } from "sonner";

// Overlays
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./components/ui/dialog";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "./components/ui/alert-dialog";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "./components/ui/sheet";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "./components/ui/popover";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "./components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "./components/ui/dropdown-menu";
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from "./components/ui/hover-card";

// Navigation
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./components/ui/breadcrumb";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
} from "./components/ui/pagination";

// Data
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "./components/ui/table";
import { Avatar, AvatarImage, AvatarFallback } from "./components/ui/avatar";

// Disclosure
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "./components/ui/accordion";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "./components/ui/collapsible";

// Icons (lucide-react)
import {
  Search,
  Plus,
  Settings,
  ChevronRight,
  X,
  Check,
  Info,
  AlertCircle,
} from "lucide-react";
```

### Decision Tree: Which Component Should I Use?

```
Need to show a list of actions?
  -> 3 or fewer: Button group
  -> 4+ actions: DropdownMenu
  -> Right-click context: ContextMenu

Need user input?
  -> Short text: Input
  -> Long text: Textarea
  -> Yes/No: Switch or Checkbox
  -> One of many: RadioGroup or Select
  -> Range: Slider
  -> Date: Calendar

Need to show content on demand?
  -> Brief hint: Tooltip
  -> Rich preview on hover: HoverCard
  -> Rich content on click: Popover
  -> Full form/editor: Dialog
  -> Settings panel: Sheet
  -> Mobile action menu: Drawer

Need to organize content?
  -> Switchable views: Tabs
  -> Expandable sections: Accordion
  -> Single toggle: Collapsible
  -> Resizable areas: ResizablePanelGroup

Need to show status?
  -> Completion: Progress
  -> Loading placeholder: Skeleton
  -> Notification: Toast (sonner)
  -> Inline message: Alert
  -> Label/tag: Badge
```

---

## 15. Custom Application Components

These are ThorneAI-specific reusable components built on top of the shadcn/ui primitives. They encode domain-specific patterns for scores, feedback, insights, and module-level UI.

### 15.1 Score & Metric Components

These components share a **common color convention** for score thresholds:

| Score Range | Color     | Hex       | Meaning        |
| ----------- | --------- | --------- | -------------- |
| ≥ 70        | Green     | `#16a34a` | Strong/Good    |
| 40–69       | Amber     | `#d97706` | Moderate/Watch |
| < 40        | Red       | `#ef4444` | Low/Action     |

#### MiniMeter

**File:** `components/cv/overview/shared/MiniMeter.tsx`
**Used in:** 4+ components (WritingQualityCard, VocalPresencePanel, PacingPanel, ProjectsCard)

Horizontal bar meter for displaying a 0–100 score with auto-colored fill.

```tsx
interface MiniMeterProps {
  label: string;        // Metric name (truncated at 108px)
  value: number;        // 0–100
  colorClass?: string;  // Override auto-color with Tailwind class
  invert?: boolean;     // Invert threshold logic (lower = better)
  description?: string; // Tooltip text on hover
}
```

```tsx
<MiniMeter label="Clarity" value={82} />
<MiniMeter label="Filler Words" value={30} invert description="Lower is better" />
```

**Behavior:** Auto-computes bar and text color from score. Pass `invert` when lower scores are desirable. Optional `description` renders a Tooltip on hover.

#### RingScore

**File:** `components/cv/overview/shared/RingScore.tsx`
**Used in:** 3+ components (ATSCompatibilityCard, TargetRoleGapCard, PronunciationPanel)

Circular progress ring with centered score number.

```tsx
interface RingScoreProps {
  value: number;   // 0–100
  size?: number;   // Pixel diameter (default: 56)
}
```

```tsx
<RingScore value={78} />
<RingScore value={45} size={72} />
```

**Behavior:** Auto-computes stroke and text color from score. SVG-based, renders at any size. Stroke width adapts: thicker at `≤56px`, thinner at larger sizes.

#### SignalMeter

**File:** `components/cv/overview/shared/SignalMeter.tsx`
**Used in:** CareerReadinessCard

Three-segment indicator bar with a badge-style label.

```tsx
interface SignalMeterProps {
  label: string;                        // Metric name (truncated at 116px)
  level: "high" | "medium" | "low";     // Determines fill count and color
}
```

```tsx
<SignalMeter label="Job Market Fit" level="high" />
<SignalMeter label="Portfolio Depth" level="medium" />
```

**Behavior:** Fills 3/2/1 segments for high/medium/low. Shows a colored badge: "Strong" (green), "Moderate" (amber), or "Low" (red).

#### RoundScoreMeter

**File:** `components/dashboard/RoundScoreMeter.tsx`
**Used in:** 5+ components (CV, speech, interview, simulations overview pages)

Gauge/dial meter with 5 colored segments and a needle pointer.

```tsx
interface RoundScoreMeterProps {
  module: ModuleKey;       // "cv" | "speech" | "interview" | "simulation"
  value: number;           // 0–100
  title: string;
  subtitle?: string;
  minLabel?: string;       // Left label (default: "Lowest")
  maxLabel?: string;       // Right label (default: "Highest")
  ctaHref?: string;        // Override module CTA link
  ctaLabel?: string;       // Override module CTA text
}
```

```tsx
<RoundScoreMeter module="cv" value={72} title="CV Score" subtitle="Based on latest analysis" />
```

**Behavior:** Renders a semicircular gauge with 5 segments (red → green). Needle rotates to indicate score. Module-specific score color for the center number. Falls back to module overview policy for CTA if not overridden.

#### TrendIndicator

**File:** `components/insights/shared/TrendIndicator.tsx`
**Used in:** ProgressMiniCard

Inline trend direction indicator.

```tsx
interface TrendIndicatorProps {
  trend: "improving" | "stable" | "declining";
  delta: number;
  showPercent?: boolean;   // Append "%" to delta (default: false)
  size?: "sm" | "md";     // Icon/text size (default: "sm")
}
```

```tsx
<TrendIndicator trend="improving" delta={8} />
<TrendIndicator trend="declining" delta={-3} showPercent />
```

**Behavior:** Shows directional icon (TrendingUp/Minus/TrendingDown) with delta value. Color-coded: green for improving, muted for stable, red for declining. Includes `aria-label` for accessibility.

#### CompetencyBadge

**File:** `components/insights/shared/CompetencyBadge.tsx`

Colored badge showing a career competency with optional score.

```tsx
interface CompetencyBadgeProps {
  competency: InsightCareerCompetency;
  score?: number | null;
  size?: "sm" | "md";   // default: "sm"
}
```

```tsx
<CompetencyBadge competency="communication" score={82} />
<CompetencyBadge competency="leadership" />
```

**Behavior:** Maps competency to human-readable label. When score is provided, color is auto-computed using the standard threshold (green/amber/red). Without score, uses secondary palette.

---

### 15.2 Feedback & Advice Components

#### AdviceCard

**File:** `components/cv/overview/shared/AdviceCard.tsx`
**Used in:** StrengthsSpotlight, RiskAlerts, dashboard overview

Colored card with icon for communicating advice, tips, or alerts.

```tsx
type AdviceTone = "positive" | "info" | "warning" | "action";

interface AdviceCardProps {
  tone: AdviceTone;
  text: string;
  detail?: string;   // Secondary description
}
```

```tsx
<AdviceCard tone="positive" text="Strong action verbs throughout" detail="85% of bullets start with impact verbs" />
<AdviceCard tone="warning" text="Missing quantified results" />
<AdviceCard tone="action" text="Add 2-3 metrics to your most recent role" />
```

**Tone Variants:**

| Tone       | Background      | Icon             | Use For                  |
| ---------- | --------------- | ---------------- | ------------------------ |
| `positive` | Green tinted    | CheckCircle2     | Strengths, confirmations |
| `info`     | Slate tinted    | Info             | Neutral information      |
| `warning`  | Amber tinted    | AlertTriangle    | Risks, concerns          |
| `action`   | Slate tinted    | Lightbulb        | Suggestions, next steps  |

---

### 15.3 Card Containers

#### OverviewSectionCard

**File:** `components/cv/overview/shared/OverviewSectionCard.tsx`
**Used in:** 13+ components (all CV overview detail cards)

Container card with structured header (icon + title/subtitle) and optional action slot.

```tsx
interface OverviewSectionCardProps {
  title: string;
  subtitle: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}
```

```tsx
<OverviewSectionCard
  title="Writing Quality"
  subtitle="Clarity, impact, and readability metrics"
  icon={<IllustrationSpot type="pencil" className="text-primary" />}
  action={<Button variant="ghost" size="sm">Details</Button>}
>
  <MiniMeter label="Clarity" value={82} />
  <MiniMeter label="Impact" value={65} />
</OverviewSectionCard>
```

**Key Styles:**
- `rounded-[14px]` border with hover shadow transition
- Header: `px-7 py-5` with bottom border separator
- Content: `px-7 py-7`
- Title: 15px semibold, subtitle: 12px muted

#### InsightCard

**File:** `components/insights/InsightCard.tsx`
**Used in:** DashboardInsightHub, ModuleInsightPanel

Rich card for displaying Coherency Insights with type badge, dismiss button, supporting metric, and action buttons.

```tsx
interface InsightCardProps {
  insight: Insight;
  onDismiss?: (insightId: string) => void;
  compact?: boolean;
  className?: string;
}
```

```tsx
<InsightCard insight={insight} onDismiss={handleDismiss} />
<InsightCard insight={insight} compact />
```

**Key Styles:**
- Left-colored border (`border-l-[3px]`) based on tone
- Type badge (Progress, Pattern, Cross-Module, Milestone, etc.)
- Dismiss button appears on hover with opacity transition
- Supports primary + secondary action buttons

---

### 15.4 Chart Components

#### ScoreTrendline

**File:** `components/dashboard/ScoreTrendline.tsx` (client component)
**Used in:** 4+ overview pages (CV, interview, speech, simulations)
**Requires:** `recharts` (use dynamic import)

Line chart showing score progression over time.

```tsx
interface ScoreTrendlinePoint {
  id: string;
  date: string;     // X-axis label
  score: number;    // 0–100
  label: string;    // Tooltip label
}

interface ScoreTrendlineProps {
  data: ScoreTrendlinePoint[];
}
```

```tsx
<ScoreTrendline data={trendData} />
```

**Key Styles:**
- Height: `h-56 md:h-72`
- Line gradient: `var(--color-blue-700)` → `var(--color-blue-300)`
- Y-axis: fixed `[0, 100]` domain
- Dot: white fill with primary stroke, enlarges on hover
- Returns `null` when data is empty

---

### 15.5 Empty States

#### EmptyState

**File:** `components/cv/overview/shared/EmptyState.tsx`
**Used in:** CV overview components

Minimal placeholder for sections with no data.

```tsx
interface EmptyStateProps {
  message: string;
}
```

```tsx
<EmptyState message="No analysis data yet. Upload your CV to get started." />
```

**Key Styles:** Dashed border, `bg-secondary/30`, centered text, `min-h-[160px]`.

#### ModuleEmptyStateCard

**File:** `components/dashboard/ModuleEmptyStateCard.tsx`
**Used in:** 8+ module overview pages

Rich empty state for module pages with icon, heading, description, and CTA button.

```tsx
interface ModuleEmptyStateCardProps {
  module: ModuleKey;    // Determines defaults from module overview policy
  title?: string;       // Override default empty title
  message?: string;     // Override default empty message
  ctaHref?: string;     // Override default CTA link
  ctaLabel?: string;    // Override default CTA label
}
```

```tsx
<ModuleEmptyStateCard module="cv" />
<ModuleEmptyStateCard module="speech" title="No recordings yet" ctaLabel="Start Recording" />
```

**Key Styles:** Centered layout with Sparkles icon in blue circle, gradient CTA button (`from-[var(--color-blue-900)] to-[var(--color-blue-700)]`). Falls back to module overview policy for all text/link defaults.

---

### 15.6 Icons & Illustrations

#### IllustrationSpot

**File:** `components/cv/overview/shared/IllustrationSpot.tsx`
**Used in:** 11+ components

Monochrome SVG icon set using `currentColor` — inherits text color from parent.

```tsx
type IllustrationType = "target" | "lightning" | "shield" | "chart-up" | "pencil" | "checklist" | "trophy" | "brain";

interface IllustrationSpotProps {
  type: IllustrationType;
  size?: number;        // Pixel dimension (default: 18)
  className?: string;   // Pass text-color class to control fill
}
```

```tsx
<IllustrationSpot type="trophy" className="text-primary" />
<IllustrationSpot type="shield" size={24} className="text-emerald-600" />
```

**Available Icons:**

| Type        | Visual          | Typical Usage              |
| ----------- | --------------- | -------------------------- |
| `target`    | Concentric rings | Goals, targeting           |
| `lightning` | Bolt            | Quick wins, energy         |
| `shield`    | Shield + check  | ATS, protection, readiness |
| `chart-up`  | Upward trend    | Analytics, growth          |
| `pencil`    | Pencil          | Writing, editing           |
| `checklist` | Checked list    | Action plans, checklists   |
| `trophy`    | Trophy cup      | Achievements, strengths    |
| `brain`     | Brain            | Skills, intelligence       |

**Rule:** Always pass a `className` with a text color class (e.g., `text-primary`, `text-emerald-600`). Never use raw hex fills — the icons use `currentColor`.

#### ModuleIcon

**File:** `components/insights/shared/ModuleIcon.tsx`

Maps Coherency modules to Lucide icons.

```tsx
interface ModuleIconProps {
  module: InsightCoherencyModule;
  size?: number;       // default: 16
  className?: string;
}
```

| Module          | Icon            |
| --------------- | --------------- |
| `cv`            | FileText        |
| `speech`        | Mic             |
| `interview`     | MessageSquare   |
| `simulation`    | Layers          |
| `learning`      | GraduationCap   |
| `dashboard`     | LayoutDashboard |

---

### 15.7 Insight Components

These components power the Coherency Insights system across the dashboard and module overview pages.

#### PersonalInsightStrip

**File:** `components/insights/PersonalInsightStrip.tsx`
**Used in:** DashboardInsightHub, PathwayPageClient

Horizontal stats strip showing overall score, trend, session count, streak, and top strength/weakness.

#### ProgressMiniCard

**File:** `components/insights/ProgressMiniCard.tsx`
**Used in:** DashboardInsightHub, ModuleInsightPanel

Compact card showing a competency with score, trend indicator, progress bar, and module source badge.

#### MilestoneCard

**File:** `components/insights/MilestoneCard.tsx`
**Used in:** DashboardInsightHub

Horizontal card with amber gradient background for celebrating milestones (achievements, streaks, breakthroughs).

#### CrossModuleBridge

**File:** `components/insights/CrossModuleBridge.tsx`

Card showing a module-to-module visual bridge for cross-module insights (e.g., "Your CV writing clarity also improved your interview responses").

---

### 15.8 Interactive Overlays

#### OnboardingModal

**File:** `components/onboarding/OnboardingModal.tsx`

Multi-step onboarding flow with progress bar, step counter, dynamic form fields, and navigation.

#### TourOverlay

**File:** `components/tour/TourOverlay.tsx`

Full-screen spotlight tour that highlights UI elements with a positioned tooltip. Supports keyboard navigation and sequential stop progression.

---

### 15.9 Score Component Decision Tree

```
Need to show a 0-100 score?
  -> Inline with label: MiniMeter
  -> Compact ring: RingScore (56px default)
  -> Large ring with color choice: CircularProgress (120px default)
  -> Gauge with needle: RoundScoreMeter

Need to show a qualitative level?
  -> High/Medium/Low: SignalMeter
  -> Trend direction: TrendIndicator
  -> Competency with score: CompetencyBadge

Need to show score over time?
  -> Line chart: ScoreTrendline

Need to give feedback/advice?
  -> Single tip/alert: AdviceCard
  -> Rich insight with actions: InsightCard
  -> Milestone celebration: MilestoneCard
```

---

## End of Document

This design system document (v2.0) covers the complete MythorneAI component library, aligned with the Figma Design System. All color tokens, typography scales, and component specs reflect the values defined in `apps/web/src/app/globals.css` and the Figma file at `yqTXd8VPPopMzoXRAP4wdm`.

**Design system sources:**
- Figma: Color Palette, Typography, Buttons, Icons, Logo & Assets sections
- CSS: `apps/web/src/app/globals.css` (`:root` and `.dark` blocks)
- Components: `apps/web/src/components/ui/` (shadcn/ui new-york style)
