"use client";
import { useEffect } from "react";
export default function PressFeedback() {
  useEffect(() => {
    function show(e: PointerEvent) {
      if (
        !e.isPrimary ||
        e.button !== 0 ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      const button =
        e.target instanceof Element && e.target.closest("button:enabled");
      if (!button) return;
      const pulse = document.createElement("span");
      pulse.className = "pressPulse";
      pulse.setAttribute("aria-hidden", "true");
      pulse.style.left = e.clientX + "px";
      pulse.style.top = e.clientY + "px";
      document.body.append(pulse);
      window.setTimeout(() => pulse.remove(), 420);
    }
    document.addEventListener("pointerdown", show, { passive: true });
    return () => document.removeEventListener("pointerdown", show);
  }, []);
  return null;
}
