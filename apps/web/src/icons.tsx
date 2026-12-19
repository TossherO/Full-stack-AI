const shapes = {
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  desk: 'M3 4h18v16H3z M9 4v16M9 10h12',
  library: 'M4 4v16M8 4v16M12 4v16M16 4l5 15',
  note: 'M14 3H4v18h16V9z M14 3v6h6M8 13h8M8 17h5',
  course: 'M2 8l10-5 10 5-10 5zM6 11v5q6 5 12 0v-5M22 8v8',
  plus: 'M12 5v14M5 12h14',
  up: 'M5 12l7-7 7 7M12 5v14',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12M18 6L6 18',
  message: 'M21 12a9 9 0 0 1-12 8l-6 1 1-6A9 9 0 1 1 21 12z',
  spark: 'M10 4q0 8-8 9 8 1 8 9 1-8 9-9-8-1-9-9zM19 2v6M16 5h6',
  edit: 'M14 5l5 5M4 20l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L5 15z',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  layers: 'M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  menu: 'M3 5h18M3 12h18M3 19h18',
  save: 'M6 4h12v17l-6-4-6 4z',
  filter: 'M3 7h4M11 7h10M3 17h10M17 17h4M7 5h4v4H7zM13 15h4v4h-4z',
  flag: 'M5 21V4q4-2 8 0t7 0v10q-4 2-7 0t-8 0',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  copy: 'M8 8h12v13H8zM16 5V3H4v13h1',
  file: 'M14 3H5v18h14V8zM14 3v5h5M9 12h6M9 16h4',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8h.01',
  link: 'M9 15l6-6M8 10l-3 3a4 4 0 0 0 6 6l3-3M16 14l3-3a4 4 0 0 0-6-6l-3 3',
};
export type IconName = keyof typeof shapes;
export function I({ n, size = 18 }: { n: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[n]} />
    </svg>
  );
}
