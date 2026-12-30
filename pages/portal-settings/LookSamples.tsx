import type { PortalAppearance } from "@code-proxy/api-client";

type Sample = {
  [Question in keyof PortalAppearance]: { question: Question; choice: PortalAppearance[Question] };
}[keyof PortalAppearance];

const HUES = ["var(--pl-blue)", "var(--pl-violet)", "var(--pl-teal)", "var(--pl-amber)"];
const line = (x: number, y: number, width: number, className = "pl-soft", height = 3) => (
  <rect
    key={`${x}-${y}`}
    x={x}
    y={y}
    width={width}
    height={height}
    rx={height / 2}
    className={className}
  />
);
const paper = (x: number, y: number, width: number, height: number) => (
  <rect
    key={`p${x}-${y}`}
    x={x}
    y={y}
    width={width}
    height={height}
    rx="3.5"
    className="pl-paper"
  />
);

const cards = () =>
  HUES.map((hue, index) => {
    const x = index % 2 ? 50 : 8;
    const y = index < 2 ? 7 : 32;
    return (
      <g key={hue}>
        {paper(x, y, 38, 21)}
        <path
          d={`M${x + 3.5} ${y}h2.5v21h-2.5a3.5 3.5 0 0 1-3.5-3.5v-14a3.5 3.5 0 0 1 3.5-3.5Z`}
          fill={hue}
        />
        {line(x + 11, y + 5, 16, "pl-ink")}
        {line(x + 11, y + 13, 22)}
      </g>
    );
  });

const table = () => (
  <>
    {paper(8, 7, 80, 46)}
    {HUES.map((hue, index) => {
      const y = 7 + index * 11.5;
      return (
        <g key={hue}>
          <rect x="13" y={y + 3.2} width="3" height="5.4" rx="1.5" fill={hue} />
          {line(20, y + 4.4, 18, "pl-ink")}
          {line(46, y + 4.4, 10)}
          {line(62, y + 4.4, 21)}
        </g>
      );
    })}
  </>
);

/** 疏密：同样的东西，松的只放得下三行。 */
const rows = (count: number, height: number, gap: number) =>
  Array.from({ length: count }, (_, index) => {
    const y = 7 + index * (height + gap);
    return (
      <g key={y}>
        {paper(8, y, 80, height)}
        <circle cx="15.5" cy={y + height / 2} r="2.6" fill={HUES[index % HUES.length]} />
        {line(22, y + height / 2 - 1.5, 24, "pl-ink")}
        {line(62, y + height / 2 - 1.5, 20)}
      </g>
    );
  });

const LETTER = { small: 17, standard: 22, large: 27, larger: 33 } as const;
const COLUMN = { standard: 44, wide: 64, full: 88 } as const;

const letters = (size: number) => (
  <text x="48" y={30 + size * 0.35} textAnchor="middle" fontSize={size} className="pl-letter">
    Aa
  </text>
);

const column = (width: number) => {
  const x = (96 - width) / 2;
  return (
    <>
      {paper(x, 7, width, 15)}
      {line(x + 5, 13, width * 0.4, "pl-ink")}
      <rect x={x} y="27" width={(width - 4) / 2} height="26" rx="3.5" fill={HUES[0]} />
      <rect
        x={x + (width + 4) / 2}
        y="27"
        width={(width - 4) / 2}
        height="26"
        rx="3.5"
        className="pl-paper"
      />
    </>
  );
};

/** 选项上的小图：一眼看出选了会变成什么样。 */
export function LookSample(props: Sample) {
  return (
    <svg viewBox="0 0 96 60" className="pl-sample" aria-hidden="true">
      {props.question === "keys_view" ? (props.choice === "table" ? table() : cards()) : null}
      {props.question === "density"
        ? props.choice === "compact"
          ? rows(5, 7.6, 2)
          : rows(3, 12, 5)
        : null}
      {props.question === "text_size" ? letters(LETTER[props.choice]) : null}
      {props.question === "width" ? column(COLUMN[props.choice]) : null}
    </svg>
  );
}
