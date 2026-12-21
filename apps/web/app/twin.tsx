import Geography from "./geography";
import { useId, useState } from "react";
import { Layers, Plus, Minus, LocateFixed } from "lucide-react";
export type Point = number[];
export type Pin = {
  x: number;
  y: number;
  id: string;
  category: string;
  priority: string;
};
export type Plan = {
  routes: {
    line: Point[];
    vehicle: number;
    minutes: number;
    stops: string[];
  }[];
  closed: Point[][];
  km: number;
  baseline: number | null;
  minutes: number;
  unserved: string[];
  risk: Record<string, number>;
  hospitals: number;
  area: number;
  action: string;
};
const px = (x: number) => (x - 80.26) * 6000,
  py = (y: number) => (26.535 - y) * 6000;
const coords = (line: Point[]) =>
  line.map(([x, y]) => px(x) + "," + py(y)).join(" ");
const preview: Pin[] = [
  [80.302, 26.483],
  [80.314, 26.459],
  [80.347, 26.49],
  [80.36, 26.466],
  [80.284, 26.47],
  [80.326, 26.501],
  [80.341, 26.45],
].map(([x, y], i) => ({
  x,
  y,
  id: String(i),
  category: [
    "Missed pickup",
    "Waste buildup",
    "Overflowing bin",
    "Illegal dumping",
    "Street litter",
    "Drain obstruction",
    "Sanitation alert",
  ][i],
  priority: i % 3 ? "Normal" : "High",
}));
const streets = Array.from({ length: 115 }, (_, i) => {
  const x = i * 11 - 170,
    y = Math.sin(i * 113) * 33;
  return (
    "M" +
    x +
    " -250l" +
    y +
    " 360 -12 140 25 460 M-200 " +
    x +
    "l420 " +
    y +
    " 285 -24 500 18"
  );
}).join(" ");
const roads = [
  "M-50 476L187 355 358 302 510 328 901 582",
  "M-10 258L184 270 345 220 562 263 720 242 890 282",
  "M-20 597L205 466 424 406 730 297 870 158",
  "M107 710L282 462 365 331 450 246 507 65",
  "M95 90L239 233 376 379 462 678",
  "M80 390L138 180 314 90 488 172 659 335 704 620",
  "M-10 503L182 544 446 546 874 422",
  "M200 -80L287 126 311 251 610 504 786 680",
];
export default function Twin({
  links = [],
  heat = [],
  pins = preview,
  pick,
  open,
  plan,
  hero = false,
  marker,
}: {
  links?: Point[][];
  heat?: { xy: Point; count: number }[];
  pins?: Pin[];
  pick?: (p: Point) => void;
  open?: (id: string) => void;
  plan?: Plan;
  hero?: boolean;
  marker?: Point;
}) {
  const uid = useId();
  const [zoom, Z] = useState(1),
    [center, C] = useState([420, 330]),
    [label, L] = useState(""),
    [layers, A] = useState(false),
    [hidden, H] = useState<string[]>([]),
    [real, R] = useState(false);
  const [failed, failedMap] = useState(false);
  const show = (s: string) => !hidden.includes(s);
  return (
    <div className={"twin " + (hero ? "heroMap" : "")}>
      {real ? (
        <Geography
          pins={pins}
          pick={pick}
          open={open}
          marker={marker}
          plan={plan}
          fail={() => {
            R(false);
            failedMap(true);
          }}
        />
      ) : (
        <svg
          aria-label="Kanpur demonstration map"
          width="100%"
          height="100%"
          viewBox={[
            center[0] - 420 / zoom,
            center[1] - 330 / zoom,
            840 / zoom,
            660 / zoom,
          ].join(" ")}
          preserveAspectRatio={hero ? "xMidYMid slice" : "xMidYMid meet"}
          onClick={(e) => {
            const svg = e.currentTarget;
            const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              svg.getScreenCTM()!.inverse(),
            );
            const loc = [80.26 + p.x / 6000, 26.535 - p.y / 6000];
            C([p.x, p.y]);
            pick?.(loc);
          }}
        >
          <defs>
            <pattern
              id={uid + "blocks"}
              width="32"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                fill="#282d44"
                d="M1 1h14v8H1zM18 1h13v16H18zM1 12h14v10H1z"
              />
            </pattern>
          </defs>
          <rect x="-500" y="-500" width="2000" height="1800" fill="#181d33" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <clipPath id={uid + "q" + i}>
                <rect
                  x={i % 2 ? 420 : -300}
                  y={i > 1 ? 330 : -400}
                  width="720"
                  height="730"
                />
              </clipPath>
              <g clipPath={"url(#" + uid + "q" + i + ")"}>
                <g transform={"rotate(" + [-22, 22, 14, -31][i] + " 420 330)"}>
                  <rect
                    x="-500"
                    y="-500"
                    width="2000"
                    height="1800"
                    fill={"url(#" + uid + "blocks)"}
                  />
                  <path
                    d={streets}
                    stroke="#494e6a"
                    opacity=".65"
                    fill="none"
                    strokeWidth=".85"
                  />
                </g>
              </g>
            </g>
          ))}
          {roads.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="#777a9a"
              strokeWidth="2"
              opacity=".8"
            />
          ))}
          <path
            d="M-60 6Q197 62 325 20T560 16T761 31T993 160L1100 -300H-90Z"
            fill="#0d2231"
          />
          <path
            d="M-60 6Q197 62 325 20T560 16T761 31T993 160"
            stroke="#27557d"
            strokeWidth="35"
            fill="none"
          />
          <text
            x="584"
            y="28"
            fill="#67b8df"
            fontSize="12"
            transform="rotate(6 584 28)"
            letterSpacing="4"
          >
            GANGA
          </text>
          {plan && (
            <g opacity=".72" stroke="#77909f" strokeWidth={2}>
              {Array.from({ length: 7 }, (_, i) => (
                <path
                  key={i}
                  d={`M60 ${60 + 90 * i}h720 M${60 + 120 * i} 60v540`}
                />
              ))}
            </g>
          )}
          {show("Road closures") &&
            plan?.closed.map((l, i) => (
              <polyline
                key={i}
                points={coords(l)}
                fill="none"
                stroke="#fa8168"
                strokeWidth="5"
              />
            ))}
          {show("Wards") && (
            <path
              stroke="#cdb7fa"
              opacity=".45"
              strokeDasharray="7 6"
              d="M420 80V700M-20 330H900"
            />
          )}
          {[
            ["KAKADEO", 132, 291],
            ["SWAROOP NAGAR", 330, 168],
            ["CIVIL LINES", 597, 302],
            ["FAZALGANJ", 190, 520],
            ["KANPUR", 401, 392],
            ["KIDWAI NAGAR", 512, 555],
          ].map(([s, x, y]) => (
            <text
              key={s}
              x={x}
              y={y}
              fontWeight="600"
              fontSize={s === "KANPUR" ? 24 : 15}
              letterSpacing="2"
              stroke="#102332"
              strokeWidth={4}
              paintOrder="stroke"
              fill="#dbeff7"
            >
              {s}
            </text>
          ))}
          {show("Hospitals") &&
            [
              [300, 150],
              [660, 450],
            ].map(([x, y]) => (
              <text key={x} x={x} y={y} fontSize="24" fill="#7ddaff">
                ✚
              </text>
            ))}
          {hero && (
            <path
              d="M192 312L350 302 398 257 522 270 620 308 600 414 471 390 324 456"
              stroke="#ffc39f"
              strokeDasharray="7 5"
              fill="none"
              strokeWidth="3"
            />
          )}
          {show("Routes") &&
            plan?.routes.map((r) => (
              <polyline
                key={r.vehicle}
                points={coords(r.line)}
                stroke={["", "#47fac4", "#54cafd", "#f2cd68"][r.vehicle]}
                strokeWidth="4"
                fill="none"
              />
            ))}
          {show("Routes") &&
            plan?.routes.map((r) => (
              <g key={"v" + r.vehicle} pointerEvents="none">
                <rect
                  x="-14"
                  y="-10"
                  width="28"
                  height="20"
                  rx="5"
                  fill="#07141e"
                  stroke="#fff"
                />
                <text textAnchor="middle" y="4" fill="#fff" fontSize="11">
                  V{r.vehicle}
                </text>
                <animateMotion
                  dur="24s"
                  repeatCount="indefinite"
                  path={"M" + coords(r.line).split(" ").join(" L")}
                />
              </g>
            ))}
          <g pointerEvents="none">
            {heat.map(({ xy, count }, i) => (
              <circle
                key={i}
                cx={px(xy[0])}
                cy={py(xy[1])}
                r={20 + Math.sqrt(count) * 14}
                fill="#ffad5444"
                stroke="#ffad54"
              />
            ))}
            {links.map((line, i) => (
              <polyline
                key={i}
                points={coords(line)}
                stroke="#71ffe1"
                strokeWidth="4"
                strokeDasharray="7 5"
                fill="none"
              />
            ))}
          </g>
          {show("Reports") &&
            pins.map((p, i) => (
              <g
                key={p.id}
                role="button"
                aria-label={p.category + " " + p.id}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    L(p.category);
                    open?.(p.id);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  L(p.category);
                  open?.(p.id);
                }}
                transform={"translate(" + px(p.x) + " " + py(p.y) + ")"}
                fill={
                  p.priority === "High"
                    ? "#ffad89"
                    : i % 2
                      ? "#7debd6"
                      : "#c3b1ff"
                }
                style={{ cursor: "pointer" }}
              >
                <circle r="31" opacity=".12" />
                <circle
                  r="18"
                  stroke="currentColor"
                  strokeOpacity=".45"
                  fillOpacity=".3"
                />
                <circle r="8" stroke="#102532" strokeWidth="2" />
              </g>
            ))}
          {marker && (
            <circle
              cx={px(marker[0])}
              cy={py(marker[1])}
              fill="#fff"
              stroke="#09c78e"
              strokeWidth="6"
              r="11"
            />
          )}
        </svg>
      )}
      <div className="tools">
        {!real && (
          <>
            <button aria-label="Layers" onClick={() => A(!layers)}>
              <Layers />
            </button>
            <button
              aria-label="Zoom in"
              onClick={() => Z(Math.min(4, zoom + 0.5))}
            >
              <Plus />
            </button>
            <button
              aria-label="Zoom out"
              onClick={() => Z(Math.max(1, zoom - 0.5))}
            >
              <Minus />
            </button>
            <button
              aria-label="Recenter"
              onClick={() => {
                C([420, 330]);
                Z(1);
              }}
            >
              <LocateFixed />
            </button>
          </>
        )}
        {!hero && process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN && (
          <button
            onClick={() => {
              A(false);
              failedMap(false);
              R(!real);
            }}
          >
            {real ? "2D" : "3D"}
          </button>
        )}
      </div>
      {layers && (
        <div className="layer panel">
          {["Reports", "Wards", "Hospitals", "Routes", "Road closures"].map(
            (s) => (
              <label key={s}>
                <input
                  type="checkbox"
                  checked={show(s)}
                  onChange={() =>
                    H(show(s) ? [...hidden, s] : hidden.filter((v) => v !== s))
                  }
                />{" "}
                {s}
              </label>
            ),
          )}
        </div>
      )}
      <span className="maptag" hidden={real}>
        {failed && "Mapbox unavailable · "}
        {real
          ? "Mapbox · report pins"
          : hero
            ? "SEED  /  Illustrative Kanpur network"
            : "SEED geography · approximate wards"}{" "}
        {plan && !hero && " · SIMULATED GPS"} {label && " · " + label}
      </span>
    </div>
  );
}
