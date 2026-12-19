import type { CSSProperties } from "react";

export const between = (low: number, high: number) => low + Math.random() * (high - low);
export const many = <T,>(count: number, make: (i: number) => T) => Array.from({ length: count }, (_, i) => make(i));
export const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;
