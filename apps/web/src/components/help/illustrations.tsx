import type { ReactNode } from "react";

import type { HelpIllustration } from "../../help/model";

/**
 * The Help Center's animated drawings (one per article and topic): plain SVG, coloured by the
 * design tokens through the classes of `help.css`, moved by CSS only. Decorative: the article
 * says everything in words, so the drawings are hidden from screen readers.
 */
export function HelpArt({
  name,
  className,
}: {
  readonly name: HelpIllustration;
  readonly className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 160"
      aria-hidden="true"
      focusable="false"
      className={`hc-art block h-auto w-full ${className ?? ""}`}
      data-illustration={name}
    >
      <circle cx="120" cy="84" r="66" className="hc-ps" />
      <Sparkles />
      {SCENES[name]}
    </svg>
  );
}

function Sparkles() {
  return (
    <g>
      <path d="M34 34v10M29 39h10" className="hc-lna hc-thin hc-blink" />
      <path d="M206 120v8M202 124h8" className="hc-ln hc-thin hc-blink hc-d3" />
      <circle cx="210" cy="36" r="3" className="hc-s hc-blink hc-d2" />
      <circle cx="28" cy="122" r="2.5" className="hc-a hc-blink hc-d5" />
    </g>
  );
}

/** A pharmacy cross centred on (x, y), arm length `s`. */
function Cross({ x, y, s, className }: { x: number; y: number; s: number; className: string }) {
  const t = s / 3;
  return (
    <path
      d={`M${x - t / 2} ${y - s / 2}h${t}v${s / 2 - t / 2}h${s / 2 - t / 2}v${t}h-${s / 2 - t / 2}v${s / 2 - t / 2}h-${t}v-${s / 2 - t / 2}h-${s / 2 - t / 2}v-${t}h${s / 2 - t / 2}z`}
      className={className}
    />
  );
}

/** A tick that draws itself; green unless `light` (on a coloured disc). */
function Check({
  d,
  className = "",
  light = false,
}: { d: string; className?: string; light?: boolean }) {
  return <path d={d} className={`${light ? "hc-lnw" : "hc-lnok"} hc-draw ${className}`} />;
}

