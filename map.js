// Shared MapLibre drawing for the guest page and the print sheet.
// Base map: OpenFreeMap "liberty" (free, no key, shows shops and places), data from OpenStreetMap.
window.MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

var LL = function (c) { return new maplibregl.LngLat(c[0], c[1]); };
var bearing = function (a, b) {
  return Math.atan2((b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI;
};
var angDiff = function (a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

window.routeBounds = function () {
  var b = new maplibregl.LngLatBounds();
  window.ROUTE.path.forEach(function (c) { b.extend(c); });
  return b;
};

// Point at a distance (metres) along the route; negative counts back from the end.
window.pointAlong = pointAlong;
function pointAlong(path, m) {
  var segs = [], total = 0;
  for (var i = 1; i < path.length; i++) { var d = LL(path[i - 1]).distanceTo(LL(path[i])); segs.push(d); total += d; }
  if (m < 0) m = total + m;
  var acc = 0;
  for (var j = 0; j < segs.length; j++) {
    if (acc + segs[j] >= m) {
      var t = (m - acc) / segs[j], a = path[j], b = path[j + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    acc += segs[j];
  }
  return path[path.length - 1];
}

function icon(name, size) {
  var p = {
    "keep-left": "M15 21v-9L8 5M8 5v6M8 5h6",
    "sharp-left": "M17 21V7L6 18M6 18h7M6 18v-7",
    "left": "M16 21v-8a4 4 0 0 0-4-4H5M9 5 5 9l4 4",
    "right": "M8 21v-8a4 4 0 0 1 4-4h7M15 5l4 4-4 4",
    "straight": "M12 21V4M6 10l6-6 6 6"
  }[name] || "M12 21V4M6 10l6-6 6 6";
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="' + p + '"/></svg>';
}

function canvasImage(draw, s) {
  var c = document.createElement("canvas"); c.width = c.height = s;
  var g = c.getContext("2d"); draw(g, s);
  return { width: s, height: s, data: g.getImageData(0, 0, s, s).data };
}

// Area within ~150 m of the route, as small squares (used to show names only near the route).
function corridor(path) {
  var polys = [], last = null;
  path.forEach(function (c, i) {
    var p = LL(c);
    if (last && p.distanceTo(last) < 60 && i < path.length - 1) return;
    last = p;
    var dy = 0.00135, dx = dy / Math.cos(c[1] * Math.PI / 180);
    polys.push([[[c[0] - dx, c[1] - dy], [c[0] + dx, c[1] - dy], [c[0] + dx, c[1] + dy], [c[0] - dx, c[1] + dy], [c[0] - dx, c[1] - dy]]]);
  });
  return { type: "MultiPolygon", coordinates: polys };
}

window.drawRoute = function (map, opts) {
  opts = opts || {};
  var R = window.ROUTE, k = opts.scale || 1;

  // Wedding palette for the base map: ivory ground, soft greens and blues, white roads.
  map.getStyle().layers.forEach(function (l) {
    var sl = l["source-layer"] || "", id = l.id;
    try {
      if (l.type === "background") map.setPaintProperty(id, "background-color", "#efe8da");
      else if (l.type === "fill" && /water/.test(id + sl)) map.setPaintProperty(id, "fill-color", "#d3e1e6");
      else if (l.type === "fill" && /building/.test(id + sl)) { map.setPaintProperty(id, "fill-color", "#efe3cf"); map.setPaintProperty(id, "fill-outline-color", "#e2d2b6"); }
      else if (l.type === "fill" && /park|grass|wood|forest|landcover|landuse/.test(id + sl)) map.setPaintProperty(id, "fill-color", "#e6ead3");
      else if (l.type === "line" && sl === "transportation" && !/rail|path|ferry|transit|tunnel-railway/.test(id)) {
        map.setPaintProperty(id, "line-color", /casing/.test(id) ? "#dccbac" : "#ffffff");
      }
    } catch (e) {}
  });

  // Show every named place in the map data (the default style hides most of them),
  // and make shop, place and street names easy to read.
  var near = corridor(R.path), poiDone = false;
  map.getStyle().layers.forEach(function (l) {
    if (l.type !== "symbol") return;
    try {
      if (l["source-layer"] === "poi") {
        if (/transit|bus|rail/.test(l.id)) return;
        if (poiDone) { map.setLayoutProperty(l.id, "visibility", "none"); return; }
        poiDone = true;
        map.setLayerZoomRange(l.id, 14, 24);
        map.setFilter(l.id, ["all", ["==", ["geometry-type"], "Point"], ["has", "name"], ["within", near]]);
        map.setLayoutProperty(l.id, "symbol-sort-key", ["coalesce", ["get", "rank"], 30]);
        map.setLayoutProperty(l.id, "text-size", ["interpolate", ["linear"], ["zoom"], 14, 11.5 * k, 17, 14 * k]);
        map.setLayoutProperty(l.id, "text-max-width", 8);
        map.setLayoutProperty(l.id, "text-optional", true);
        map.setLayoutProperty(l.id, "text-padding", 1);
        map.setPaintProperty(l.id, "text-color", "#6b4a1a");
        map.setPaintProperty(l.id, "text-halo-width", 1.8);
        map.setPaintProperty(l.id, "text-halo-color", "#ffffff");
      } else if (l["source-layer"] === "transportation_name") {
        map.setPaintProperty(l.id, "text-color", "#22292c");
        map.setPaintProperty(l.id, "text-halo-color", "#ffffff");
        map.setPaintProperty(l.id, "text-halo-width", 2);
      } else if (l["source-layer"] === "place") {
        map.setPaintProperty(l.id, "text-color", "#7a1325");
      }
    } catch (e) {}
  });
  ["building-3d"].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none"); });

  // Bold chevron arrows showing the direction of travel
  map.addImage("route-arrow", canvasImage(function (g, s) {
    g.lineJoin = "round"; g.lineCap = "round";
    var path = function () { g.beginPath(); g.moveTo(s * .3, s * .2); g.lineTo(s * .7, s * .5); g.lineTo(s * .3, s * .8); };
    g.strokeStyle = "#3d0710"; g.lineWidth = s * .26; path(); g.stroke();
    g.strokeStyle = "#f3d27a"; g.lineWidth = s * .13; path(); g.stroke();
  }, 64), { pixelRatio: 2 });
  map.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: R.path } } });
  // Soft bright band along the route so nearby streets stand out and the rest fades back.
  var firstRoad = (map.getStyle().layers.find(function (l) { return l["source-layer"] === "transportation"; }) || {}).id;
  var mpp = 156543.03 * Math.cos(22.48 * Math.PI / 180); // metres per pixel at zoom 0
  map.addLayer({ id: "route-band", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ffffff", "line-opacity": 0.85, "line-blur": ["interpolate", ["exponential", 2], ["zoom"], 10, 60 / mpp * 1024, 20, 60 / mpp * 1048576],
      "line-width": ["interpolate", ["exponential", 2], ["zoom"], 10, 320 / mpp * 1024, 20, 320 / mpp * 1048576] } }, firstRoad);

  map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#b8862b", "line-opacity": 0.35, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 14 * k, 18, 34 * k] } });
  map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 9 * k, 18, 20 * k] } });
  map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#7a1325", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 5.5 * k, 18, 13 * k] } });
  map.addLayer({ id: "route-arrows", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 90 * k, "icon-image": "route-arrow", "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.6 * k, 16, 0.85 * k, 18, 1.1 * k], "icon-allow-overlap": true, "icon-rotation-alignment": "map" } });

  // Stops: map pins whose tip sits exactly on the route
  R.stops.forEach(function (st) {
    var left = st.label === "left";
    var color = st.end ? "#7a1325" : st.turn ? "#b8862b" : "#4a0b16";
    var el = document.createElement("div");
    el.className = "stop" + (left ? " l" : "") + (st.end ? " end" : "") + (st.turn ? " turn" : "");
    el.innerHTML = '<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 50C20 50 37 30 37 18A17 17 0 0 0 3 18C3 30 20 50 20 50Z" fill="' + color + '" stroke="#f3d27a" stroke-width="3"/></svg>';
    var dot = document.createElement("b"); dot.textContent = st.key;
    var tag = document.createElement("span");
    var nm = document.createElement("strong"); nm.textContent = st.short || st.name;
    var nt = document.createElement("em"); nt.textContent = st.note;
    tag.append(nm, nt); el.append(dot, tag);
    new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([st.at[1], st.at[0]]).addTo(map);
  });

  // Turn callouts
  (R.turns || []).forEach(function (t) {
    var p = t.at ? [t.at[1], t.at[0]] : pointAlong(R.path, t.m);
    var left = t.label === "left";
    var el = document.createElement("div");
    el.className = "turn-call" + (left ? " l" : "");
    el.innerHTML = '<i>' + icon(t.icon, 22) + '</i>';
    var s = document.createElement("span"); s.textContent = t.text; el.appendChild(s);
    new maplibregl.Marker({ element: el, anchor: left ? "right" : "left", offset: [left ? -14 : 14, 0] }).setLngLat(p).addTo(map);
  });

  // Landmarks you add by hand in route.js
  (R.landmarks || []).forEach(function (lm) {
    var el = document.createElement("div"); el.className = "landmark";
    var d = document.createElement("i"); var s = document.createElement("span"); s.textContent = lm.name;
    el.append(d, s);
    new maplibregl.Marker({ element: el, anchor: "left", offset: [-6, 0] }).setLngLat([lm.at[1], lm.at[0]]).addTo(map);
  });

};
