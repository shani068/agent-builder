import Link from "next/link";

export function Logo({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-lg font-heading font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span
        aria-hidden="true"
        className="flex h-5 w-9 items-center justify-center gap-2 rounded-md bg-primary"
      >
        <span className="size-1 rounded-full bg-primary-foreground" />
        <span className="size-1 rounded-full bg-primary-foreground" />
      </span>
      Agent Builder
    </Link>
  );
}
