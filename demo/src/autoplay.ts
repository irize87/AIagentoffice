import { QUICK_PROMPTS } from "./scenarios";

let stopFlag = false;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitFor<T>(read: () => T | null, timeoutMs: number): Promise<T | null> {
  const started = Date.now();
  while (!stopFlag && Date.now() - started < timeoutMs) {
    const found = read();
    if (found) return found;
    await delay(200);
  }
  return null;
}

function setReactValue(selector: string, value: string): void {
  const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!el) return;
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  desc?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function clickText(text: string): boolean {
  const button = [...document.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === text && !(item as HTMLButtonElement).disabled
  );
  button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  return Boolean(button);
}

export function stopAutoplay(): void {
  stopFlag = true;
}

export async function fillPrompt(text: string): Promise<boolean> {
  const box = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="AI AGENT에게 요청하기"]');
  if (!box) return false;
  setReactValue('textarea[aria-label="AI AGENT에게 요청하기"]', text);
  await delay(50);
  const send = document.querySelector<HTMLButtonElement>('button[aria-label="전송"]');
  send?.click();
  return Boolean(send);
}

export function promptText(id: string): string {
  return QUICK_PROMPTS.find((item) => item.id === id)?.text ?? "";
}

/** 로그인 → 세이지 → 법령 시나리오 → 관리자 운영센터. */
export async function runAutoplay(): Promise<void> {
  stopFlag = false;
  if (clickText("로그아웃")) await delay(400);
  const login = await waitFor(() => document.querySelector("#user-id"), 4000);
  if (!login || stopFlag) return;
  setReactValue("#user-id", "demo");
  setReactValue("#password", "demo");
  await delay(80);
  document.querySelector<HTMLFormElement>(".login-form")?.requestSubmit();

  const consent = await waitFor(() => document.querySelector<HTMLInputElement>('.consent-modal input[type="checkbox"]'), 4000);
  if (stopFlag) return;
  if (consent) {
    consent.click();
    await delay(150);
    clickText("동의하기");
  }

  const sage = await waitFor(
    () => document.querySelector<HTMLElement>('[aria-label="AI AGENT 세이지 선택"]'),
    8000
  );
  if (!sage || stopFlag) return;
  sage.click();
  await delay(400);
  const start = document.querySelector<HTMLButtonElement>(".chat-start-new-btn");
  if (start && !start.disabled) start.click();

  const composer = await waitFor(
    () => document.querySelector('textarea[aria-label="AI AGENT에게 요청하기"]'),
    8000
  );
  if (!composer || stopFlag) return;
  await fillPrompt(promptText("law"));
  await waitFor(() => document.querySelector(".file-attachment, .message-file, a[download]"), 12000);

  if (stopFlag) return;
  clickText("로그아웃");
  await delay(400);
  const loginAgain = await waitFor(() => document.querySelector("#user-id"), 4000);
  if (!loginAgain || stopFlag) return;
  setReactValue("#user-id", "admin");
  setReactValue("#password", "admin");
  await delay(80);
  document.querySelector<HTMLFormElement>(".login-form")?.requestSubmit();
  const adminConsent = await waitFor(
    () => document.querySelector<HTMLInputElement>('.consent-modal input[type="checkbox"]'),
    2500
  );
  if (adminConsent) {
    adminConsent.click();
    await delay(150);
    clickText("동의하기");
  }
  const manage = await waitFor(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "관리");
    return button ?? null;
  }, 8000);
  if (!manage || stopFlag) return;
  manage.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}
