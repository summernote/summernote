export interface TextChange {
  from: number;
  to: number;
  text: string;
}

const isInsidePair = (text: string, offset: number) => (
  /[\ud800-\udbff]/.test(text[offset - 1] || '') && /[\udc00-\udfff]/.test(text[offset] || '')
);

/**
 * The smallest change between two texts. When it could be at several places, as
 * for a letter typed next to the same one, it is the one that ends at the caret.
 */
export function textChange(before: string, after: string, caret: number): TextChange | null {
  if (before === after) {
    return null;
  }
  const shorter = Math.min(before.length, after.length);
  let right = 0;
  const growRight = (max: number) => {
    while (right < max && before[before.length - 1 - right] === after[after.length - 1 - right]) {
      right++;
    }
  };
  growRight(Math.min(shorter, Math.max(0, after.length - caret)));
  let left = 0;
  while (left < shorter - right && before[left] === after[left]) {
    left++;
  }
  // the change may be in front of the caret
  growRight(shorter - left);

  // two emoji can share one half
  if (isInsidePair(before, left) || isInsidePair(after, left)) {
    left--;
  }
  if (isInsidePair(before, before.length - right) || isInsidePair(after, after.length - right)) {
    right--;
  }
  return { from: left, to: before.length - right, text: after.slice(left, after.length - right) };
}
