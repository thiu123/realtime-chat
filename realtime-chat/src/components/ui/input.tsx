import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-input border border-rule-2 bg-cotton px-3 py-1 text-base text-ink transition-[border-color] duration-[var(--dur-micro)] placeholder:text-muted file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 md:text-sm",
        "focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus",
        "aria-invalid:border-error",
        className
      )}
      {...props}
    />
  )
}

export { Input }
