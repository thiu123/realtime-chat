import { MessageSquare } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  /** Form đăng nhập / đăng ký. */
  children: ReactNode;
  /** Dòng chuyển qua trang còn lại, nằm dưới thẻ form: câu hỏi + link. */
  footer: { text: string; linkLabel: string; href: string };
}

/**
 * Khung dùng chung cho trang đăng nhập và đăng ký: thanh mực giống thanh trên
 * cùng của app, bên dưới là một thẻ form đặt giữa nền giấy.
 */
export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="flex h-12 shrink-0 items-center bg-board px-4 text-board-type">
        <div className="flex items-center gap-2">
          <MessageSquare aria-hidden="true" className="size-5" strokeWidth={1.75} />
          <span className="font-display text-lg font-semibold tracking-[var(--tracking-display)]">
            NexusChat
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-12">
        <div className="w-full max-w-sm">
          <div className="rounded-card border border-rule bg-cotton p-6 sm:p-8">
            <h1 className="font-display text-2xl font-semibold tracking-[var(--tracking-display)]">
              {title}
            </h1>
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>

          <p className="mt-5 text-center text-sm text-muted">
            {footer.text}{" "}
            <Link
              href={footer.href}
              className="font-medium text-ink underline underline-offset-4 decoration-rule-2 hover:decoration-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {footer.linkLabel}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
