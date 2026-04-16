// content.js
//
// Detects when ChatGPT starts and stops generating.
// When it transitions from generating -> done and the page is hidden,
// it plays a ding and tells background.js to show a notification.

(function () {
  const runtimeApi = typeof browser !== "undefined" ? browser : chrome;

  // Some UI labels that commonly exist on ChatGPT during generation.
  // If these change, update these selectors.
  const GENERATING_BUTTON_SELECTORS = [
    'button[aria-label="Stop generating"]',
    'button[aria-label="Stop streaming"]',
    'button:has(svg[aria-label="Stop"])'
  ];

  // Fallback heuristics: on many builds, the "Stop generating" button exists only while generating.
  function isGenerating() {
    for (const sel of GENERATING_BUTTON_SELECTORS) {
      try {
        if (document.querySelector(sel)) return true;
      } catch {
        // :has may not be supported in some contexts, ignore.
      }
    }

    // Extra fallback: look for a visible "Stop generating" text anywhere on a button
    const buttons = Array.from(document.querySelectorAll("button"));
    for (const b of buttons) {
      const t = (b.textContent || "").trim().toLowerCase();
      if (t === "stop generating" || t === "stop streaming") return true;
    }

    return false;
  }

  // Play a small "ding" using WebAudio (no file needed).
  function ding() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();

      const o = ctx.createOscillator();
      const g = ctx.createGain();

      o.type = "sine";
      o.frequency.value = 880; // A5-ish

      const now = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.20, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

      o.connect(g);
      g.connect(ctx.destination);

      o.start(now);
      o.stop(now + 0.40);

      o.onended = () => {
        try { ctx.close(); } catch {}
      };
    } catch {
      // ignore
    }
  }

  let lastGenerating = false;
  let lastDoneAt = 0;

  function maybeNotifyDone() {
    const generatingNow = isGenerating();

    // Transition: generating -> done
    if (lastGenerating && !generatingNow) {
      const t = Date.now();

      // Debounce: avoid double-firing if the DOM flips quickly
      if (t - lastDoneAt > 1200) {
        lastDoneAt = t;

        // Only alert when you are not viewing this page
        if (document.hidden) {
          ding();
          try {
            const result = runtimeApi.runtime.sendMessage({ type: "CHATGPT_DONE" });
            if (result && typeof result.catch === "function") {
              result.catch(() => {});
            }
          } catch {
            // ignore
          }
        }
      }
    }

    lastGenerating = generatingNow;
  }

  // MutationObserver to detect UI changes quickly
  const mo = new MutationObserver(() => {
    maybeNotifyDone();
  });

  function start() {
    lastGenerating = isGenerating();

    mo.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true
    });

    // Also poll lightly in case mutations are missed
    setInterval(maybeNotifyDone, 1000);

    // When tab visibility changes, update baseline state
    document.addEventListener("visibilitychange", () => {
      lastGenerating = isGenerating();
    });
  }

  // Wait a bit for the app shell to render
  if (document.readyState === "complete" || document.readyState === "interactive") {
    start();
  } else {
    window.addEventListener("DOMContentLoaded", start, { once: true });
  }
})();
