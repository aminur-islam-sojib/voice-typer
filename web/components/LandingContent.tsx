"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { GitHubIcon, WaveformMark } from "./BrandIcons";
import HeroSection from "./HeroSection";
import InstallSection from "./InstallSection";

const DEB_URL =
  "https://github.com/aminur-islam-sojib/voice-typer/releases/download/v0.1.0/Voice.Typer_0.1.0_amd64.deb";
const REPO_URL = "https://github.com/aminur-islam-sojib/voice-typer";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const STATS = [
  {
    value: "3.25 MiB",
    tone: "cyan",
    label: (
      <>
        Standalone <code>.deb</code> installer
      </>
    ),
  },
  {
    value: "456 ms",
    tone: "violet",
    label: "8.1 s audio decode on CPU",
  },
  {
    value: "13× faster",
    tone: "",
    label: "Single-pass 4-thread engine",
  },
  {
    value: "0 APIs",
    tone: "",
    label: "100% private & offline",
  },
];

const STEPS = [
  {
    num: "01",
    title: (
      <>
        Press <kbd>F9</kbd> anywhere
      </>
    ),
    desc: "The frosted floating wave pill appears at your chosen screen spot and reacts live to your mic loudness.",
  },
  {
    num: "02",
    title: "Speak English or বাংলা",
    desc: (
      <>
        Flip live anytime with <kbd>F10</kbd>, or switch to Auto mode powered by
        TinyLID.
      </>
    ),
  },
  {
    num: "03",
    title: (
      <>
        Press <kbd>Enter</kbd> or <kbd>F9</kbd>
      </>
    ),
    desc: (
      <>
        Transcribes locally on CPU, copies clean UTF-8 text, sends{" "}
        <kbd>Ctrl</kbd>+<kbd>V</kbd>, and restores your previous clipboard.
      </>
    ),
  },
];

const staggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const fadeUpCard = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: EASE_OUT_EXPO },
  },
};

export default function LandingContent() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <>
      <header className="nav">
        <div className="wrap nav-inner">
          <a className="brand" href="#">
            <span className="brand-logo-sm" aria-hidden="true">
              <WaveformMark size={22} />
            </span>
            <span>Voice Typer</span>
          </a>

          <nav className="nav-links" aria-label="Primary">
            <a className="nav-link" href="#metrics">
              Metrics
            </a>
            <a className="nav-link" href="#app-preview">
              Settings
            </a>
            <a className="nav-link" href="#how-it-works">
              How it works
            </a>
            <a className="nav-link" href="#install">
              Install
            </a>
          </nav>

          <a
            className="gh-nav-btn"
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <GitHubIcon size={16} />
            <span>GitHub</span>
          </a>
        </div>

        <motion.div
          className="scroll-progress"
          style={{ scaleX: smoothProgress }}
          aria-hidden="true"
        />
      </header>

      <HeroSection />

      <main className="wrap">
        <section id="metrics" className="section-metrics">
          <motion.div
            className="stats"
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: "some" }}
          >
            {STATS.map((item) => (
              <motion.div
                key={item.value}
                className="card stat-card"
                variants={fadeUpCard}
                whileHover={{ y: -4 }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
              >
                <div
                  className={`stat-num${item.tone ? ` ${item.tone}` : ""}`}
                >
                  {item.value}
                </div>
                <div className="stat-label">{item.label}</div>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {/* Settings Dashboard Showcase (moved down cleanly below metrics) */}
        <section id="app-preview" className="section">
          <motion.div
            className="sec-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
          >
            <h2>Tailored Aurora Glass control panel</h2>
            <p>
              Pick where your floating pill sits, customize wave themes, manage
              hotwords, and download offline models in one click.
            </p>
          </motion.div>

          <motion.div
            className="dashboard-preview-wrap"
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
          >
            <div className="mock-window">
              <div className="mock-titlebar">
                <span />
                <span style={{ fontWeight: 600 }}>Voice Typer</span>
                <span className="mock-titlebar-controls">—□×</span>
              </div>
              <div className="mock-body">
                <div className="mock-sidebar">
                  <div className="mock-brand">
                    <span
                      className="brand-logo-sm"
                      style={{ width: 26, height: 26, borderRadius: 7 }}
                    >
                      <WaveformMark size={16} />
                    </span>
                    <span>Voice Typer</span>
                  </div>
                  <div className="mock-nav-item active">
                    Pill &amp; Appearance
                  </div>
                  <div className="mock-nav-item">Shortcuts &amp; Behavior</div>
                  <div className="mock-nav-item">Language &amp; Words</div>
                  <div className="mock-nav-item">History</div>
                  <div className="mock-nav-item">Audio &amp; System</div>
                </div>
                <div className="mock-main">
                  <div
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 20,
                      fontWeight: 600,
                    }}
                  >
                    Pill &amp; Appearance
                  </div>
                  <div
                    style={{ fontSize: 12.5, color: "#8f9bb8", marginTop: 4 }}
                  >
                    Choose where the floating recording pill sits and how its
                    wave bars look.
                  </div>
                  <div className="mock-card">
                    <div className="mock-card-head">
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        Floating Pill Position
                      </div>
                      <span className="mock-test-btn">Test Pill</span>
                    </div>
                    <div className="mock-grid">
                      <div className="mock-tile">
                        <div className="mock-pill-mini" />
                        Top Left
                      </div>
                      <div className="mock-tile">
                        <div className="mock-pill-mini" />
                        Top Center
                      </div>
                      <div className="mock-tile active">
                        <div className="mock-pill-mini" />
                        Top Right
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        <section id="how-it-works" className="section">
          <motion.div
            className="sec-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
          >
            <h2>Dictate inside any app in three seconds</h2>
          </motion.div>
          <motion.div
            className="steps"
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: "some" }}
          >
            {STEPS.map((step) => (
              <motion.div
                key={step.num}
                className="card"
                variants={fadeUpCard}
                whileHover={{ y: -4 }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
              >
                <div className="step-num">{step.num}</div>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </section>

        <section id="install" className="section">
          <motion.div
            className="sec-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
          >
            <h2>Up and running in 30 seconds</h2>
            <p>
              Install the tiny <code>.deb</code>, then download English, Bangla,
              Silero VAD, and TinyLID in one click inside{" "}
              <strong>Audio &amp; System</strong>.
            </p>
          </motion.div>
          <InstallSection />
        </section>

        <motion.div
          className="cta-banner"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
        >
          <h2>Speak. Type. Effortlessly.</h2>
          <p>
            Free, open-source, and 100% private. Download the v0.1.0 Linux
            installer right now.
          </p>
          <div className="cta-actions">
            <motion.a
              className="btn btn-download"
              href={DEB_URL}
              whileHover={{ y: -2, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
            >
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
              Star on GitHub
            </motion.a>
          </div>
        </motion.div>

        <footer>
          <div>
            Built by{" "}
            <a
              href="https://github.com/aminur-islam-sojib"
              target="_blank"
              rel="noopener noreferrer"
            >
              Aminur Islam Sojib
            </a>{" "}
            · MIT License
          </div>
          <div>
            Powered by{" "}
            <a
              href="https://github.com/dkaraush/tinyasr"
              target="_blank"
              rel="noopener noreferrer"
            >
              TinyASR
            </a>{" "}
            (Apache 2.0) &amp;{" "}
            <a
              href="https://tauri.app/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Tauri v2
            </a>
          </div>
        </footer>
      </main>
    </>
  );
}
