"use client";

import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">An unexpected error occurred. Please try again. If the problem continues, check the server configuration.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
