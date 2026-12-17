import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  HUD_PHONE_SCRUBBER_HEIGHT,
  hudPhonePreviewGeometry,
  hudPreviewGeometry,
} from "../lib/hudLayout";

/** How long to look for the HUD editor's panel after editing starts. */
const FIND_PANEL_MS = 3000;

/** Keep the canvas and HUD in gameplay coordinates, scaling only their preview. */
export function HudPreviewViewport({
  editing,
  phone = false,
  footer,
  children,
}: {
  editing: boolean;
  /** The panel is a sheet over the bottom of the screen, not a column beside the stage. */
  phone?: boolean;
  /** Fills the strip left under the scaled stage while editing. */
  footer?: ReactNode;
  children: (previewScale: number) => ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  /** How much of the viewport the phone's panel sheet covers, from the bottom. */
  const [sheet, setSheet] = useState(0);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!editing || !viewport) return;
    const measure = () => {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      setSize((prev) => prev.width === width && prev.height === height ? prev : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [editing]);

  // The sheet is the HUD editor's own panel, mounted beside this view, and
  // its height follows its content.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!editing || !phone || !viewport) {
      setSheet(0);
      return;
    }
    let panel: HTMLElement | null = null;
    let raf = 0;
    const measure = () => {
      if (!panel) return;
      // offsetHeight, not the box on screen: the panel slides in with a transform.
      const belowViewport = Math.max(0, window.innerHeight - viewport.getBoundingClientRect().bottom);
      const cover = Math.max(0, panel.offsetHeight - belowViewport);
      setSheet((prev) => (Math.abs(prev - cover) < 1 ? prev : cover));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    const started = performance.now();
    const find = () => {
      panel = document.querySelector<HTMLElement>(".hud-editor-panel");
      if (panel) {
        observer.observe(panel);
        measure();
      } else if (performance.now() - started < FIND_PANEL_MS) {
        raf = requestAnimationFrame(find);
      }
    };
    find();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [editing, phone]);

  const preview = editing && size.width > 0 && size.height > 0
    ? phone
      ? hudPhonePreviewGeometry(size.width, size.height, sheet)
      : hudPreviewGeometry(size.width, size.height)
    : null;

  return (
    <div ref={viewportRef} className={`relative min-h-0 flex-1 ${editing ? "overflow-hidden" : ""}`}>
      <div
        data-hud-stage
        className="absolute left-0 top-0 h-full w-full origin-top-left"
        style={preview ? {
          width: preview.width,
          height: preview.height,
          left: preview.left,
          top: preview.top,
          transform: `scale(${preview.scale})`,
        } : undefined}
      >
        {children(preview?.scale ?? 1)}
      </div>
      {preview && footer && (
        <div
          className={phone ? "absolute inset-x-0" : "absolute bottom-0 right-0"}
          style={
            phone
              ? { top: preview.height * preview.scale, height: HUD_PHONE_SCRUBBER_HEIGHT }
              : { height: preview.top, left: preview.left }
          }
        >
          {footer}
        </div>
      )}
    </div>
  );
}
