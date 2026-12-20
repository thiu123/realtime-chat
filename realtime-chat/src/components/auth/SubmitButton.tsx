import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

interface SubmitButtonProps {
  isLoading: boolean;
  loadingLabel: string;
  children: ReactNode;
}

export function SubmitButton({
  isLoading,
  loadingLabel,
  children,
}: SubmitButtonProps) {
  return (
    <Button type="submit" size="lg" disabled={isLoading} className="w-full">
      {isLoading ? (
        <>
          <Loader2 aria-hidden="true" className="motion-safe:animate-spin" />
          {loadingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
