# Voice Typer Landing Page (Next.js)

Production-ready **Next.js 15 (App Router + TypeScript)** landing page for **Voice Typer**, powered by **Framer Motion** and **Lenis** smooth scrolling.

## Features

- **Lenis Smooth Scrolling**: Global silky wheel/touch scrolling with smooth anchor links (`#metrics`, `#install`, `#top`) and proper cleanup on unmount.
- **Framer Motion Animations**:
  - Top scroll-progress hairline bar driven by `useScroll` + `useSpring`.
  - Scroll-linked parallax on the hero glowing icon, background neon arcs, and tilted app preview window (`useScroll` + `useTransform`).
  - Staggered entrance animations respecting `prefers-reduced-motion` via `<MotionConfig reducedMotion="user">`.
  - Interactive `layoutId` spring highlight in the floating wave pill theme switcher and `AnimatePresence` transitions for `EN ↔ বাংলা` switching and copy confirmation states.
- **Consistent Spacing System**: Unified CSS custom properties (`--container-max`, `--container-px`, `--space-section`, `--radius-*`, `--gap-*`) in `app/globals.css`.
- **Zero Layout Shift Fonts**: `Inter`, `Space Grotesk`, and `JetBrains Mono` loaded via `next/font/google`.

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Production Build

```bash
npm run build
npm start
```

## Project Structure

```text
├── app/
│   ├── globals.css          # Design tokens, spacing scale, Lenis & component styles
│   ├── layout.tsx           # next/font setup, metadata, SmoothScroll wrapper
│   └── page.tsx             # Home page entry
├── components/
│   ├── BrandIcons.tsx       # Reusable logo, waveform, download, GitHub SVGs
│   ├── HeroSection.tsx      # Full-bleed neon arcs, hero grid, parallax mockup & horizon arc
│   ├── InstallSection.tsx   # Copy-to-clipboard terminal commands with animated feedback
│   ├── LandingContent.tsx   # Full page composition, navbar, scroll bar, stats, steps, CTA
│   ├── SmoothScroll.tsx     # Lenis provider + MotionConfig wrapper
│   └── WavePillDemo.tsx     # Interactive floating wave pill preview with Framer Motion
├── next.config.ts
├── package.json
└── tsconfig.json
```
