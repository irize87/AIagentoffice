import type { PasswordPolicy } from "./api";

const CLASS_LABELS: Record<string, string> = {
  letter: "영문",
  upper: "영문 대문자",
  lower: "영문 소문자",
  digit: "숫자",
  special: "특수문자",
};

const SPECIAL_RE = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

function hasClass(password: string, cls: string): boolean {
  switch (cls) {
    case "letter":
      return /[A-Za-z]/.test(password);
    case "upper":
      return /[A-Z]/.test(password);
    case "lower":
      return /[a-z]/.test(password);
    case "digit":
      return /[0-9]/.test(password);
    case "special":
      return SPECIAL_RE.test(password);
    default:
      return true;
  }
}

/** 서버(app/passwords.py validate_password)와 같은 기준의 사전 검사. 최종 판정은 서버가 한다. */
export function checkPassword(
  password: string,
  policy: PasswordPolicy | null | undefined,
  userId = ""
): string[] {
  if (!policy) return [];
  const errors: string[] = [];
  if (password.length < policy.min_length) {
    errors.push(`${policy.min_length}자 이상 입력하세요`);
  }
  if (password.length > policy.max_length) {
    errors.push(`${policy.max_length}자 이하로 입력하세요`);
  }
  if (/\s/.test(password)) {
    errors.push("공백은 쓸 수 없습니다");
  }
  const missing = policy.required_classes
    .filter((c) => !hasClass(password, c))
    .map((c) => CLASS_LABELS[c] ?? c);
  if (missing.length > 0) {
    errors.push(`${missing.join(", ")}를 포함하세요`);
  }
  const uid = userId.trim().toLowerCase();
  if (policy.disallow_user_id && uid && password.toLowerCase().includes(uid)) {
    errors.push("아이디를 포함할 수 없습니다");
  }
  return errors;
}

export const USER_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;
export const EMAIL_PATTERN = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/;
