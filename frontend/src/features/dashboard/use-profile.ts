import { useState, useEffect } from "react";
import { AuthError } from "@/services/auth";
export function useProfile<T extends object>(
  read: () => Promise<T>,
  edit: boolean,
) {
  const [result, setResult] = useState<T | "missingProfile" | "UNAVAILABLE">();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let canceled = false;
    read().then(
      (profile) => {
        if (!canceled) setResult(profile);
      },
      (error) => {
        if (!canceled)
          setResult(
            error instanceof AuthError && error.status === 404
              ? "missingProfile"
              : "UNAVAILABLE",
          );
      },
    );
    return () => {
      canceled = true;
    };
  }, [read, attempt]);
  useEffect(() => {
    if (typeof result === "object" && !edit)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [result, edit]);
  return {
    result,
    retry: () => {
      setResult(undefined);
      retry((n) => n + 1);
    },
  };
}
