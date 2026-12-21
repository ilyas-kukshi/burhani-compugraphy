import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { PayTabs } from "@bc/ui";
import "@bc/ui/tokens.css";
import type { DesktopBridge } from "../bridge";

/**
 * The payment window's strip (spec 0016): a tab per applicant and what to do in the chosen one. The portal
 * page for the chosen tab fills the window below it; the strip reports its height so the page fits.
 */
declare global {
  interface Window {
    desktop: DesktopBridge;
  }
}

const portal = window.desktop.portal;

function Strip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const report = () => portal.payStripHeight(Math.ceil(el.getBoundingClientRect().height));
    const observer = new ResizeObserver(report);
    observer.observe(el);
    report();
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref}>
      <PayTabs portal={portal} />
    </div>
  );
}

document.body.style.margin = "0";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Strip />
  </StrictMode>,
);
