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


  // Places, Google Maps style: a coloured dot by type, with the name beside it.
  var font = ["Noto Sans Regular"];
  map.getStyle().layers.some(function (l) {
    var f = l.layout && l.layout["text-font"];
    if (l["source-layer"] === "transportation_name" && Array.isArray(f) && typeof f[0] === "string") { font = f; return true; }
    return false;
  });
  var kind = ["match", ["get", "class"],
    ["restaurant", "cafe", "fast_food", "bakery", "ice_cream", "bar", "pub", "food_court", "beverages", "confectionery"], "#e8710a",
    ["hospital", "pharmacy", "clinic", "doctors", "dentist", "veterinary"], "#d93025",
    ["school", "college", "university", "kindergarten", "library"], "#8d6e63",
    ["bank", "atm", "post", "office", "town_hall"], "#1a8f9e",
    ["place_of_worship"], "#6d4c9f",
    ["park", "garden", "playground", "pitch", "sports_centre", "stadium", "swimming_pool"], "#2e9b4f",
    ["bus", "railway", "fuel", "parking", "car", "car_repair", "taxi"], "#5f6368",
    "#1a73e8"];
  var poiFilter = ["all", ["has", "name"], ["==", ["geometry-type"], "Point"]];
  map.addLayer({ id: "place-dot", type: "circle", source: "openmaptiles", "source-layer": "poi", minzoom: 14, filter: poiFilter,
    paint: { "circle-color": kind, "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 3.5 * k, 17, 5.5 * k], "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 * k } });
  map.addLayer({ id: "place-name", type: "symbol", source: "openmaptiles", "source-layer": "poi", minzoom: 14, filter: poiFilter,
    layout: { "text-field": ["get", "name"], "text-font": font, "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10.5 * k, 17, 13 * k],
      "text-variable-anchor": ["left", "right", "top", "bottom"], "text-radial-offset": 0.6, "text-justify": "auto", "text-max-width": 8,
      "text-padding": 2, "symbol-sort-key": ["coalesce", ["get", "rank"], 50] },
    paint: { "text-color": kind, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });

  map.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: R.path } } });
  map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#e8452c", "line-opacity": 0.18, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 14 * k, 18, 34 * k] } });
  map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 9 * k, 18, 20 * k] } });
  map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#e8452c", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 5.5 * k, 18, 13 * k] } });
  map.addLayer({ id: "route-arrows", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 70 * k, "icon-image": "route-arrow", "icon-size": 0.9 * k, "icon-allow-overlap": true, "icon-rotation-alignment": "map" } });

  // Invisible markers packed along the route so place names never sit on the line.
  map.addImage("route-space", { width: 2, height: 2, data: new Uint8Array(16) });
  map.addLayer({ id: "route-space", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 6, "icon-image": "route-space", "icon-allow-overlap": true, "icon-ignore-placement": false,
      "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 6 * k, 16, 9 * k, 18, 13 * k], "icon-padding": 2 } });
  // Street names stay readable on top of the route (placed before the reserved space).
  map.getStyle().layers.forEach(function (l) {
    if (l["source-layer"] === "transportation_name" && l.type === "symbol") { try { map.moveLayer(l.id); } catch (e) {} }
  });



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
