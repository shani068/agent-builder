import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { signIn } from "@/modules/auth/actions";

import { GithubSignInButton } from "./github-sign-in-button";

/**
 * A small agent graph (you → agent → tools) that doubles as the product mark.
 */
function AgentGraph() {
  return (
    <svg
      viewBox="0 0 220 64"
      aria-hidden="true"
      className="h-14 w-auto text-muted-foreground"
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5">
        <path d="M30 32 H82" strokeDasharray="3 4" />
        <path d="M138 32 C160 32 162 14 186 14" />
        <path d="M138 32 C160 32 162 50 186 50" />
      </g>

      {/* You */}
      <circle cx="22" cy="32" r="8" className="fill-background" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="22" cy="32" r="3" fill="currentColor" />

      {/* Agent */}
      <rect x="82" y="16" width="56" height="32" rx="10" className="fill-primary" />
      <circle cx="101" cy="32" r="3" className="fill-primary-foreground" />
      <circle cx="119" cy="32" r="3" className="fill-primary-foreground" />

      {/* Tools */}
      <rect x="186" y="6" width="16" height="16" rx="4" className="fill-background" stroke="currentColor" strokeWidth="1.5" />
      <rect x="186" y="42" width="16" height="16" rx="4" className="fill-background" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function SignInCard() {
  return (
    <Card className="w-full max-w-sm gap-8 py-8 shadow-xl shadow-foreground/5 [--card-spacing:--spacing(8)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-500">
      <CardHeader className="justify-items-center gap-5 text-center">
        <AgentGraph />
        <div className="grid gap-2">
          <CardTitle className="text-2xl font-semibold tracking-tight">
            Sign in to Agent Builder
          </CardTitle>
          <CardDescription className="text-balance">
            Design, test and run AI agents. Your GitHub account is all you need to get started.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <form action={signIn}>
          <GithubSignInButton />
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t">
        <p className="text-center text-xs text-pretty text-muted-foreground">
          Signing in shares your GitHub profile and email and grants repository access,
          including read and write access to private repositories. The built-in GitHub tools only read data.
        </p>
      </CardFooter>
    </Card>
  );
}
