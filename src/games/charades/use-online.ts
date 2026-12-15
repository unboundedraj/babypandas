"use client";

import { useEffect, useState } from "react";
import { getRelayStatus } from "@/lib/rooms/relay";

/** Whether online charades is open this month (false once the free video relay budget is used up). */
export function useCharadesOnline() {
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    void getRelayStatus(abort.signal).then((s) => !abort.signal.aborted && setOnline(s.online));
    return () => abort.abort();
  }, []);
  return online;
}
