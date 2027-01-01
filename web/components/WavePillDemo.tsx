"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

type ThemeKey = "google" | "minimal" | "aurora";

const PALETTES: Record<
  ThemeKey,
  { label: string; bars: string[]; glow: string; dot: string; ambient: string }
> = {
  google: {
    label: "Google Colors",
    bars: ["#4285F4", "#EA4335", "#FBBC05", "#34A853", "#8AB4F8"],
    glow: "linear-gradient(90deg, #4285F4, #EA4335, #FBBC05, #34A853, #4285F4)",
    dot: "linear-gradient(135deg, #4285F4, #34A853)",
    ambient:
      "radial-gradient(ellipse at 50% 50%, rgba(66,133,244,0.22), rgba(52,168,83,0.12) 48%, transparent 72%)",
  },
  minimal: {
    label: "Minimal White",
    bars: ["#cbd5e1", "#e5e7eb", "#ffffff", "#f1f5f9", "#cbd5e1"],
    glow: "linear-gradient(90deg, #94a3b8, #ffffff, #94a3b8)",
    dot: "linear-gradient(135deg, #cbd5e1, #ffffff)",
    ambient:
      "radial-gradient(ellipse at 50% 50%, rgba(226,232,240,0.16), transparent 68%)",
  },
  aurora: {
    label: "Aurora Glow",
    bars: ["#38bdf8", "#818cf8", "#a855f7", "#e879f9", "#2dd4bf"],
    glow: "linear-gradient(90deg, #38bdf8, #818cf8, #a855f7, #e879f9, #38bdf8)",
    dot: "linear-gradient(135deg, #38bdf8, #a855f7, #e879f9)",
    ambient:
      "radial-gradient(ellipse at 50% 50%, rgba(56,189,248,0.24), rgba(168,85,247,0.2) 48%, transparent 72%)",
  },
};

const THEME_KEYS: ThemeKey[] = ["aurora", "google", "minimal"];

interface WavePillDemoProps {
  variant?: "hero" | "card";
}

export default function WavePillDemo({ variant = "card" }: WavePillDemoProps) {
  const [theme, setTheme] = useState<ThemeKey>("aurora");
  const [isBn, setIsBn] = useState(false);

  const palette = PALETTES[theme];
  const isHero = variant === "hero";

  if (isHero) {
    return (
      <motion.div
        className="hero-pill-minimal"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.75, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div
          className="hero-pill-aura"
          animate={{ background: palette.ambient }}
          transition={{ duration: 0.45 }}
          aria-hidden="true"
        />

        <motion.div
          className="demo-pill demo-pill-hero"
          layout
          transition={{ type: "spring", stiffness: 340, damping: 28 }}
        >
          <div className="demo-pill-sheen" aria-hidden="true" />

          <div className="wave-bars" aria-hidden="true">
            {palette.bars.map((color, idx) => (
              <span
                key={idx}
                className="wave-bar"
                style={{
                  background: color,
                  boxShadow: `0 0 12px ${color}77`,
                }}
              />
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.span
              key={isBn ? "bn" : "en"}
              className="pill-text"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.18 }}
            >
              {isBn ? "শুনছি..." : "Listening..."}
            </motion.span>
          </AnimatePresence>

          <button
            type="button"
            className={`pill-badge pill-badge-btn${isBn ? " bn" : ""}`}
            onClick={() => setIsBn((prev) => !prev)}
            title="Switch EN ↔ বাংলা"
            aria-label={`Switch language (currently ${isBn ? "Bangla" : "English"})`}
          >
            {isBn ? "BN" : "EN"}
          </button>

          <span
            className="demo-pill-glow"
            style={{ background: palette.glow, backgroundSize: "200% 100%" }}
          />
        </motion.div>

        {/* Minimal tiny theme switcher dots */}
        <div
          className="mini-theme-switch"
          role="group"
          aria-label="Switch wave theme"
        >
          {THEME_KEYS.map((key) => {
            const isActive = theme === key;
            return (
              <button
                key={key}
                type="button"
                className={`mini-theme-dot${isActive ? " active" : ""}`}
                onClick={() => setTheme(key)}
                title={PALETTES[key].label}
                aria-label={PALETTES[key].label}
                aria-pressed={isActive}
              >
                <span
                  className="mini-theme-swatch"
                  style={{ background: PALETTES[key].dot }}
                />
              </button>
            );
          })}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="pill-stage"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        className="demo-pill"
        layout
        transition={{ type: "spring", stiffness: 340, damping: 28 }}
      >
        <div className="wave-bars" aria-hidden="true">
          {palette.bars.map((color, idx) => (
            <span
              key={idx}
              className="wave-bar"
              style={{ background: color }}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.span
            key={isBn ? "bn" : "en"}
            className="pill-text"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            {isBn ? "শুনছি..." : "Listening..."}
          </motion.span>
        </AnimatePresence>

        <span className={`pill-badge${isBn ? " bn" : ""}`}>
          {isBn ? "BN" : "EN"}
        </span>

        <span
          className="demo-pill-glow"
          style={{ background: palette.glow, backgroundSize: "200% 100%" }}
        />
      </motion.div>

      <div className="pill-controls">
        {THEME_KEYS.map((key) => {
          const isActive = theme === key;
          return (
            <button
              key={key}
              type="button"
              className={`chip-btn${isActive ? " active" : ""}`}
              onClick={() => setTheme(key)}
            >
              {isActive && (
                <motion.span
                  layoutId="cardActivePillTheme"
                  className="chip-active-bg"
                  transition={{ type: "spring", stiffness: 450, damping: 32 }}
                />
              )}
              <span className="chip-label">{PALETTES[key].label}</span>
            </button>
          );
        })}

        <motion.button
          type="button"
          className="chip-btn"
          onClick={() => setIsBn((prev) => !prev)}
          whileTap={{ scale: 0.96 }}
        >
          <span className="chip-label">Switch EN ↔ বাংলা</span>
        </motion.button>
      </div>
    </motion.div>
  );
}