const SCENES: Record<HelpIllustration, ReactNode> = {
  hero: (
    <g>
      <g className="hc-float">
        <rect x="62" y="40" width="116" height="84" rx="14" className="hc-bg hc-edge" />
        <rect x="62" y="40" width="116" height="20" rx="10" className="hc-p" />
        <circle cx="76" cy="50" r="3" className="hc-op" />
        <circle cx="86" cy="50" r="3" className="hc-op" />
        <Cross x={120} y={92} s={34} className="hc-ok hc-pulse" />
      </g>
      <g className="hc-rise hc-d2">
        <rect x="176" y="58" width="40" height="18" rx="9" className="hc-a" />
        <rect x="196" y="58" width="20" height="18" rx="9" className="hc-pm" />
      </g>
      <g className="hc-float hc-d3">
        <circle cx="44" cy="74" r="16" className="hc-bg hc-edge" />
        <text x="44" y="75" className="hc-txt hc-p" fontSize="20">
          ?
        </text>
      </g>
      <g className="hc-wiggle hc-d1">
        <circle cx="168" cy="122" r="14" className="hc-bg hc-edge" />
        <path d="M178 132l14 14" className="hc-ln" strokeWidth="5" />
      </g>
    </g>
  ),
  journey: (
    <g>
      <path d="M40 104h156" className="hc-lnm hc-dash" />
      {[40, 92, 144, 196].map((x, i) => (
        <g key={x} className={`hc-pop hc-d${i + 1}`}>
          <circle cx={x} cy="104" r="16" className={i === 3 ? "hc-ok" : "hc-p"} />
        </g>
      ))}
      <path d="M33 99h3l3 9h8l2-6h-12" className="hc-lnw hc-thin" />
      <path d="M86 104l4 4 8-8" className="hc-lnw hc-thin" />
      <Cross x={144} y={104} s={14} className="hc-op" />
      <path d="M189 100h14v10h-14zM193 100v-3h6v3" className="hc-lnw hc-thin" />
      <g className="hc-travel">
        <circle cx="40" cy="70" r="9" className="hc-a hc-bob" />
        <path d="M40 79v10" className="hc-lna hc-thin" />
      </g>
    </g>
  ),
  launch: (
    <g>
      <g className="hc-rise">
        <path d="M120 30c18 14 22 40 16 66h-32c-6-26-2-52 16-66z" className="hc-bg hc-edge" />
        <circle cx="120" cy="64" r="9" className="hc-s hc-edge" />
        <path d="M104 82l-14 18h16zM136 82l14 18h-16z" className="hc-p" />
        <path d="M110 98h20l-10 22z" className="hc-a hc-flame" />
      </g>
      <circle cx="62" cy="52" r="3" className="hc-a hc-blink" />
      <circle cx="176" cy="66" r="3" className="hc-s hc-blink hc-d3" />
      <circle cx="70" cy="118" r="2" className="hc-p hc-blink hc-d5" />
      <rect x="150" y="116" width="56" height="22" rx="11" className="hc-p hc-pop" />
      <text x="178" y="127" className="hc-txt hc-op" fontSize="12">
        2027
      </text>
    </g>
  ),
  globe: (
    <g>
      <g className="hc-float">
        <circle cx="104" cy="84" r="40" className="hc-bg hc-edge" />
        <ellipse cx="104" cy="84" rx="18" ry="40" className="hc-ln hc-thin hc-globe" />
        <path d="M64 84h80M70 64h68M70 104h68" className="hc-ln hc-thin" />
      </g>
      <rect x="152" y="44" width="56" height="28" rx="14" className="hc-sf hc-edge" />
      <g className="hc-switch">
        <circle cx="166" cy="58" r="10" className="hc-a" />
      </g>
      {["NL", "FR", "DE", "EN"].map((code, i) => (
        <g key={code} className={`hc-pop hc-d${i + 1}`}>
          <rect
            x={146 + (i % 2) * 34}
            y={88 + Math.floor(i / 2) * 26}
            width="30"
            height="20"
            rx="6"
            className={i === 0 ? "hc-p" : "hc-bg hc-edge"}
          />
          <text
            x={161 + (i % 2) * 34}
            y={98 + Math.floor(i / 2) * 26}
            className={`hc-txt ${i === 0 ? "hc-op" : "hc-p"}`}
            fontSize="10"
          >
            {code}
          </text>
        </g>
      ))}
    </g>
  ),
  phone: (
    <g>
      <g className="hc-float">
        <rect x="88" y="24" width="64" height="116" rx="12" className="hc-bg hc-edge" />
        <rect x="108" y="30" width="24" height="4" rx="2" className="hc-pm" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} className={`hc-slide hc-d${i + 1}`}>
            <rect
              x="96"
              y={44 + i * 18}
              width="12"
              height="12"
              rx="3"
              className={i % 2 ? "hc-a" : "hc-s"}
            />
            <rect x="112" y={47 + i * 18} width="32" height="6" rx="3" className="hc-pm" />
          </g>
        ))}
        <path d="M92 122h56" className="hc-lnm hc-thin" />
        {[102, 116, 130, 142].map((x) => (
          <circle key={x} cx={x - 2} cy="131" r="3" className="hc-p" />
        ))}
      </g>
      <g className="hc-pulse hc-d2">
        <path d="M180 64c-8-10-22-2-14 10l14 12 14-12c8-12-6-20-14-10z" className="hc-err" />
      </g>
    </g>
  ),
  search: (
    <g>
      <rect x="36" y="38" width="168" height="30" rx="15" className="hc-bg hc-edge" />
      <rect x="54" y="49" width="90" height="8" rx="4" className="hc-pm hc-type" />
      <rect x="150" y="45" width="2.5" height="16" className="hc-p hc-caret" />
      <circle cx="186" cy="53" r="7" className="hc-ln hc-thin" />
      <path d="M191 58l5 5" className="hc-ln hc-thin" />
      {[0, 1, 2].map((i) => (
        <g key={i} className={`hc-slide hc-d${i + 2}`}>
          <rect x="52" y={80 + i * 22} width="136" height="18" rx="6" className="hc-bg hc-edge" />
          <rect
            x="58"
            y={84 + i * 22}
            width="10"
            height="10"
            rx="2"
            className={i === 0 ? "hc-a" : "hc-s"}
          />
          <rect x="74" y={86 + i * 22} width={70 - i * 12} height="6" rx="3" className="hc-pm" />
        </g>
      ))}
    </g>
  ),
  shelves: (
    <g>
      <rect x="50" y="30" width="140" height="110" rx="10" className="hc-bg hc-edge" />
      <path d="M50 66h140M50 102h140" className="hc-ln hc-thin" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={60 + col * 32}
            y={42 + row * 36 - (col % 2) * 4}
            width="22"
            height={22 + (col % 2) * 4}
            rx="3"
            className={row === 1 && col === 2 ? "hc-a hc-pulse" : col % 2 ? "hc-pm" : "hc-s"}
          />
        )),
      )}
      <g className="hc-wiggle hc-d2">
        <path d="M184 22h36l-14 16v14l-8 4v-18z" className="hc-p" />
      </g>
    </g>
  ),
  product: (
    <g>
      <g className="hc-float">
        <path d="M74 50l46-18 46 18v70l-46 18-46-18z" className="hc-bg hc-edge" />
        <path d="M74 50l46 18 46-18M120 68v70" className="hc-ln hc-thin" />
        <Cross x={97} y={88} s={20} className="hc-ok" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect
            key={i}
            x={130 + i * 4}
            y="92"
            width={i % 3 ? 2 : 3}
            height="22"
            className="hc-tx"
          />
        ))}
      </g>
      <rect x="122" y="86" width="36" height="2.5" rx="1" className="hc-err hc-scan" />
      <g className="hc-swing hc-d2">
        <path d="M176 36h30l8 12-8 12h-30z" className="hc-a" />
        <circle cx="184" cy="48" r="3" className="hc-bg" />
      </g>
    </g>
  ),
  cart: (
    <g>
      <g className="hc-drop">
        <rect x="100" y="56" width="18" height="22" rx="3" className="hc-a" />
      </g>
      <g className="hc-drop hc-d3">
        <rect x="124" y="60" width="22" height="18" rx="3" className="hc-s" />
        <Cross x={135} y={69} s={10} className="hc-bg" />
      </g>
      <path d="M56 46h18l14 52h70l12-38H80" className="hc-ln" strokeWidth="4" />
      <circle cx="98" cy="114" r="8" className="hc-p" />
      <circle cx="150" cy="114" r="8" className="hc-p" />
      <g className="hc-pulse hc-d4">
        <circle cx="176" cy="44" r="13" className="hc-p" />
        <text x="176" y="45" className="hc-txt hc-op" fontSize="13">
          2
        </text>
      </g>
    </g>
  ),
  quantity: (
    <g>
      <rect x="46" y="60" width="112" height="40" rx="20" className="hc-bg hc-edge" />
      <circle cx="66" cy="80" r="14" className="hc-sf" />
      <path d="M60 80h12" className="hc-ln" />
      <g className="hc-pulse">
        <circle cx="138" cy="80" r="14" className="hc-p" />
        <path d="M132 80h12M138 74v12" className="hc-lnw" />
      </g>
      <text x="102" y="81" className="hc-txt hc-tx hc-flip" fontSize="20">
        2
      </text>
      <text x="102" y="81" className="hc-txt hc-tx hc-flip2" fontSize="20">
        3
      </text>
      <g className="hc-wiggle hc-d2">
        <rect x="174" y="72" width="30" height="40" rx="5" className="hc-bg hc-edge" />
        <path d="M184 80v24M194 80v24" className="hc-ln hc-thin" />
        <g className="hc-open">
          <path d="M170 66h38M182 66v-6h14v6" className="hc-ln" />
        </g>
      </g>
    </g>
  ),
  list: (
    <g>
      <rect x="34" y="34" width="56" height="96" rx="10" className="hc-bg hc-edge hc-float" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx="48" cy={56 + i * 20} r="4" className="hc-ok" />
          <rect x="56" y={53 + i * 20} width="26" height="6" rx="3" className="hc-pm" />
        </g>
      ))}
      <path d="M100 82h40" className="hc-ln hc-dash hc-road" />
      <path d="M136 74l10 8-10 8" className="hc-ln" />
      <g className="hc-pulse hc-d2">
        <path d="M156 58h10l9 36h30l7-24h-40" className="hc-ln" strokeWidth="3.5" />
        <circle cx="178" cy="104" r="5" className="hc-p" />
        <circle cx="200" cy="104" r="5" className="hc-p" />
      </g>
    </g>
  ),
  checkout: (
    <g>
      <rect x="44" y="76" width="152" height="8" rx="4" className="hc-sf" />
      <rect x="44" y="76" width="152" height="8" rx="4" className="hc-p hc-grow" />
      {[52, 120, 188].map((x, i) => (
        <g key={x} className={`hc-pop hc-d${i * 2 + 1}`}>
          <circle cx={x} cy="80" r="18" className={i === 2 ? "hc-ok" : "hc-p"} />
          <Check d={`M${x - 7} 80l5 5 10-10`} light className={`hc-d${i * 2 + 1}`} />
        </g>
      ))}
      <rect x="70" y="112" width="100" height="26" rx="13" className="hc-a hc-pulse hc-d5" />
      <path d="M112 125h16M124 120l5 5-5 5" className="hc-ln hc-thin" />
    </g>
  ),
  timer: (
    <g>
      <rect x="112" y="24" width="16" height="10" rx="3" className="hc-p" />
      <circle cx="120" cy="88" r="50" className="hc-bg hc-edge" />
      <circle cx="120" cy="88" r="40" className="hc-lna hc-ring" strokeWidth="6" />
      <g className="hc-tick">
        <rect x="118" y="58" width="4" height="30" rx="2" className="hc-p" />
      </g>
      <circle cx="120" cy="88" r="5" className="hc-p" />
      <rect x="160" y="108" width="52" height="24" rx="12" className="hc-p hc-pulse" />
      <text x="186" y="120" className="hc-txt hc-op" fontSize="12">
        15:00
      </text>
    </g>
  ),
  payment: (
    <g>
      <rect x="120" y="40" width="70" height="96" rx="10" className="hc-bg hc-edge" />
      <rect x="130" y="52" width="50" height="26" rx="4" className="hc-ps" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <rect
            key={`${r}${c}`}
            x={132 + c * 16}
            y={86 + r * 14}
            width="12"
            height="9"
            rx="2"
            className="hc-sf"
          />
        )),
      )}
      <g className="hc-slide">
        <rect x="44" y="70" width="74" height="46" rx="7" className="hc-p" />
        <rect x="44" y="80" width="74" height="8" className="hc-tx" />
        <rect x="52" y="96" width="14" height="10" rx="2" className="hc-a" />
      </g>
      <g className="hc-pop hc-d4">
        <circle cx="155" cy="65" r="10" className="hc-ok" />
        <path d="M150 65l3 3 7-7" className="hc-lnw hc-thin" />
      </g>
      <g className="hc-float hc-d2">
        <rect x="190" y="30" width="22" height="18" rx="4" className="hc-a" />
        <path d="M195 30v-5a6 6 0 0 1 12 0v5" className="hc-lna" />
      </g>
    </g>
  ),
  pharmacist: (
    <g>
      <circle cx="80" cy="56" r="16" className="hc-as hc-edge" />
      <path d="M50 132c0-30 12-48 30-48s30 18 30 48z" className="hc-bg hc-edge" />
      <path d="M80 84v48" className="hc-ln hc-thin" />
      <Cross x={92} y={100} s={10} className="hc-ok" />
      <g className="hc-float hc-d1">
        <rect x="128" y="36" width="70" height="96" rx="8" className="hc-bg hc-edge" />
        <rect x="150" y="30" width="26" height="12" rx="4" className="hc-p" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x="138" y={58 + i * 22} width="12" height="12" rx="3" className="hc-ps hc-edge" />
            <Check d={`M140 ${64 + i * 22}l3 3 6-6`} className={`hc-thin hc-d${i * 2 + 1}`} />
            <rect x="156" y={61 + i * 22} width="32" height="6" rx="3" className="hc-pm" />
          </g>
        ))}
      </g>
    </g>
  ),
  pickup: (
    <g>
      <rect x="54" y="60" width="132" height="76" rx="4" className="hc-bg hc-edge" />
      <path d="M48 60l12-24h120l12 24z" className="hc-p" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={`M${60 + i * 24} 60a12 10 0 0 0 24 0`}
          className={i % 2 ? "hc-p" : "hc-s"}
        />
      ))}
      <rect x="104" y="96" width="32" height="40" rx="3" className="hc-ps hc-edge" />
      <rect x="66" y="86" width="26" height="22" rx="3" className="hc-ps hc-edge" />
      <g className="hc-blink">
        <rect x="150" y="80" width="28" height="28" rx="5" className="hc-ok" />
        <Cross x={164} y={94} s={18} className="hc-bg" />
      </g>
      <g className="hc-bob hc-d2">
        <path d="M190 104h26l-3 32h-20z" className="hc-a" />
        <path d="M197 104v-6a6 6 0 0 1 12 0v6" className="hc-lna" />
      </g>
    </g>
  ),
  van: (
    <g>
      <g className="hc-road">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
          <rect key={i} x={20 + i * 20} y="138" width="10" height="3" rx="1.5" className="hc-pm" />
        ))}
      </g>
      <g className="hc-bob">
        <path d="M44 66h100v60H44z" className="hc-p" />
        <path d="M144 82h30l18 22v22h-48z" className="hc-bg hc-edge" />
        <path d="M154 88h18l10 14h-28z" className="hc-s" />
        <Cross x={94} y={96} s={22} className="hc-bg" />
        <circle cx="74" cy="128" r="11" className="hc-tx" />
        <circle cx="74" cy="128" r="4" className="hc-sf" />
        <circle cx="166" cy="128" r="11" className="hc-tx" />
        <circle cx="166" cy="128" r="4" className="hc-sf" />
      </g>
      <g className="hc-float hc-d2">
        <rect x="170" y="34" width="34" height="28" rx="3" className="hc-a" />
        <path d="M170 46h34M187 34v12" className="hc-lnw hc-thin" />
      </g>
      <path d="M20 84h14M14 96h18M22 108h10" className="hc-lnm hc-thin hc-blink" />
    </g>
  ),
  tracking: (
    <g>
      <path d="M40 120c30-60 70 10 100-30s50-40 60-40" className="hc-lnm hc-dash" />
      {[
        [40, 120],
        [100, 104],
        [148, 80],
        [200, 50],
      ].map(([x, y], i) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="8"
          className={`${i < 3 ? "hc-p" : "hc-ok"} hc-pop hc-d${i + 1}`}
        />
      ))}
      <g className="hc-bob">
        <path d="M200 50c-10-12-16-19-16-28a16 16 0 0 1 32 0c0 9-6 16-16 28z" className="hc-a" />
        <circle cx="200" cy="22" r="6" className="hc-bg" />
      </g>
      <circle cx="200" cy="50" r="12" className="hc-ok hc-ping" />
    </g>
  ),
  orders: (
    <g>
      {[2, 1, 0].map((i) => (
        <g key={i} className={i === 0 ? "hc-float" : ""}>
          <rect
            x={70 + i * 10}
            y={36 - i * 8}
            width="96"
            height="104"
            rx="8"
            className={i === 0 ? "hc-bg hc-edge" : "hc-pm"}
          />
        </g>
      ))}
      <g className="hc-float">
        {[0, 1, 2, 3].map((i) => (
          <g key={i} className={`hc-slide hc-d${i + 1}`}>
            <rect x="80" y={54 + i * 18} width="44" height="6" rx="3" className="hc-pm" />
            <rect
              x="136"
              y={54 + i * 18}
              width="20"
              height="6"
              rx="3"
              className={i === 0 ? "hc-ok" : "hc-s"}
            />
          </g>
        ))}
      </g>
      <g className="hc-pop hc-d5">
        <circle cx="178" cy="122" r="16" className="hc-ok" />
        <path d="M170 122l6 6 10-11" className="hc-lnw" />
      </g>
    </g>
  ),
  envelope: (
    <g>
      <g className="hc-open">
        <rect x="88" y="34" width="64" height="56" rx="4" className="hc-bg hc-edge" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={98 + i * 9} cy="58" r="3.4" className={`hc-p hc-pop hc-d${i + 1}`} />
        ))}
      </g>
      <path d="M68 70h104v64H68z" className="hc-p" />
      <path d="M68 70l52 36 52-36" className="hc-lnw" />
      <g className="hc-pop hc-d6">
        <circle cx="176" cy="68" r="12" className="hc-a" />
        <text x="176" y="69" className="hc-txt hc-tx" fontSize="13">
          1
        </text>
      </g>
    </g>
  ),
  key: (
    <g>
      <rect x="120" y="70" width="64" height="58" rx="8" className="hc-p" />
      <g className="hc-open">
        <path d="M132 70v-14a20 20 0 0 1 40 0v14" className="hc-ln" strokeWidth="7" />
      </g>
      <circle cx="152" cy="94" r="6" className="hc-bg" />
      <rect x="149" y="96" width="6" height="16" rx="2" className="hc-bg" />
      <g className="hc-turn hc-d1">
        <circle cx="76" cy="100" r="18" className="hc-a" />
        <circle cx="76" cy="100" r="7" className="hc-ps" />
        <path d="M94 100h30M110 100v8M118 100v6" className="hc-lna" strokeWidth="5" />
      </g>
    </g>
  ),
  pin: (
    <g>
      <path d="M44 74l46-16 60 16 46-16v76l-46 16-60-16-46 16z" className="hc-bg hc-edge" />
      <path d="M90 58v76M150 74v76" className="hc-ln hc-thin" />
      <path d="M58 110c20-10 40 10 60-4s40 6 64-4" className="hc-lna hc-thin hc-dash" />
      <ellipse cx="120" cy="118" rx="12" ry="4" className="hc-tx hc-shadow" />
      <g className="hc-bob">
        <path
          d="M120 112c-14-16-22-26-22-38a22 22 0 0 1 44 0c0 12-8 22-22 38z"
          className="hc-err"
        />
        <circle cx="120" cy="74" r="8" className="hc-bg" />
      </g>
    </g>
  ),
  fingerprint: (
    <g>
      <path d="M120 22l48 18v34c0 32-22 54-48 64-26-10-48-32-48-64V40z" className="hc-bg hc-edge" />
      <g>
        <path d="M102 98c-4-10-4-22 2-30a20 20 0 0 1 34 6" className="hc-ln hc-thin" />
        <path
          d="M110 108c-6-10-8-24 0-32a12 12 0 0 1 20 8c0 8 2 16 6 22"
          className="hc-ln hc-thin"
        />
        <path d="M120 84c0 12 2 22 8 30" className="hc-ln hc-thin" />
        <path d="M140 84c2 8 2 14 0 20" className="hc-ln hc-thin" />
      </g>
      <rect x="92" y="62" width="56" height="3" rx="1.5" className="hc-ok hc-scan" />
      <g className="hc-pop hc-d4">
        <circle cx="172" cy="118" r="14" className="hc-ok" />
        <path d="M165 118l5 5 9-10" className="hc-lnw" />
      </g>
    </g>
  ),
  privacy: (
    <g>
      <path d="M84 26l40 14v30c0 28-18 46-40 54-22-8-40-26-40-54V40z" className="hc-p hc-float" />
      <path d="M72 70l9 9 17-18" className="hc-lnw hc-draw" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect
            x="140"
            y={44 + i * 30}
            width="44"
            height="22"
            rx="11"
            className={i === 1 ? "hc-sf" : "hc-ok"}
          />
          <g className={i === 1 ? "" : `hc-switch hc-d${i * 2}`}>
            <circle cx={i === 1 ? 151 : 151} cy={55 + i * 30} r="8" className="hc-bg" />
          </g>
          <rect x="192" y={52 + i * 30} width="24" height="6" rx="3" className="hc-pm" />
        </g>
      ))}
    </g>
  ),
  moon: (
    <g>
      <g className="hc-float">
        <path d="M100 32a44 44 0 1 0 44 58 36 36 0 0 1-44-58z" className="hc-a" />
      </g>
      <circle cx="160" cy="44" r="3" className="hc-s hc-blink" />
      <circle cx="182" cy="66" r="2.5" className="hc-a hc-blink hc-d2" />
      <circle cx="58" cy="44" r="2" className="hc-p hc-blink hc-d4" />
      <g className="hc-wiggle hc-d1">
        <rect x="148" y="82" width="46" height="46" rx="10" className="hc-ok" />
        <Cross x={171} y={105} s={28} className="hc-bg" />
      </g>
      <circle cx="171" cy="105" r="30" className="hc-ln hc-thin hc-ping" />
    </g>
  ),
  badge: (
    <g>
      <path d="M100 104l-12 40 16-8 10 14 6-38zM140 104l12 40-16-8-10 14-6-38z" className="hc-a" />
      <g className="hc-float">
        <circle cx="120" cy="76" r="44" className="hc-p" />
        <circle cx="120" cy="76" r="34" className="hc-lnw hc-thin hc-dash hc-spin" />
        <text x="120" y="76" className="hc-txt hc-op" fontSize="18">
          EU
        </text>
      </g>
      <g className="hc-pop hc-d3">
        <circle cx="176" cy="44" r="14" className="hc-ok" />
        <path d="M169 44l5 5 9-10" className="hc-lnw" />
      </g>
    </g>
  ),
  chat: (
    <g>
      <g className="hc-pop">
        <path
          d="M44 44h96a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10H76l-18 14v-14H44a10 10 0 0 1-10-10V54a10 10 0 0 1 10-10z"
          className="hc-p"
        />
        <rect x="48" y="60" width="70" height="7" rx="3.5" className="hc-op" />
        <rect x="48" y="76" width="48" height="7" rx="3.5" className="hc-op" />
      </g>
      <g className="hc-pop hc-d3">
        <path
          d="M108 92h84a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10h-10v12l-16-12h-58a10 10 0 0 1-10-10v-26a10 10 0 0 1 10-10z"
          className="hc-bg hc-edge"
        />
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={136 + i * 14}
            cy="115"
            r="4.5"
            className={`hc-p hc-dot hc-d${i + 1}`}
          />
        ))}
      </g>
    </g>
  ),
};
