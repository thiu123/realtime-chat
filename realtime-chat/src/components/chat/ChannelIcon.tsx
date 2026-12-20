import { Hash, Lock } from "lucide-react";

export function ChannelIcon({
  isPrivate,
  className,
}: {
  isPrivate: boolean;
  className?: string;
}) {
  const Icon = isPrivate ? Lock : Hash;

  return (
    <Icon
      role="img"
      aria-label={isPrivate ? "Private channel" : "Channel"}
      className={className}
    />
  );
}
