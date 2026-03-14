export type DiffPartType = "same" | "add" | "remove";

export interface DiffPart {
  type: DiffPartType;
  text: string;
}

function tokenize(text: string) {
  return text.trim().split(/\s+/).filter(Boolean);
}

export function computeWordDiff(before: string, after: string): DiffPart[] {
  const a = tokenize(before);
  const b = tokenize(after);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0)
  );

  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: Array<{ type: DiffPartType; token: string }> = [];
  let i = 0;
  let j = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      raw.push({ type: "same", token: a[i] });
      i += 1;
      j += 1;
      continue;
    }

    if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "remove", token: a[i] });
      i += 1;
    } else {
      raw.push({ type: "add", token: b[j] });
      j += 1;
    }
  }

  while (i < a.length) {
    raw.push({ type: "remove", token: a[i] });
    i += 1;
  }

  while (j < b.length) {
    raw.push({ type: "add", token: b[j] });
    j += 1;
  }

  const parts: DiffPart[] = [];

  for (const item of raw) {
    const previous = parts[parts.length - 1];
    if (previous && previous.type === item.type) {
      previous.text = `${previous.text} ${item.token}`;
    } else {
      parts.push({ type: item.type, text: item.token });
    }
  }

  return parts;
}
