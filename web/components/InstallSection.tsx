"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const COMMANDS = [
  {
    id: "install",
    label: "1. Install package (Debian / Ubuntu)",
    cmd: "sudo apt install ./Voice.Typer_0.1.0_amd64.deb",
  },
  {
    id: "wayland",
    label: "2. Enable Wayland paste & Enter-to-stop (once)",
    cmd: "sudo apt install -y wl-clipboard ydotool && sudo usermod -aG input $USER",
  },
];

export default function InstallSection() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS previews
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === id ? null : current));
    }, 1500);
  };

  return (
    <motion.div
      className="install-box"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
    >
      {COMMANDS.map((item) => {
        const isCopied = copiedId === item.id;
        return (
          <div key={item.id} className="install-step">
            <div className="install-label">{item.label}</div>
            <div className="code-line">
              <code>{item.cmd}</code>
              <motion.button
                type="button"
                className="copy-btn"
                onClick={() => handleCopy(item.id, item.cmd)}
                whileTap={{ scale: 0.94 }}
              >
                <AnimatePresence mode="wait">
                  <motion.span
                    key={isCopied ? "copied" : "copy"}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                    style={{ display: "inline-block" }}
                  >
                    {isCopied ? "Copied!" : "Copy"}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        );
      })}
    </motion.div>
  );
}
