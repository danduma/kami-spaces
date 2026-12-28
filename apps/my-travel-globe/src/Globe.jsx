import { t } from "./text";
import React, { useRef, useEffect, useState } from "react";
import { geoOrthographic, geoPath, geoGraticule10, geoDistance } from "d3-geo";
import { feature } from "topojson-client";
import atlas from "world-atlas/countries-110m.json";
import { Plus, Minus, LocateFixed } from "lucide-react";
const land = feature(atlas, atlas.objects.countries),
  grid = geoGraticule10();
const clamp = (a, b, c) => Math.min(c, Math.max(a, b));
export default function Globe({ places, focus, open }) {
  const canvas = useRef(),
    drag = useRef(),
    pins = useRef([]);
  const [{ lon, lat, z }, set] = useState({ lon: 15, lat: 25, z: 1 });
  const [size, resize] = useState([0, 0]);
  function reset() {
    set({ lon: focus?.lon ?? 15, lat: focus?.lat ?? 25, z: 1 });
  }
  useEffect(() => {
    if (focus) reset();
  }, [focus?.id]);
  useEffect(() => {
    let ro = new ResizeObserver(([e]) =>
      resize([e.contentRect.width, e.contentRect.height]),
    );
    ro.observe(canvas.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const [w, h] = size,
      c = canvas.current,
      d = Math.min(2, devicePixelRatio),
      ctx = c.getContext("2d");
    if (!ctx || !w || !h) return;
    c.width = w * d;
    c.height = h * d;
    ctx.scale(d, d);
    const x = w / 2,
      y = h / 2,
      r = Math.min(w * 0.437, h * 0.44) * z;
    const proj = geoOrthographic()
        .translate([x, y])
        .scale(r)
        .rotate([-lon, -lat]),
      path = geoPath(proj, ctx);
    function circle(x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
    function gradient(a, b, s, ...colors) {
      let g = ctx.createRadialGradient(a, b, 0, x, y, s);
      colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
      return g;
    }
    for (let i = 0; i < (w * h) / 1700; i++)
      circle(
        ((((Math.sin(i * 53) * 3271) % 1) + 1) % 1) * w,
        ((((Math.sin(i * 19) * 1937) % 1) + 1) % 1) * h,
        i % 6 ? 0.58 : 1,
        "#c2e6ff65",
      );
    ctx.shadowBlur = 36;
    ctx.shadowColor = "#309fff95";
    circle(x, y, r + 1.3, "#9adfff");
    ctx.shadowBlur = 0;
    circle(
      x,
      y,
      r,
      gradient(x - r * 0.5, y - r * 0.62, r, "#428bd5", "#225898", "#123668"),
    );
    ctx.beginPath();
    path(grid);
    ctx.strokeStyle = "#b3e2ff36";
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.beginPath();
    path(land);
    ctx.fillStyle = gradient(
      x - r * 0.45,
      y - r * 0.7,
      r,
      "#c1f1dd",
      "#89cfc4",
      "#4b9da9",
    );
    ctx.fill();
    ctx.strokeStyle = "#1a547780";
    ctx.lineWidth = 0.65;
    ctx.stroke();
    let edge = ctx.createRadialGradient(x, y, r * 0.7, x, y, r);
    edge.addColorStop(0, "#00153300");
    edge.addColorStop(0.86, "#00183355");
    edge.addColorStop(1, "#9edeff88");
    circle(x, y, r, edge);
    pins.current = [];
    for (const p of [...places]
      .reverse()
      .sort(
        (a, b) => Number(a.id === focus?.id) - Number(b.id === focus?.id),
      )) {
      const pt = [p.lon, p.lat];
      if (geoDistance([lon, lat], pt) > Math.PI / 2) continue;
      const [u, v] = proj(pt),
        active = p.id === focus?.id;
      pins.current.push({ u, v, p });
      ctx.shadowColor = "#001c46";
      ctx.shadowBlur = 5;
      circle(u, v, active ? 9 : 5.1, "white");
      ctx.shadowBlur = 0;
      circle(u, v, active ? 6.8 : 3.7, p.visited ? "#ff593f" : "#e7a019");
      if (active) {
        ctx.font = "600 14px system-ui";
        let l = ctx.measureText(p.city).width + 24,
          left = clamp(5, u - l / 2, w - l - 5);
        ctx.fillStyle = "#071d39";
        ctx.beginPath();
        ctx.roundRect(left, v - 50, l, 31, 10);
        ctx.fill();
        ctx.fillStyle = "white";
        ctx.fillText(p.city, left + 12, v - 29);
      }
    }
  }, [lon, lat, z, size, places, focus]);
  function zoom(k) {
    set({ lon, lat, z: clamp(0.8, z * k, 12) });
  }
  return (
    <div className="space">
      <canvas
        ref={canvas}
        aria-label={t("Rotating globe. Drag to explore or use the places list below.")}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, lon, lat };
        }}
        onPointerMove={(e) => {
          let a = drag.current;
          if (!a) return;
          const dx = e.clientX - a.x,
            dy = e.clientY - a.y,
            k = 135 / Math.min(...size) / z;
          if (Math.hypot(dx, dy) > 4) {
            a.moved = true;
            set({
              lon: a.lon - dx * k,
              lat: clamp(-90, a.lat + dy * k, 90),
              z,
            });
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={(e) => {
          if (drag.current && !drag.current.moved) {
            let best = 17,
              hit;
            for (let { u, v, p } of pins.current) {
              let d = Math.hypot(
                u - e.nativeEvent.offsetX,
                v - e.nativeEvent.offsetY,
              );
              if (d <= best) {
                best = d;
                hit = p;
              }
            }
            if (hit) open(hit);
          }
          drag.current = null;
        }}
      />
      <div className="tools">
        {[
          [Plus, t("Zoom in"), () => zoom(1.45)],
          [Minus, t("Zoom out"), () => zoom(0.69)],
          [LocateFixed, t("Recenter"), reset],
        ].map(([Icon, l, f]) => (
          <button key={l} aria-label={l} onClick={f}>
            <Icon size={19} />
          </button>
        ))}
      </div>
      <div className="legend">
        <i />
        {t("Visited or inferred")}
        <i />
        {t("Other")}
      </div>
    </div>
  );
}
