"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { DownloadIcon, HeroWaveformSvg } from "./BrandIcons";
import WavePillDemo from "./WavePillDemo";

const DEB_URL =
  "https://github.com/aminur-islam-sojib/voice-typer/releases/download/v0.1.0/Voice.Typer_0.1.0_amd64.deb";
const REPO_URL = "https://github.com/aminur-islam-sojib/voice-typer";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function HeroSection() {
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  // Scroll-linked parallax for arcs, squircle, and floating pill showcase
  const arcsY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const iconY = useTransform(scrollYProgress, [0, 1], [0, -48]);
  const pillShowcaseY = useTransform(scrollYProgress, [0, 0.7], [0, -32]);
  const pillShowcaseScale = useTransform(scrollYProgress, [0, 0.7], [1, 1.03]);

  return (
    <div ref={heroRef} className="hero-band">
      {/* Full-bleed left & right sweeping neon arcs */}
      <motion.svg
        style={{ y: arcsY }}
        className="hero-arcs"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="arcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#6366f1" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#e879f9" stopOpacity="0.9" />
          </linearGradient>
          <filter id="arcGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Left edge sweeping arcs */}
        <motion.path
          d="M -80 65 Q 240 240 160 660"
          fill="none"
          stroke="url(#arcGrad)"
          strokeWidth="1.8"
          opacity="0.52"
          filter="url(#arcGlow)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.52 }}
          transition={{ duration: 1.4, ease: EASE_OUT_EXPO, delay: 0.15 }}
        />
        <motion.path
          d="M -60 490 Q 260 390 520 590"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.2"
          opacity="0.26"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.26 }}
          transition={{ duration: 1.3, ease: EASE_OUT_EXPO, delay: 0.3 }}
        />

        {/* Right edge sweeping arcs */}
        <motion.path
          d="M 840 580 Q 1020 130 1540 50"
          fill="none"
          stroke="url(#arcGrad)"
          strokeWidth="2"
          opacity="0.68"
          filter="url(#arcGlow)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.68 }}
          transition={{ duration: 1.5, ease: EASE_OUT_EXPO, delay: 0.1 }}
        />
        <motion.path
          d="M 980 390 Q 1240 460 1540 700"
          fill="none"
          stroke="url(#arcGrad)"
          strokeWidth="2.2"
          opacity="0.82"
          filter="url(#arcGlow)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.82 }}
          transition={{ duration: 1.5, ease: EASE_OUT_EXPO, delay: 0.22 }}
        />
        <motion.path
          d="M 780 410 Q 1140 300 1540 260"
          fill="none"
          stroke="#818cf8"
          strokeWidth="1.2"
          opacity="0.28"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.28 }}
          transition={{ duration: 1.35, ease: EASE_OUT_EXPO, delay: 0.35 }}
        />
      </motion.svg>

      <div className="wrap hero">
        <div className="hero-grid">
          <div>
            <motion.div
              className="status-pill"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            >
              <span className="status-dot" />
              <span>Linux App · v0.1.0</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: EASE_OUT_EXPO }}
            >
              Speak. Type.
              <span className="grad-word">Effortlessly.</span>
            </motion.h1>

            <motion.p
              className="hero-sub"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.16, ease: EASE_OUT_EXPO }}
            >
              A lightweight, 100% offline English &amp; বাংলা voice typing app for
              Linux. No GPU, no cloud API.
            </motion.p>

            <motion.div
              className="hero-actions"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.24, ease: EASE_OUT_EXPO }}
            >
              <motion.a
                className="btn btn-download"
                href={DEB_URL}
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
              >
                <DownloadIcon size={20} />
                <span className="btn-label">
                  Download for Linux
                  <span className="btn-sub">.deb · 3.25 MiB</span>
                </span>
              </motion.a>
              <motion.a
                className="btn btn-outline"
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
              >
                View on GitHub
              </motion.a>
            </motion.div>
          </div>

          <motion.div
            className="hero-icon-wrap"
            style={{ y: iconY }}
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.18, ease: EASE_OUT_EXPO }}
            aria-hidden="true"
          >
            <motion.div
              className="hero-squircle"
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <HeroWaveformSvg />
            </motion.div>
          </motion.div>
        </div>

        {/* Luxurious Interactive Floating Wave Pill hovering above the planetary horizon arc */}
        <motion.div
          className="hero-showcase"
          style={{ y: pillShowcaseY, scale: pillShowcaseScale }}
        >
          <WavePillDemo variant="hero" />
        </motion.div>
      </div>

      <div className="horizon-arc" aria-hidden="true" />
      <motion.a
        className="scroll-cue"
        href="#metrics"
        aria-label="Scroll down"
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      >
        ↓
      </motion.a>
    </div>
  );
}
