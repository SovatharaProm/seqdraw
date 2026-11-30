export interface ScrollBox {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export const nearBottom = (box: ScrollBox, slack: number) => box.scrollHeight - box.scrollTop - box.clientHeight <= slack;

export function stillPinned(pinned: boolean, from: number, box: ScrollBox, slack: number): boolean {
  if (nearBottom(box, slack)) return true;
  return pinned && box.scrollTop >= from;
}
