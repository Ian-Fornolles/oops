import type { ReactNode } from "react";

const icon = (paths: ReactNode) => () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" shapeRendering="crispEdges" aria-hidden="true">
    {paths}
  </svg>
);

export const PlusIcon = icon(<path d="M8 3v10M3 8h10" />);
export const CloseIcon = icon(<path d="m4 4 8 8M12 4l-8 8" />);
export const PencilIcon = icon(<path d="m3 13 .6-2.8L10.8 3l2.2 2.2-7.2 7.2L3 13Z" />);
export const TrashIcon = icon(<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" />);
export const PlayIcon = icon(<path d="M5 3.2v9.6L12.5 8 5 3.2Z" fill="currentColor" />);
export const StopIcon = icon(<rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" />);
export const JavaIcon = icon(<path d="M9.5 4v5.2a2 2 0 0 1-4 0" stroke="var(--accent)" strokeWidth="1.8" />);
export const SaveIcon = icon(<path d="M3 3h8l2 2v8H3V3ZM5 3v4h5V3M5 13v-3h6v3" />);
export const SoundOnIcon = icon(<path d="M2 6h2l4-3v10L4 10H2V6ZM11 6v4M14 4v8" />);
export const SoundOffIcon = icon(<path d="M2 6h2l4-3v10L4 10H2V6ZM11 6l4 4M15 6l-4 4" />);
export const WindOnIcon = icon(<path d="M2 6h8V3H8M2 9h11v3h-2M2 12h5" />);
export const WindOffIcon = icon(<path d="M2 6h5M2 9h4M2 12h3M9 6l5 5M14 6l-5 5" />);
export const SparkleIcon = icon(<path d="M7 2v10M2 7h10M13 11v4M11 13h4" />);
export const SparkleOffIcon = icon(<path d="M7 2v10M2 7h10" opacity="0.5" />);
export const FilesIcon = icon(<path d="M2 4h4l1.500 2H14v7H2V4Z" />);
export const UpIcon = icon(<path d="m4 10 4-4 4 4" />);
export const DownIcon = icon(<path d="m4 6 4 4 4-4" />);
