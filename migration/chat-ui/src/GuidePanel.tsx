import {
  cloneElement,
  Fragment,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Components } from "react-markdown";
import guideMarkdown from "../../GUIDE.md?raw";
import { IconCopy } from "./ChatIcons";
import { copyTextToClipboard } from "./copyToClipboard";
import { extractNodeText } from "./extractNodeText";

const sanitizeSchema = {
  ...defaultSchema,
  clobber: [],
  clobberPrefix: "",
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "br",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "id"],
    h1: [...(defaultSchema.attributes?.h1 ?? []), "id"],
    h2: [...(defaultSchema.attributes?.h2 ?? []), "id"],
    h3: [...(defaultSchema.attributes?.h3 ?? []), "id"],
    code: [...(defaultSchema.attributes?.code ?? []), "className"],
    pre: [...(defaultSchema.attributes?.pre ?? []), "className"],
  },
};

const FOLD_TITLE = "시스템 기본 정보";

/** rehype가 raw HTML `<br>`를 버리므로, 파싱 전에 토큰으로 치환한다. */
const GUIDE_BR_TOKEN = "%%GUIDE_BR%%";

/**
 * `**프롬프트 예시**` / `**결과물 예시**` 바로 아래 코드펜스에
 * prompt·result 언어 태그를 붙인다. GUIDE.md 에 ``` 만 써도 양식이 적용된다.
 */
function tagGuideExampleFences(source: string): string {
  const lines = source.split("\n");
  const output: string[] = [];
  let pending: "prompt" | "result" | null = null;

  for (const line of lines) {
    if (pending) {
      const fence = /^((?:\s*>)?\s*)```([a-zA-Z0-9_-]*)\s*$/.exec(line);
      if (fence) {
        const prefix = fence[1];
        const lang = fence[2];
        output.push(lang ? line : `${prefix}\`\`\`${pending}`);
        pending = null;
        continue;
      }
      if (/^\s*(#{1,4}\s|---\s*$)/.test(line)) {
        pending = null;
      }
    }
    output.push(line);
    const label = line.replace(/^\s*>?\s*/, "");
    if (/\*\*결과물 예시\*\*|최종 결과물/.test(label)) {
      pending = "result";
    } else if (/\*\*프롬프트 예시\*\*|\*\*프롬프트\*\*/.test(label)) {
      pending = "prompt";
    }
  }
  return output.join("\n");
}

function preprocessGuideMarkdown(source: string): string {
  return tagGuideExampleFences(source).replace(/<br\s*\/?>/gi, GUIDE_BR_TOKEN);
}

function withGuideBreaks(node: ReactNode): ReactNode {
  if (node == null || typeof node === "boolean") {
    return node;
  }
  if (typeof node === "number") {
    return node;
  }
  if (typeof node === "string") {
    if (!node.includes(GUIDE_BR_TOKEN)) {
      return node;
    }
    const parts = node.split(GUIDE_BR_TOKEN);
    return parts.map((part, index) => (
      <Fragment key={`br-${index}`}>
        {index > 0 ? <br /> : null}
        {part}
      </Fragment>
    ));
  }
  if (Array.isArray(node)) {
    return node.map((child, index) => (
      <Fragment key={index}>{withGuideBreaks(child)}</Fragment>
    ));
  }
  if (isValidElement(node)) {
    const children = (node.props as { children?: ReactNode }).children;
    return cloneElement(node, undefined, withGuideBreaks(children));
  }
  return node;
}

type TocItem = {
  id: string;
  title: string;
  depth: 1 | 2 | 3;
};

type GuideBlock =
  | { kind: "md"; source: string; headingIds: string[] }
  | {
      kind: "fold";
      heading: string;
      headingId: string;
      source: string;
      headingIds: string[];
    };

type MdastNode = {
  type: string;
  depth?: number;
  children?: MdastNode[];
  data?: { hProperties?: Record<string, string> };
};

