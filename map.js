// Shared MapLibre drawing for the guest page and the print sheet.
// Base map: OpenFreeMap (free, no key), data from OpenStreetMap.
window.MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

window.routeBounds = function () {
  var b = new maplibregl.LngLatBounds();
  window.ROUTE.path.forEach(function (c) { b.extend(c); });
  return b;
};

window.drawRoute = function (map, opts) {
  opts = opts || {};
  var R = window.ROUTE, k = opts.scale || 1;

  // Soften the base map so the route stands out, and make street names easier to read.
  map.getStyle().layers.forEach(function (l) {
    try {
      if (l.type === "symbol" && /highway|road|street|transportation_name/.test(l.id)) {
        map.setPaintProperty(l.id, "text-color", "#3b4448");
        map.setPaintProperty(l.id, "text-halo-color", "#ffffff");
        map.setPaintProperty(l.id, "text-halo-width", 1.6);
      }
      if (l.type === "symbol" && /poi/.test(l.id)) map.setLayoutProperty(l.id, "visibility", "none");
    } catch (e) {}
  });

  // Arrow image for direction markers along the line.
  var s = 48, c = document.createElement("canvas");
  c.width = c.height = s;
  var g = c.getContext("2d");
  g.fillStyle = "#ffffff";
  g.beginPath(); g.moveTo(s * 0.28, s * 0.22); g.lineTo(s * 0.78, s * 0.5); g.lineTo(s * 0.28, s * 0.78); g.lineTo(s * 0.4, s * 0.5); g.closePath(); g.fill();
  map.addImage("route-arrow", { width: s, height: s, data: g.getImageData(0, 0, s, s).data }, { pixelRatio: 2 });

  map.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: R.path } } });
  map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#e8452c", "line-opacity": 0.18, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 14 * k, 18, 34 * k] } });
  map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 9 * k, 18, 20 * k] } });
  map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#e8452c", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 5.5 * k, 18, 13 * k] } });
  map.addLayer({ id: "route-arrows", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 70 * k, "icon-image": "route-arrow", "icon-size": 0.9 * k, "icon-allow-overlap": true, "icon-rotation-alignment": "map" } });

  R.stops.forEach(function (st) {
    var left = st.label === "left";
    var el = document.createElement("div");
    el.className = "stop" + (left ? " l" : "") + (st.end ? " end" : "") + (st.turn ? " turn" : "");
    var dot = document.createElement("b"); dot.textContent = st.key;
    var tag = document.createElement("span");
    var nm = document.createElement("strong"); nm.textContent = st.short || st.name;
    var nt = document.createElement("em"); nt.textContent = st.note;
    tag.append(nm, nt); el.append(dot, tag);
    new maplibregl.Marker({ element: el, anchor: left ? "right" : "left", offset: [left ? 18 : -18, 0] })
      .setLngLat([st.at[1], st.at[0]]).addTo(map);
  });
};

// Point at a distance (metres) along the route; negative counts back from the end.
window.pointAlong = function (path, m) {
  var L2 = function (c) { return new maplibregl.LngLat(c[0], c[1]); };
  var segs = [], total = 0;
  for (var i = 1; i < path.length; i++) { var d = L2(path[i - 1]).distanceTo(L2(path[i])); segs.push(d); total += d; }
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
};
