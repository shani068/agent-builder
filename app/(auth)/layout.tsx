import { ModeToggle } from "@/components/ui/modal-toggle";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative isolate flex min-h-svh flex-1 items-center justify-center overflow-hidden bg-muted/40 px-4 py-16">
      {/* Dot grid, like an agent canvas, fading out toward the edges. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[22px_22px] mask-[radial-gradient(ellipse_at_center,black_30%,transparent_75%)] dark:bg-[radial-gradient(oklch(1_0_0/12%)_1px,transparent_1px)]"
      />
      <ModeToggle className="absolute top-4 right-4" />
      {children}
    </main>
  );
}
