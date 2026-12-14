"use client";

import { createContext, useContext } from "react";

export interface AuthStatus {
  enabled: boolean;
  google: boolean;
}

const AuthStatusContext = createContext<AuthStatus>({ enabled: false, google: false });

export function AuthStatusProvider({ value, children }: { value: AuthStatus; children: React.ReactNode }) {
  return <AuthStatusContext.Provider value={value}>{children}</AuthStatusContext.Provider>;
}

/** Whether this deployment has sign-in (and Google) set up. */
export const useAuthStatus = () => useContext(AuthStatusContext);
