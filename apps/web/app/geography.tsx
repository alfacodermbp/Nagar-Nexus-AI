import { useEffect, useRef, useState } from "react";
import type { Map as CityMap } from "mapbox-gl";
import type { Point, Pin, Plan, Position } from "./twin";

type Props = {
  pins: Pin[];
  road: Point[];
  positions: Position[];
  pick?: (p: Point) => void;
  open?: (id: string) => void;
  marker?: Point;
  plan?: Plan;
  fail: () => void;
};
export default function Geography(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props);
  const [map, ready] = useState<CityMap>();
  useEffect(() => {
    callbacks.current = props;
  }, [props]);
  useEffect(() => {
    let disposed = false,
      city: CityMap | undefined;
    const fail = () => {
      if (!disposed) callbacks.current.fail();
    };
    const timeout = setTimeout(fail, 20000);
    import("mapbox-gl")
      .then(({ default: m }) => {
        if (disposed || !container.current) return;
        if (!m.supported()) return fail();
        const instance = new m.Map({
          container: container.current,
          accessToken: process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN,
          style: "mapbox://styles/mapbox/dark-v11",
          center: [80.33, 26.48],
          zoom: 12,
          pitch: 45,
          maxBounds: [
            [80.17, 26.34],
            [80.49, 26.62],
          ],
        });
        city = instance;
        instance.addControl(new m.NavigationControl(), "top-left");
        instance.on("click", (e) => {
          const { lng: x, lat: y } = e.lngLat;
          if (x >= 80.26 && x <= 80.4 && y >= 26.425 && y <= 26.535)
            callbacks.current.pick?.([x, y]);
        });
        instance.on("error", (e) => {
          if (!instance.isStyleLoaded() && !("tile" in e)) fail();
        });
        instance.once("load", () => {
          clearTimeout(timeout);
          if (disposed) return;
          if (instance.getSource("composite"))
            instance.addLayer({
              id: "kanpur-buildings",
              source: "composite",
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 14,
              filter: ["==", "extrude", "true"],
              paint: {
                "fill-extrusion-color": "#b1a2bd",
                "fill-extrusion-opacity": 0.65,
                "fill-extrusion-height": ["get", "height"],
                "fill-extrusion-base": ["get", "min_height"],
              },
            });
          instance.addSource("trips", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          instance.addLayer({
            id: "network",
            type: "line",
            source: "trips",
            paint: { "line-color": ["get", "color"], "line-width": 4 },
          });
          ready(instance);
        });
      })
      .catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      city?.remove();
    };
  }, []);
  const { pins, marker, plan, road, positions } = props;
  useEffect(() => {
    if (!map) return;
    const source = map.getSource("trips") as import("mapbox-gl").GeoJSONSource;
    const lines = [
      { line: road, color: "#ffe188" },
      ...(plan?.closed || []).map((line) => ({ line, color: "#ff725f" })),
      ...(plan?.routes || []).map((r) => ({
        line: r.line,
        color: ["", "#66efc7", "#88cfff", "#ffe18a"][r.vehicle],
      })),
    ];
    source.setData({
      type: "FeatureCollection",
      features: lines
        .filter((l) => l.line.length > 1)
        .map((l) => ({
          type: "Feature",
          properties: { color: l.color },
          geometry: { type: "LineString", coordinates: l.line },
        })),
    });
    let disposed = false;
    const markers: import("mapbox-gl").Marker[] = [];
    import("mapbox-gl").then(({ default: m }) => {
      if (disposed) return;
      for (const f of positions) {
        const pin = new m.Marker({ color: "#71fad1" })
          .setLngLat([f.x, f.y])
          .addTo(map);
        pin.getElement().title = "V" + f.vehicle;
        markers.push(pin);
      }
      for (const p of pins) {
        const pin = new m.Marker({
          color: p.priority === "High" ? "#ff826c" : "#ffbc98",
        })
          .setLngLat([p.x, p.y])
          .addTo(map);
        const el = pin.getElement();
        el.setAttribute("aria-label", p.category + " " + p.id);
        el.setAttribute("role", "button");
        el.tabIndex = 0;
        el.onclick = (e) => {
          e.stopPropagation();
          callbacks.current.open?.(p.id);
        };
        el.onkeydown = (e) => {
          if (e.key === "Enter") callbacks.current.open?.(p.id);
        };
        markers.push(pin);
      }
      if (marker)
        markers.push(
          new m.Marker({ color: "#82f6df" })
            .setLngLat([marker[0], marker[1]])
            .addTo(map),
        );
    });
    return () => {
      disposed = true;
      markers.forEach((p) => p.remove());
    };
  }, [pins, marker, plan, map, road, positions]);
  return (
    <>
      <div ref={container} className="absolute inset-0" />
      <span className="geoLabel">
        {map ? "Mapbox · Kanpur" : "Connecting to Mapbox…"}
        {plan ? " · simulated routes" : ""}
        {props.pick ? " · choose a point within the service area" : ""}
      </span>
    </>
  );
}
