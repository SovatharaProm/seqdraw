
export type ParticipantKind = 'participant' | 'actor' | 'database' | 'boundary' | 'control' | 'entity' | 'collections' | 'queue';

export type LineStyle = 'solid' | 'dotted';
export type HeadStyle = 'none' | 'arrow' | 'cross' | 'open' | 'both';

export interface ArrowSpec {
  line: LineStyle;
  head: HeadStyle;
}

export const ARROW_TOKENS = ['<<-->>', '<<->>', '-->>', '->>', '-->', '->', '--x', '-x', '--)', '-)'] as const;
export type ArrowToken = (typeof ARROW_TOKENS)[number];

export const ARROW_SPECS: Record<ArrowToken, ArrowSpec> = {
  '->': { line: 'solid', head: 'none' },
  '-->': { line: 'dotted', head: 'none' },
  '->>': { line: 'solid', head: 'arrow' },
  '-->>': { line: 'dotted', head: 'arrow' },
  '-x': { line: 'solid', head: 'cross' },
  '--x': { line: 'dotted', head: 'cross' },
  '-)': { line: 'solid', head: 'open' },
  '--)': { line: 'dotted', head: 'open' },
  '<<->>': { line: 'solid', head: 'both' },
  '<<-->>': { line: 'dotted', head: 'both' },
};

export function arrowToken(spec: ArrowSpec): ArrowToken {
  const hit = (Object.keys(ARROW_SPECS) as ArrowToken[]).find(
    (t) => ARROW_SPECS[t].line === spec.line && ARROW_SPECS[t].head === spec.head,
  );
  return hit ?? '->>';
}

export type BlockKind = 'loop' | 'alt' | 'opt' | 'par' | 'critical' | 'break' | 'rect';
export type BranchKind = 'else' | 'and' | 'option';
export type NotePlacement = 'left of' | 'right of' | 'over';

export type Statement =
  | { type: 'header' }
  | { type: 'frontmatter'; text: string }
  | { type: 'title'; text: string }
  | { type: 'autonumber'; off?: boolean; start?: number; step?: number }
  | { type: 'participant'; kind: ParticipantKind; id: string; alias?: string; create?: boolean }
  | { type: 'box'; color?: string; label: string }
  | { type: 'boxEnd' }
  | { type: 'destroy'; actor: string }
  | { type: 'message'; from: string; to: string; arrow: ArrowToken; text: string; activation?: '+' | '-' }
  | { type: 'note'; placement: NotePlacement; actors: string[]; text: string }
  | { type: 'block'; kind: BlockKind; label: string }
  | { type: 'branch'; kind: BranchKind; label: string }
  | { type: 'end' }
  | { type: 'activate' | 'deactivate'; actor: string }
  | { type: 'comment'; text: string }
  | { type: 'blank' }
  | { type: 'unknown'; text: string };

export interface Line {
  raw: string | null;
  indent: string;
  stmt: Statement;
}

export interface Participant {
  id: string;
  label: string;
  kind: ParticipantKind;
  declLine?: number;
  box?: number;
  created?: number;
  destroyed?: number;
}

export interface Box {
  line: number;
  endLine: number;
  label: string;
  color?: string;
  members: string[];
}

export interface ParseError {
  line: number;
  message: string;
}

export interface DiagramConfig {
  theme?: string;
  themeLine?: number;
  layout?: string;
  layoutLine?: number;
  frontmatter?: [number, number];
}

export interface Doc {
  lines: Line[];
  participants: Participant[];
  boxes: Box[];
  title?: string;
  config: DiagramConfig;
  errors: ParseError[];
}

type NodeSide = 'top' | 'right' | 'bottom' | 'left';

export interface LayoutOverrides {
  origin?: { x: number; y: number };
  participants: Record<string, { width?: number; height?: number; gap?: number; x?: number; y?: number; stretch?: number }>;
  nodes?: Record<string, { x: number; y: number }>;
  sizes?: Record<string, { w: number; h: number }>;
  ports?: Record<string, { from?: NodeSide; to?: NodeSide; fromAt?: number; toAt?: number; route?: { x: number; y: number }[]; shape?: 'ortho' | 'straight' | 'curved'; points?: { x: number; y: number }[] }>;
}

export const emptyOverrides = (): LayoutOverrides => ({ participants: {}, nodes: {}, ports: {} });
