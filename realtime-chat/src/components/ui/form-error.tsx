interface FormErrorProps {
  /** Không có lỗi thì truyền chuỗi rỗng, component tự ẩn. */
  message?: string;
}

/** Khung báo lỗi của form (đăng nhập, đăng ký, đặt trạng thái...). */
export function FormError({ message }: FormErrorProps) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="rounded-input border border-error/30 bg-error/10 px-3 py-2.5 text-sm text-error"
    >
      {message}
    </div>
  );
}
