import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface TextFieldProps
  extends Omit<React.ComponentProps<typeof Input>, "id"> {
  id: string;
  label: string;
  /** Nút phụ nằm bên trong ô nhập, ví dụ nút hiện/ẩn mật khẩu. */
  trailing?: ReactNode;
}

/** Một ô nhập liệu của form đăng nhập / đăng ký: nhãn phía trên, input bên dưới. */
export function TextField({
  id,
  label,
  trailing,
  className,
  ...inputProps
}: TextFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-ink">
        {label}
      </Label>

      <div className="relative">
        <Input
          id={id}
          className={cn("h-10", trailing && "pr-10", className)}
          {...inputProps}
        />
        {trailing}
      </div>
    </div>
  );
}
