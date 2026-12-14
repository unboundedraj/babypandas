"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, LogIn, LogOut, UserRound, UserRoundPen } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { displayName, signOut, useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { useAuthStatus } from "./auth-status-provider";

export function AccountMenu() {
  const { enabled } = useAuthStatus();
  return enabled ? <SignedInOrOut /> : null;
}

function SignedInOrOut() {
  const router = useRouter();
  const { data, isPending } = useSession();

  if (isPending) return <span aria-hidden="true" className="ml-1 size-10 animate-pulse rounded-full bg-muted" />;

  if (!data?.user) {
    return (
      <Link
        href="/sign-in"
        className={cn(buttonVariants({ variant: "outline" }), "ml-1 size-11 px-0 sm:h-10 sm:w-auto sm:px-4")}
        aria-label="Sign in"
      >
        <LogIn aria-hidden="true" />
        <span className="hidden sm:inline">Sign In</span>
      </Link>
    );
  }

  const user = data.user;
  const name = displayName(user);

  async function handleSignOut() {
    await signOut();
    router.refresh();
    toast.success("Signed out. You can keep playing as a guest.");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-lg" className="ml-1" aria-label={`Account: ${name}`}>
            <span className="flex size-9 items-center justify-center rounded-full bg-primary font-heading text-base font-black text-primary-foreground uppercase shadow-puffy">
              {name.charAt(0)}
            </span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">
            {user.username ? `@${name}` : name}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {!user.username && (
          <DropdownMenuItem className="min-h-11" render={<Link href="/welcome" />}>
            <UserRoundPen aria-hidden="true" />
            Choose a Username
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="min-h-11" render={<Link href="/me" />}>
          <BarChart3 aria-hidden="true" />
          Your Stats
        </DropdownMenuItem>
        {user.username && (
          <DropdownMenuItem className="min-h-11" render={<Link href="/welcome?edit=1" />}>
            <UserRound aria-hidden="true" />
            Change Username
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-11" onClick={handleSignOut}>
          <LogOut aria-hidden="true" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
