import { RESIZE_HANDLES, resizeCursor, type Box } from './resize';

export function ResizeHandles({ box, k, pad, handle, tip }: { box: Box; k: number; pad: number; handle: string; tip: string }) {
  const s = 8 / k;
  const hit = 16 / k;
  return RESIZE_HANDLES.map(([sx, sy]) => {
    const cx = box.x + sx * (box.w / 2 + pad);
    const cy = box.y + sy * (box.h / 2 + pad);
    return (
      <g key={`${sx}${sy}`} data-handle={handle} data-sx={sx} data-sy={sy} style={{ cursor: resizeCursor(sx, sy) }}>
        <rect x={cx - hit / 2} y={cy - hit / 2} width={hit} height={hit} fill="transparent" />
        <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} rx={1.5 / k} fill="white" stroke="var(--accent)" strokeWidth={1.5 / k} />
        <title>{tip}</title>
      </g>
    );
  });
}