function remarkAssignHeadingIds(ids: readonly string[]) {
  return () => (tree: MdastNode) => {
    let index = 0;
    const walk = (node: MdastNode) => {
      if (node.type === "heading" && node.depth && node.depth <= 3) {
        const id = ids[index];
        index += 1;
        if (id) {
          node.data = node.data ?? {};
          node.data.hProperties = { ...node.data.hProperties, id };
        }
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

function buildToc(markdown: string): TocItem[] {
  const items: TocItem[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const depth = match[1].length as 1 | 2 | 3;
    const title = match[2].replace(/\s+#+\s*$/, "").trim();
    if (!title) continue;
    items.push({
      id: `guide-h-${items.length}`,
      title,
      depth,
    });
  }
  return items;
}

function splitGuideMarkdown(markdown: string, toc: TocItem[]): GuideBlock[] {
  const lines = markdown.split(/\n/);
  const foldStart = lines.findIndex((line) =>
    /^###\s+시스템 기본 정보\s*$/.test(line)
  );
  if (foldStart < 0) {
    return [{ kind: "md", source: markdown, headingIds: toc.map((item) => item.id) }];
  }
  let foldEnd = lines.length;
  for (let i = foldStart + 1; i < lines.length; i += 1) {
    if (/^#{1,3}\s+/.test(lines[i])) {
      foldEnd = i;
      break;
    }
  }

  let offset = 0;
  const take = (count: number): string[] => {
    const ids = toc.slice(offset, offset + count).map((item) => item.id);
    offset += count;
    return ids;
  };

  const blocks: GuideBlock[] = [];
  if (foldStart > 0) {
    const preamble = lines.slice(0, foldStart).join("\n");
    blocks.push({
      kind: "md",
      source: preamble,
      headingIds: take(buildToc(preamble).length),
    });
  }
  const foldBody = lines.slice(foldStart + 1, foldEnd).join("\n");
  blocks.push({
    kind: "fold",
    heading: FOLD_TITLE,
    headingId: take(1)[0] ?? "guide-h-basic-info",
    source: foldBody,
    headingIds: take(buildToc(foldBody).length),
  });
  if (foldEnd < lines.length) {
    const rest = lines.slice(foldEnd).join("\n");
    blocks.push({
      kind: "md",
      source: rest,
      headingIds: take(buildToc(rest).length),
    });
  }
  return blocks;
}

/** 코드펜스·「」 인용에서 실제 프롬프트 문장만 추출 */
export function normalizeGuidePrompt(raw: string): string {
  let text = raw.trim();
  if (
    (text.startsWith("「") && text.endsWith("」")) ||
    (text.startsWith("『") && text.endsWith("』"))
  ) {
    text = text.slice(1, -1).trim();
  }
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

type GuidePanelProps = {
  onClose: () => void;
  onInsertPrompt: (text: string) => void;
  onToast?: (msg: string) => void;
};

function PromptBlock({
  text,
  onInsert,
  onToast,
}: {
  text: string;
  onInsert: (text: string) => void;
  onToast?: (msg: string) => void;
}) {
  const prompt = normalizeGuidePrompt(text);
  if (!prompt) return null;

  const copyPrompt = async () => {
    const ok = await copyTextToClipboard(prompt);
    onToast?.(ok ? "프롬프트를 복사했습니다." : "복사에 실패했습니다.");
  };

  return (
    <div className="guide-prompt-block">
      <div className="guide-prompt-head">
        <span className="guide-prompt-label">프롬프트 예시</span>
        <div className="guide-prompt-actions">
          <button
            type="button"
            className="guide-prompt-btn"
            onClick={() => void copyPrompt()}
          >
            <IconCopy size={14} />
            복사
          </button>
          <button
            type="button"
            className="guide-prompt-btn guide-prompt-btn--insert"
            onClick={() => onInsert(prompt)}
          >
            입력창에 넣기
          </button>
        </div>
      </div>
      <pre className="guide-prompt-pre">{prompt}</pre>
    </div>
  );
}

function ResultSample({ text }: { text: string }) {
  const body = text.replace(/\n$/, "").trim();
  if (!body) return null;
  return (
    <div className="guide-result-block">
      <div className="guide-result-label">결과물 미리보기</div>
      <pre className="guide-result-pre">{body}</pre>
    </div>
  );
}

function getFenceLang(children: ReactNode): string {
  const nodes = Array.isArray(children) ? children : [children];
  for (const node of nodes) {
    if (isValidElement(node)) {
      const className = (node.props as { className?: string }).className ?? "";
      if (className) return className;
    }
  }
  return "";
}

function PromptChip({
  prompt,
  onInsert,
}: {
  prompt: string;
  onInsert: (text: string) => void;
}) {
  return (
    <button
      type="button"
      className="guide-prompt-chip"
      title="클릭하면 입력창에 넣습니다"
      onClick={() => onInsert(prompt)}
    >
      「{prompt}」
    </button>
  );
}

function QuotedPromptText({
  children,
  onInsert,
}: {
  children: ReactNode;
  onInsert: (text: string) => void;
}) {
  const text = extractNodeText(children);
  if (!text.includes("「")) {
    return <>{children}</>;
  }
  const re = /「([^」]+)」/g;
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    parts.push(
      <PromptChip key={`p-${key}`} prompt={match[1]} onInsert={onInsert} />
    );
    key += 1;
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return <>{parts}</>;
}

function headingTitle(children: ReactNode): string {
  return extractNodeText(children).replace(/\s+#+\s*$/, "").trim();
}

function createGuideComponents(
  onInsert: (text: string) => void,
  onToast: ((msg: string) => void) | undefined,
  titleToId: Map<string, string>
): Components {
  const headingIdOf = (children: ReactNode) =>
    titleToId.get(headingTitle(children));
  return {
    h1({ children }) {
      const id = headingIdOf(children);
      return (
        <h1 id={id} data-guide-id={id}>
          {children}
        </h1>
      );
    },
    h2({ children }) {
      const id = headingIdOf(children);
      return (
        <h2 id={id} data-guide-id={id}>
          {children}
        </h2>
      );
    },
    h3({ children }) {
      const id = headingIdOf(children);
      return (
        <h3 id={id} data-guide-id={id}>
          {children}
        </h3>
      );
    },
    pre({ children }) {
      const codeText = extractNodeText(children).replace(/\n$/, "");
      const lang = getFenceLang(children);
      if (/\blanguage-result\b|\blanguage-output\b/.test(lang)) {
        return <ResultSample text={codeText} />;
      }
      if (/\blanguage-prompt\b/.test(lang) || normalizeGuidePrompt(codeText)) {
        return (
          <PromptBlock text={codeText} onInsert={onInsert} onToast={onToast} />
        );
      }
      return <pre className="guide-pre">{children}</pre>;
    },
    code({ className, children, ...props }) {
      const inline = (props as { inline?: boolean }).inline;
      if (inline) {
        return (
          <code className="guide-code-inline" {...props}>
            {children}
          </code>
        );
      }
      return (
        <code className={className ? `guide-code-block ${className}` : "guide-code-block"}>
          {children}
        </code>
      );
    },
    p({ children }) {
      const label = extractNodeText(children).trim().replace(/:$/, "");
      if (
        label === "프롬프트 예시" ||
        label === "결과물 예시" ||
        label === "프롬프트"
      ) {
        return null;
      }
      return (
        <p>
          <QuotedPromptText onInsert={onInsert}>
            {withGuideBreaks(children)}
          </QuotedPromptText>
        </p>
      );
    },
    li({ children }) {
      return (
        <li>
          <QuotedPromptText onInsert={onInsert}>
            {withGuideBreaks(children)}
          </QuotedPromptText>
        </li>
      );
    },
    td({ children }) {
      return (
        <td>
          <QuotedPromptText onInsert={onInsert}>
            {withGuideBreaks(children)}
          </QuotedPromptText>
        </td>
      );
    },
    blockquote({ children }) {
      const text = extractNodeText(children).trim();
      const note = /^\[!note\]/i.test(text);
      return (
        <blockquote className={note ? "guide-note" : undefined}>
          {note ? (
            <>
              <strong className="guide-note-label">참고</strong>
              {text.replace(/^\[!note\]\s*/i, "")}
            </>
          ) : (
            withGuideBreaks(children)
          )}
        </blockquote>
      );
    },
    table({ children }) {
      return (
        <div className="guide-table-wrap">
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

function GuideMarkdown({
  source,
  headingIds,
  components,
}: {
  source: string;
  headingIds: readonly string[];
  components: Components;
}) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkAssignHeadingIds(headingIds)]}
      rehypePlugins={[[rehypeSanitize, { schema: sanitizeSchema }]]}
      components={components}
    >
      {source}
    </ReactMarkdown>
  );
}

function BasicInfoFold({
  heading,
  headingId,
  source,
  headingIds,
  open,
  onToggle,
  components,
}: {
  heading: string;
  headingId: string;
  source: string;
  headingIds: readonly string[];
  open: boolean;
  onToggle: (open: boolean) => void;
  components: Components;
}) {
  return (
    <details
      className="guide-fold"
      open={open}
      onToggle={(e) => {
        onToggle((e.target as HTMLDetailsElement).open);
      }}
    >
      <summary className="guide-fold-summary">
        <h3 id={headingId} data-guide-id={headingId}>
          {heading}
        </h3>
      </summary>
      <div className="guide-fold-body">
        <GuideMarkdown
          source={source}
          headingIds={headingIds}
          components={components}
        />
      </div>
    </details>
  );
}

function normalizeHeadingText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function findHeadingElement(
  root: HTMLElement,
  id: string,
  title?: string
): HTMLElement | null {
  if (id) {
    const escaped = CSS.escape(id);
    const byAttr = root.querySelector(`[data-guide-id="${escaped}"]`);
    if (byAttr instanceof HTMLElement) return byAttr;
    const byId = root.querySelector(`#${escaped}`);
    if (byId instanceof HTMLElement) return byId;
  }
  const wanted = title ? normalizeHeadingText(title) : "";
  if (!wanted) return null;
  const headings = root.querySelectorAll("h1, h2, h3");
  for (const heading of headings) {
    if (normalizeHeadingText(heading.textContent ?? "") === wanted) {
      return heading as HTMLElement;
    }
  }
  return null;
}

function getScrollParent(el: HTMLElement): HTMLElement {
  let parent = el.parentElement;
  while (parent) {
    const style = window.getComputedStyle(parent);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      parent.scrollHeight > parent.clientHeight + 1
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return el.ownerDocument.documentElement;
}

function scrollArticleToHeading(
  root: HTMLElement,
  id: string,
  title?: string
): boolean {
  const target = findHeadingElement(root, id, title);
  if (!target) return false;
  const scroller = getScrollParent(target);
  const nextTop =
    scroller.scrollTop +
    (target.getBoundingClientRect().top - scroller.getBoundingClientRect().top) -
    16;
  scroller.scrollTo({ top: Math.max(0, nextTop), behavior: "smooth" });
  return true;
}

export function GuidePanel({ onInsertPrompt, onToast }: GuidePanelProps) {
  const preparedMarkdown = useMemo(
    () => preprocessGuideMarkdown(guideMarkdown),
    []
  );
  const toc = useMemo(() => buildToc(preparedMarkdown), [preparedMarkdown]);
  const blocks = useMemo(
    () => splitGuideMarkdown(preparedMarkdown, toc),
    [preparedMarkdown, toc]
  );
  const articleRef = useRef<HTMLElement>(null);
  const pendingScroll = useRef<{ id: string; title: string } | null>(null);
  const [activeId, setActiveId] = useState(toc[0]?.id ?? "");
  const [basicInfoOpen, setBasicInfoOpen] = useState(false);

  const titleToId = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of toc) {
      if (!map.has(item.title)) {
        map.set(item.title, item.id);
      }
    }
    return map;
  }, [toc]);

  const components = useMemo(
    () => createGuideComponents(onInsertPrompt, onToast, titleToId),
    [onInsertPrompt, onToast, titleToId]
  );

  const foldHeadingId =
    toc.find((item) => item.depth === 3 && item.title === FOLD_TITLE)?.id ?? "";

  const runScroll = (id: string, title: string) => {
    const root = articleRef.current;
    if (!root) return;
    window.requestAnimationFrame(() => {
      scrollArticleToHeading(root, id, title);
    });
  };

  useLayoutEffect(() => {
    const pending = pendingScroll.current;
    if (!pending || !basicInfoOpen) return;
    pendingScroll.current = null;
    runScroll(pending.id, pending.title);
  }, [basicInfoOpen]);

  useEffect(() => {
    const root = articleRef.current;
    if (!root) return;
    const headings = toc
      .map((item) => findHeadingElement(root, item.id, item.title))
      .filter((el): el is HTMLElement => el != null);
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const id = visible[0]?.target.getAttribute("data-guide-id")
          ?? visible[0]?.target.id;
        if (id) setActiveId(id);
      },
      { root, rootMargin: "0px 0px -65% 0px", threshold: [0, 1] }
    );
    headings.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [toc, basicInfoOpen]);

  const scrollToHeading = (id: string, title: string) => {
    setActiveId(id);
    if (id === foldHeadingId && !basicInfoOpen) {
      pendingScroll.current = { id, title };
      setBasicInfoOpen(true);
      return;
    }
    runScroll(id, title);
  };

  return (
    <section className="guide-panel" aria-label="사용 가이드">
      <nav className="guide-toc" aria-label="목차">
        <div className="guide-toc-head" aria-hidden="true" />
        <ul className="guide-toc-list">
          {toc.map((item) => {
            const isFoldHeading = item.id === foldHeadingId;
            return (
              <li key={item.id} className={`guide-toc-item depth-${item.depth}`}>
                <button
                  type="button"
                  className={`guide-toc-link${activeId === item.id ? " is-active" : ""}`}
                  onClick={() => {
                    if (isFoldHeading) {
                      const nextOpen = !basicInfoOpen;
                      setBasicInfoOpen(nextOpen);
                      setActiveId(item.id);
                      if (nextOpen) {
                        pendingScroll.current = {
                          id: item.id,
                          title: item.title,
                        };
                      }
                      return;
                    }
                    scrollToHeading(item.id, item.title);
                  }}
                >
                  {isFoldHeading ? (
                    <span className="guide-toc-chevron" aria-hidden>
                      {basicInfoOpen ? "▼" : "▶"}
                    </span>
                  ) : null}
                  {item.title}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <article ref={articleRef} className="guide-panel-article md-content">
        <div className="guide-article-inner">
          {blocks.map((block, blockIndex) =>
            block.kind === "fold" ? (
              <BasicInfoFold
                key={`fold-${blockIndex}`}
                heading={block.heading}
                headingId={block.headingId}
                source={block.source}
                headingIds={block.headingIds}
                open={basicInfoOpen}
                onToggle={setBasicInfoOpen}
                components={components}
              />
            ) : (
              <GuideMarkdown
                key={`md-${blockIndex}`}
                source={block.source}
                headingIds={block.headingIds}
                components={components}
              />
            )
          )}
        </div>
      </article>
    </section>
  );
}
