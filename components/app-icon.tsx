"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import { iconColors, iconMap } from "@/lib/icon-map";

export function AppIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const key = (Object.hasOwn(iconMap, name) ? name : "bot") as keyof typeof iconMap;
  const icon = iconMap[key];
  const color = iconColors[key];

  return (
    <HugeiconsIcon
      icon={icon}
      strokeWidth={2}
      className={cn("size-5 shrink-0", color, className)}
    />
  );
}
