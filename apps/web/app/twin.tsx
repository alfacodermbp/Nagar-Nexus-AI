import { useState, useRef, useEffect } from "react";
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
  pins = preview,
  pick,
  open,
  plan,
  hero = false,
  marker,
}: {
  pins?: Pin[];
  pick?: (p: Point) => void;
  open?: (id: string) => void;
  plan?: Plan;
  hero?: boolean;
  marker?: Point;
}) {
  const [zoom, Z] = useState(1),
    [center, C] = useState([420, 330]),
    [label, L] = useState(""),
    [layers, A] = useState(false),
    [hidden, H] = useState<string[]>([]),
    [real, R] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const show = (s: string) => !hidden.includes(s);
  useEffect(() => {
    if (!real) return;
    let cleanup = () => {},
      alive = true;
    import("mapbox-gl")
      .then(({ default: m }) => {
        if (!alive || !ref.current) return;
        const map = new m.Map({
          container: ref.current,
          accessToken: process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN,
          style: "mapbox://styles/mapbox/dark-v11",
          center: [80.33, 26.48],
          zoom: 12,
          pitch: 45,
        });
        map.on("click", (e) => pick?.([e.lngLat.lng, e.lngLat.lat]));
        map.on("error", () => R(false));
        pins.forEach((p) => {
          const pin = new m.Marker().setLngLat([p.x, p.y]).addTo(map);
          pin.getElement().onclick = () => open?.(p.id);
        });
        cleanup = () => map.remove();
      })
      .catch(() => R(false));
    return () => {
      alive = false;
      cleanup();
    };
  }, [real, pins, open, pick]);
  return (
    <div className={"twin " + (hero ? "heroMap" : "")}>
      {real ? (
        <div ref={ref} className="absolute inset-0" />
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
          preserveAspectRatio="xMidYMid slice"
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
              id="blocks"
              width="32"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                fill="#172e40"
                d="M1 1h14v8H1zM18 1h13v16H18zM1 12h14v10H1z"
              />
            </pattern>
          </defs>
          <rect x="-500" y="-500" width="2000" height="1800" fill="#101f2e" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <clipPath id={"q" + i}>
                <rect
                  x={i % 2 ? 420 : -300}
                  y={i > 1 ? 330 : -400}
                  width="720"
                  height="730"
                />
              </clipPath>
              <g clipPath={"url(#q" + i + ")"}>
                <g transform={"rotate(" + [-22, 22, 14, -31][i] + " 420 330)"}>
                  <rect
                    x="-500"
                    y="-500"
                    width="2000"
                    height="1800"
                    fill="url(#blocks)"
                  />
                  <path
                    d={streets}
                    stroke="#30495c"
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
              stroke="#527185"
              strokeWidth="2"
              opacity=".8"
            />
          ))}
          <path
            d="M-60 16Q197 110 325 59T560 127T761 196T993 425L1100 -300H-90Z"
            fill="#0d2231"
          />
          <path
            d="M-60 16Q197 110 325 59T560 127T761 196T993 425"
            stroke="#12557a"
            strokeWidth="35"
            fill="none"
          />
          <text
            x="584"
            y="112"
            fill="#67b8df"
            fontSize="12"
            transform="rotate(26 584 112)"
            letterSpacing="4"
          >
            GANGA
          </text>
          {show("Wards") && (
            <path
              stroke="#63eccc"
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
              fontSize={s === "KANPUR" ? 22 : 12}
              letterSpacing="2"
              fill="#bad1dd"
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
          {hero && (
            <path
              d="M192 312L350 302 398 257 522 270 620 308 600 414 471 390 324 456"
              stroke="#49fac1"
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
                    ? "#ffb45f"
                    : i % 2
                      ? "#45f6b8"
                      : "#5ddaff"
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
          <button onClick={() => R(!real)}>{real ? "2D" : "3D"}</button>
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
      <span className="maptag">
        {real
          ? "Mapbox · report pins"
          : hero
            ? "SEED  /  Illustrative Kanpur network"
            : "SEED geography · approximate wards"}{" "}
        {plan && " · SIMULATED GPS"} {label && " · " + label}
      </span>
    </div>
  );
}
