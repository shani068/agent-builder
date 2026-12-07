"use client";

import { useId } from "react";
import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

export function ModeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const maskId = useId();

  function toggleTheme(event: React.MouseEvent<HTMLButtonElement>) {
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!document.startViewTransition || reduceMotion) {
      setTheme(nextTheme);
      return;
    }

    // Reveal the new theme as a circle growing out of the button.
    const { left, top, width, height } =
      event.currentTarget.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    );

    const transition = document.startViewTransition(() => {
      flushSync(() => setTheme(nextTheme));
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 600,
          easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle dark mode"
      className={cn(
        "group relative inline-flex size-9 items-center justify-center rounded-full",
        "border border-border bg-background text-amber-500 shadow-xs",
        "transition-transform duration-200 hover:bg-accent active:scale-90",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "dark:text-indigo-200",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        {/* A dark circle slides over the sun to carve out the crescent moon. */}
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          <circle
            cx="17"
            cy="7"
            r="7"
            fill="black"
            className="translate-x-2.5 -translate-y-2.5 dark:translate-0"
          />
        </mask>

        <circle
          cx="12"
          cy="12"
          r="5"
          fill="currentColor"
          mask={`url(#${maskId})`}
          className="origin-center transform-fill dark:scale-[1.6]"
        />

        <g
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="origin-center transform-fill dark:scale-0 dark:rotate-90"
        >
          <path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2" />
          <path d="M4.6 4.6l1.4 1.4M18 18l1.4 1.4M4.6 19.4L6 18M18 6l1.4-1.4" />
        </g>
      </svg>
    </button>
  );
}
