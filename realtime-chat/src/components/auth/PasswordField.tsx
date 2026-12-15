"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { TextField } from "./TextField";

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  minLength?: number;
  /** "current-password" khi đăng nhập, "new-password" khi tạo mật khẩu. */
  autoComplete: "current-password" | "new-password";
}

/** Ô nhập mật khẩu, kèm nút con mắt để xem mật khẩu vừa gõ. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  disabled,
  minLength,
  autoComplete,
}: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeOff : Eye;

  return (
    <TextField
      id={id}
      label={label}
      type={isVisible ? "text" : "password"}
      autoComplete={autoComplete}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      minLength={minLength}
      required
      trailing={
        <button
          type="button"
          onClick={() => setIsVisible((previous) => !previous)}
          aria-label={isVisible ? "Hide password" : "Show password"}
          aria-pressed={isVisible}
          className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-input text-muted transition-colors duration-[var(--dur-micro)] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
        >
          <Icon aria-hidden="true" className="size-4" />
        </button>
      }
    />
  );
}
