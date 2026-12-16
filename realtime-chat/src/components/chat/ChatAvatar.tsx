import { cn } from "@/lib/utils";

interface ChatAvatarProps {
  /** Ảnh base64 hoặc URL. Không có thì hiện chữ cái đầu của tên. */
  src?: string;
  alt: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  /** true = đang online, false = offline, bỏ trống = không vẽ chỉ báo. */
  online?: boolean;
  /** Màu nền phía sau avatar, để viền của chỉ báo khớp với nền. */
  surface?: "board" | "paper" | "cotton";
  className?: string;
}

const SIZE_CLASSES = {
  xs: "size-5 rounded-[5px] text-xs",
  sm: "size-7 rounded-md text-sm",
  md: "size-9 rounded-card text-md",
  lg: "size-10 rounded-card text-md",
  xl: "size-28 rounded-xl text-3xl",
};

const DOT_CLASSES = {
  xs: "size-2.5 -right-0.5 -bottom-0.5 border-[1.5px]",
  sm: "size-3 -right-0.5 -bottom-0.5 border-2",
  md: "size-3 -right-0.5 -bottom-0.5 border-2",
  lg: "size-3 -right-0.5 -bottom-0.5 border-2",
  xl: "size-4 right-0 bottom-0 border-[3px]",
};

/** Viền cùng màu nền để chấm trông như được khoét ra khỏi avatar; vòng rỗng của offline tô nền và vẽ viền xám. */
const SURFACE_CLASSES = {
  board: { cut: "border-board", empty: "bg-board ring-board-muted" },
  paper: { cut: "border-paper", empty: "bg-paper ring-muted" },
  cotton: { cut: "border-cotton", empty: "bg-cotton ring-muted" },
};

/** Mỗi người một màu nền cố định, tính từ tên, để nhận ra nhanh trong danh sách. */
const TINTS = [
  "bg-avatar-1",
  "bg-avatar-2",
  "bg-avatar-3",
  "bg-avatar-4",
  "bg-avatar-5",
];

function tintFor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;

  return TINTS[hash % TINTS.length];
}

/**
 * Ảnh đại diện hình vuông bo góc, giống Slack, kèm chỉ báo online:
 * chấm xanh đặc là đang online, vòng rỗng là offline.
 */
export function ChatAvatar({
  src,
  alt,
  size = "md",
  online,
  surface = "paper",
  className,
}: ChatAvatarProps) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh là chuỗi base64 nên next/image không tối ưu được
        <img
          src={src}
          alt={alt}
          className={cn("object-cover", SIZE_CLASSES[size])}
        />
      ) : (
        <span
          aria-hidden={alt ? undefined : true}
          className={cn(
            "flex items-center justify-center font-semibold text-ink",
            SIZE_CLASSES[size],
            tintFor(alt),
          )}
        >
          {alt.charAt(0).toUpperCase()}
        </span>
      )}

      {online !== undefined && (
        <span
          role="img"
          aria-label={online ? "Online" : "Offline"}
          className={cn(
            "absolute rounded-full",
            DOT_CLASSES[size],
            SURFACE_CLASSES[surface].cut,
            online
              ? "bg-online"
              : cn("ring-[1.5px] ring-inset", SURFACE_CLASSES[surface].empty),
          )}
        />
      )}
    </span>
  );
}
