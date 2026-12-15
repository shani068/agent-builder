import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SignOutButton } from "../sign-in/_components/sign-out-button";

type UserButtonProps = {
  user: { name: string; email: string; image?: string | null };
};

export function UserButton({ user }: UserButtonProps) {
  const name = user.name.trim() || user.email;

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Account for ${name}`}
        className="flex min-w-0 items-center gap-2 rounded-full p-1 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted md:flex-1 md:pr-2"
      >
        <Avatar>
          {user.image && <AvatarImage src={user.image} alt="" />}
          <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
        </Avatar>
        <span className="hidden flex-1 truncate text-left md:block">{name}</span>
        <HugeiconsIcon
          icon={UnfoldMoreIcon}
          aria-hidden="true"
          className="hidden size-4 shrink-0 text-muted-foreground md:block"
        />
      </PopoverTrigger>
      <PopoverContent align="start" side="top" sideOffset={8} className="w-64">
        <PopoverHeader className="wrap-anywhere">
          <PopoverTitle>{name}</PopoverTitle>
          <PopoverDescription>{user.email}</PopoverDescription>
        </PopoverHeader>
        <SignOutButton />
      </PopoverContent>
    </Popover>
  );
}
