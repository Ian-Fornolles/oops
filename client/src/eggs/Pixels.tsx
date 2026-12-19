interface Props {
  /** One string for each row, one letter for each pixel. Letters without a colour stay empty. */
  rows: string[];
  colours: Record<string, string>;
  x?: number;
  y?: number;
}

/** A small picture drawn by the pixel. Neighbours of one colour share a shape. */
export const Pixels = ({ rows, colours, x = 0, y = 0 }: Props) =>
  rows.flatMap((row, down) =>
    [...row.matchAll(/(.)\1*/g)]
      .filter(([run]) => colours[run[0]])
      .map((run) => <rect key={`${down} ${run.index}`} x={x + run.index} y={y + down} width={run[0].length} height="1" fill={colours[run[0][0]]} />),
  );
