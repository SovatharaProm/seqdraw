export const revealStep = (shown: number, target: number, frames: number) =>
  shown >= target ? target : Math.min(target, shown + Math.ceil((target - shown) / frames));
