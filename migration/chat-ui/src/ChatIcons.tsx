/**
 * Lucide Icons (https://lucide.dev) — MIT, React 트리셰이킹
 */
import {
  Bookmark,
  Bot,
  ChevronDown,
  Copy,
  Download,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Plus,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Users,
  X,
  type LucideProps,
} from "lucide-react";

export type IconProps = {
  size?: number;
  className?: string;
  filled?: boolean;
};

function props({ size = 20, className, filled = false }: IconProps): LucideProps {
  return {
    size,
    className,
    strokeWidth: filled ? 1.5 : 2,
    fill: filled ? "currentColor" : "none",
    "aria-hidden": true,
  };
}

export function IconSend(p: IconProps) {
  return <Send {...props(p)} />;
}

export function IconStop(p: IconProps) {
  return <Square {...props(p)} fill="currentColor" strokeWidth={0} />;
}

export function IconCopy(p: IconProps) {
  return <Copy {...props(p)} />;
}

function thumbProps({ size = 20, className, filled = false }: IconProps): LucideProps {
  return {
    size,
    className,
    strokeWidth: filled ? 1.5 : 2,
    fill: filled ? "currentColor" : "none",
    "aria-hidden": true,
  };
}

export function IconThumbUp(p: IconProps) {
  return <ThumbsUp {...thumbProps(p)} />;
}

export function IconThumbDown(p: IconProps) {
  return <ThumbsDown {...thumbProps(p)} />;
}

export function IconPlus(p: IconProps) {
  return <Plus {...props(p)} />;
}

export function IconDownload(p: IconProps) {
  return <Download {...props(p)} />;
}

export function IconClose(p: IconProps) {
  return <X {...props(p)} />;
}

export function IconMaximize(p: IconProps) {
  return <Maximize2 {...props(p)} />;
}

export function IconMinimize(p: IconProps) {
  return <Minimize2 {...props(p)} />;
}

export function IconChevronDown(p: IconProps) {
  return <ChevronDown {...props(p)} />;
}

export function IconBot(p: IconProps) {
  return <Bot {...props(p)} />;
}

export function IconMessageSquareText(p: IconProps) {
  return <MessageSquareText {...props(p)} />;
}

export function IconUsers(p: IconProps) {
  return <Users {...props(p)} />;
}

export function IconBookmark(p: IconProps) {
  return <Bookmark {...props(p)} />;
}
