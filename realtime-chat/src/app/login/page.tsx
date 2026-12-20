"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AuthLayout } from "@/components/auth/AuthLayout";
import { FormError } from "@/components/ui/form-error";
import { PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { TextField } from "@/components/auth/TextField";
import { useRedirectIfAuthenticated } from "@/hooks/useRequireAuth";
import { getErrorMessage } from "@/lib/errors";
import { login } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // Đăng nhập rồi thì vào thẳng màn hình chat.
  useRedirectIfAuthenticated();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const data = await login({ email, password });
      setAuth(data.user, data.access_token, data.refresh_token);
      router.replace("/");
    } catch (caught) {
      setError(getErrorMessage(caught, "Đăng nhập thất bại. Thử lại nhé!"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to NexusChat"
      subtitle="Use the email and password you signed up with."
      footer={{
        text: "New here?",
        linkLabel: "Create an account",
        href: "/signup",
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormError message={error} />

        <TextField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="name@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isLoading}
          required
        />

        <PasswordField
          id="password"
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          disabled={isLoading}
        />

        <SubmitButton isLoading={isLoading} loadingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
