"use client";

import { Checkbox } from "@/components/ui/checkbox";

interface TermsCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** Ô tích "đồng ý điều khoản" ở trang đăng ký. */
export function TermsCheckbox({ checked, onChange, disabled }: TermsCheckboxProps) {
  return (
    <div className="flex items-start gap-2.5">
      <Checkbox
        id="terms"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
        className="mt-0.5 border-rule-2 bg-cotton"
      />

      <label htmlFor="terms" className="cursor-pointer text-sm leading-snug text-muted">
        I agree to the Terms of Service and Privacy Policy.
      </label>
    </div>
  );
}
