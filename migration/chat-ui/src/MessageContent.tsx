import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Components } from "react-markdown";
import { CodeCopyButton } from "./CodeCopyButton";
import { extractNodeText } from "./extractNodeText";

/** GFM 표·취소선 등 허용 */
const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
};

function createMdComponents(onCopy?: (msg: string) => void): Components {
  return {
    pre({ children }) {
      const codeText = extractNodeText(children).replace(/\n$/, "");
      return (
        <div className="md-pre-wrap">
          {onCopy && codeText ? (
            <CodeCopyButton
              text={codeText}
              onCopied={onCopy}
              variant="block"
            />
          ) : null}
          <pre className="md-pre">{children}</pre>
        </div>
      );
    },
    code({ className, children, ...props }) {
      const inline = (props as { inline?: boolean }).inline;
      const codeText = extractNodeText(children);
      if (inline) {
        return (
          <span className="md-inline-code-wrap">
            <code className="md-code-inline" {...props}>
              {children}
            </code>
            {onCopy && codeText ? (
              <CodeCopyButton
                text={codeText}
                onCopied={onCopy}
                variant="inline"
              />
            ) : null}
          </span>
        );
      }
      return (
        <code
          className={className ? `md-code-block ${className}` : "md-code-block"}
        >
          {children}
        </code>
      );
    },
    table({ children }) {
      return (
        <div className="md-table-wrap">
          <table>{children}</table>
        </div>
      );
    },
    a({ href, children }) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
  };
}

type MessageContentProps = {
  content: string;
  mode: "plain" | "markdown";
  onCopy?: (message: string) => void;
};

export function MessageContent({ content, mode, onCopy }: MessageContentProps) {
  const mdComponents = useMemo(() => createMdComponents(onCopy), [onCopy]);

  if (mode === "plain" || !content.trim()) {
    return <div className="msg-plain">{content}</div>;
  }

  return (
    <div className="md-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, { schema: sanitizeSchema }]]}
        components={mdComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
