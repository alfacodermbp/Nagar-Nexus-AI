import Geography from "./geography";
import { useEffect, useState } from "react";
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
type BaseMap = {
  streets: string;
  roads: string;
  water: string;
  rivers: string;
  drains: string;
  wards: string;
  hospitals: [number, number, string][];
  date: string;
};
let dataset: Promise<BaseMap> | undefined;
export type Position = {
  id: string;
  at: number;
  vehicle: number;
  x: number;
  y: number;
  accuracy: number;
};
export default function Twin({
  road = [],
  positions = [],
  links = [],
  heat = [],
  pins = preview,
  pick,
  open,
  plan,
  hero = false,
  marker,
  lightMap = false,
}: {
  road?: Point[];
  positions?: Position[];
  links?: Point[][];
  heat?: { xy: Point; count: number }[];
  pins?: Pin[];
  pick?: (p: Point) => void;
  open?: (id: string) => void;
  plan?: Plan;
  hero?: boolean;
  marker?: Point;
  lightMap?: boolean;
}) {
  const [geo, setGeo] = useState<BaseMap>();
  const [missing, failedGeo] = useState(false);
  useEffect(() => {
    dataset ??= fetch("/kanpur.json").then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    });
    dataset.then(setGeo).catch(() => {
      dataset = undefined;
      failedGeo(true);
    });
  }, []);
  const [zoom, Z] = useState(1),
    [center, C] = useState([420, 330]),
    [label, L] = useState(""),
    [layers, A] = useState(false),
    [hidden, H] = useState<string[]>(["Hospitals"]),
    [real, R] = useState(false);
  const [failed, failedMap] = useState(false);
  const show = (s: string) => !hidden.includes(s);
  return (
    <div className={"twin " + (hero ? "heroMap" : "")}>
      {real ? (
        <Geography
          road={road}
          positions={positions}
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
            if (p.x < 0 || p.y < 0 || p.x > 840 || p.y > 660) return;
            C([p.x, p.y]);
            pick?.(loc);
          }}
        >
          <rect
            x="-500"
            y="-500"
            width="2000"
            height="1800"
            fill={lightMap ? "#f2f1ec" : "#0b2238"}
          />
          {geo && (
            <g fill="none" strokeLinejoin="round" strokeLinecap="round">
              <path
                stroke={lightMap ? "#cbd5e1" : "#324659"}
                strokeWidth=".98"
                d={geo.streets}
              />
              <path
                stroke={lightMap ? "#94a3b8" : "#6c8195"}
                strokeWidth="1.85"
                d={geo.roads}
              />
              <path
                stroke={lightMap ? "#93c5fd" : "#2373a2"}
                strokeWidth="12"
                d={geo.rivers}
              />
              <path
                stroke={lightMap ? "#60a5fa" : "#3993bc"}
                strokeWidth="2"
                d={geo.water}
              />
              <path
                stroke={lightMap ? "#0969c7" : "#54e8f9"}
                strokeWidth="5"
                d={geo.drains}
              />
              {show("Wards") && (
                <path
                  stroke={lightMap ? "#64748b" : "#c6a7f8"}
                  strokeOpacity={lightMap ? ".45" : ".52"}
                  strokeDasharray="4 5"
                  d={geo.wards}
                />
              )}
            </g>
          )}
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
          {show("Hospitals") &&
            geo?.hospitals.map(([x, y, n], i) => (
              <g key={i} transform={"translate(" + px(x) + " " + py(y) + ")"}>
                <title>{n}</title>
                <path d="M0 -4v8M-4 0h8" stroke="#86d5ff" strokeWidth="2.2" />
              </g>
            ))}
          {road.length > 1 && (
            <polyline
              points={coords(road)}
              stroke="#ffe188"
              strokeWidth="4"
              fill="none"
            />
          )}
          {positions.map((f) => (
            <g
              key={f.id}
              transform={"translate(" + px(f.x) + " " + py(f.y) + ")"}
            >
              <circle r="15" fill="#71fad1" />
              <text textAnchor="middle" y="4" fontSize="12" fill="#061832">
                V{f.vehicle}
              </text>
            </g>
          ))}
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
                  lightMap
                    ? p.priority === "High"
                      ? "#f28a24"
                      : i % 2
                        ? "#8954e8"
                        : "#0969c7"
                    : p.priority === "High"
                      ? "#ffad89"
                      : i % 2
                        ? "#7debd6"
                        : "#c3b1ff"
                }
                style={{ cursor: "pointer" }}
              >
                <circle r="31" opacity={lightMap ? ".16" : ".12"} />
                <circle
                  r="18"
                  stroke="currentColor"
                  strokeOpacity={lightMap ? ".5" : ".45"}
                  fillOpacity={lightMap ? ".24" : ".3"}
                />
                <circle
                  r="8"
                  stroke={lightMap ? "#ffffff" : "#102532"}
                  strokeWidth="2"
                />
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
        {geo ? (
          <>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap
            </a>{" "}
            ·{" "}
            <a
              href="https://github.com/datameet/Municipal_Spatial_Data/tree/master/Kanpur"
              target="_blank"
              rel="noreferrer"
            >
              DataMeet · historical wards
            </a>
          </>
        ) : missing ? (
          "Map unavailable"
        ) : (
          "Loading Kanpur…"
        )}
        {plan && " · SIMULATED GRID"} {label && " · " + label}
      </span>
    </div>
  );
}
