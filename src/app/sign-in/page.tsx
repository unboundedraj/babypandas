import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/account/auth-card";
import { SignInForm } from "@/components/account/sign-in-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to keep your babypandas stats on every device. Optional: guests can play every game.",
};

export default function SignInPage() {
  return (
    <AuthCard title="Keep your stats" lead="Optional. Sign in to save your wins, losses and past games on every device.">
      <Suspense fallback={<div className="h-80" aria-busy="true" />}>
        <SignInForm />
      </Suspense>
    </AuthCard>
  );
}
