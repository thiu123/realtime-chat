"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AuthLayout } from "@/components/auth/AuthLayout";
import { FormError } from "@/components/ui/form-error";
import { PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { TermsCheckbox } from "@/components/auth/TermsCheckbox";
import { TextField } from "@/components/auth/TextField";
import { useRedirectIfAuthenticated } from "@/hooks/useRequireAuth";
import { getErrorMessage } from "@/lib/errors";
import { signup } from "@/services/auth.service";

/** Backend đang yêu cầu mật khẩu tối thiểu 6 ký tự (CreateUserDto). */
const MIN_PASSWORD_LENGTH = 6;

export default function SignupPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useRedirectIfAuthenticated();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Mật khẩu nhập lại không khớp");
      return;
    }

    if (!agreeToTerms) {
      setError("Bạn cần đồng ý với điều khoản trước khi tạo tài khoản");
      return;
    }

    setIsLoading(true);
    try {
      await signup({ name, email, password });
      // Đăng ký xong quay về trang đăng nhập để vào bằng tài khoản vừa tạo.
      router.replace("/login");
    } catch (caught) {
      setError(getErrorMessage(caught, "Đăng ký thất bại. Thử lại nhé!"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="It takes a minute. You'll sign in right after."
      footer={{
        text: "Already have an account?",
        linkLabel: "Sign in",
        href: "/login",
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormError message={error} />

        <TextField
          id="name"
          label="Full name"
          type="text"
          autoComplete="name"
          autoFocus
          placeholder="Your name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={isLoading}
          required
        />

        <TextField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="name@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isLoading}
          required
        />

        <PasswordField
          id="password"
          label="Password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          disabled={isLoading}
          minLength={MIN_PASSWORD_LENGTH}
        />

        <PasswordField
          id="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          disabled={isLoading}
          minLength={MIN_PASSWORD_LENGTH}
        />

        <TermsCheckbox
          checked={agreeToTerms}
          onChange={setAgreeToTerms}
          disabled={isLoading}
        />

        <SubmitButton isLoading={isLoading} loadingLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
