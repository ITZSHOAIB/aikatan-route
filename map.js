// Shared MapLibre drawing for the guest page and the print sheet.
// Base map: OpenFreeMap (free, no key), data from OpenStreetMap.
window.MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

window.routeBounds = function () {
  var b = new maplibregl.LngLatBounds();
  window.ROUTE.path.forEach(function (c) { b.extend(c); });
  return b;
};

// Multiply a style's text-size (number, zoom curve or stops) by f.
function scaleSize(v, f) {
  if (typeof v === "number") return v * f;
  if (Array.isArray(v) && (v[0] === "interpolate" || v[0] === "step")) {
    var out = v.slice(), start = v[0] === "interpolate" ? 4 : 2;
    for (var i = start; i < out.length; i += 2) if (typeof out[i] === "number") out[i] *= f;
    return out;
  }
  if (v && Array.isArray(v.stops)) return { base: v.base, stops: v.stops.map(function (s) { return [s[0], s[1] * f]; }) };
  return v;
}

window.drawRoute = function (map, opts) {
  opts = opts || {};
  var R = window.ROUTE, k = opts.scale || 1;
  var tk = opts.text || 1;
  if (tk !== 1) map.getStyle().layers.forEach(function (l) {
    if (l.type !== "symbol" || !l.layout || l.layout["text-size"] === undefined) return;
    try { map.setLayoutProperty(l.id, "text-size", scaleSize(l.layout["text-size"], tk)); } catch (e) {}
  });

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

  // Bold chevron arrows showing the direction of travel.
  var s = 64, c = document.createElement("canvas");
  c.width = c.height = s;
  var g = c.getContext("2d");
  g.lineJoin = "round"; g.lineCap = "round";
  var chev = function () { g.beginPath(); g.moveTo(s * 0.32, s * 0.2); g.lineTo(s * 0.68, s * 0.5); g.lineTo(s * 0.32, s * 0.8); };
  g.strokeStyle = "#9c2a14"; g.lineWidth = s * 0.24; chev(); g.stroke();
  g.strokeStyle = "#ffffff"; g.lineWidth = s * 0.12; chev(); g.stroke();
  map.addImage("route-arrow", { width: s, height: s, data: g.getImageData(0, 0, s, s).data }, { pixelRatio: 2 });


  // Places, Google Maps style: a coloured dot by type, with the name beside it.
  var font = ["Noto Sans Regular"];
  map.getStyle().layers.some(function (l) {
    var f = l.layout && l.layout["text-font"];
    if (l["source-layer"] === "transportation_name" && Array.isArray(f) && typeof f[0] === "string") { font = f; return true; }
    return false;
  });
  // Place types: [classes, colour]. Dot and name are drawn together, so no dot appears without its name.
  var KINDS = [
    [["restaurant", "cafe", "fast_food", "bakery", "ice_cream", "bar", "pub", "food_court", "beverages", "confectionery"], "#e8710a"],
    [["hospital", "pharmacy", "clinic", "doctors", "dentist", "veterinary"], "#d93025"],
    [["school", "college", "university", "kindergarten", "library"], "#8d6e63"],
    [["bank", "atm", "post", "office", "town_hall"], "#1a8f9e"],
    [["place_of_worship"], "#6d4c9f"],
    [["park", "garden", "playground", "pitch", "sports_centre", "stadium", "swimming_pool"], "#2e9b4f"],
    [["bus", "railway", "fuel", "parking", "car", "car_repair", "taxi"], "#5f6368"]
  ];
  var dotImg = function (color) {
    var s = 32, c = document.createElement("canvas"); c.width = c.height = s;
    var g = c.getContext("2d");
    g.fillStyle = "#fff"; g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, 7); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 5, 0, 7); g.fill();
    return { width: s, height: s, data: g.getImageData(0, 0, s, s).data };
  };
  var kind = ["match", ["get", "class"]], icon = ["match", ["get", "class"]];
  KINDS.forEach(function (kd, i) { map.addImage("dot" + i, dotImg(kd[1]), { pixelRatio: 2 }); kind.push(kd[0], kd[1]); icon.push(kd[0], "dot" + i); });
  map.addImage("dotx", dotImg("#1a73e8"), { pixelRatio: 2 });
  kind.push("#1a73e8"); icon.push("dotx");
  var label = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name"]];
  var localScript = ["any"].concat(["\u093e", "\u093f", "\u0947", "\u094d", "\u09be", "\u09bf", "\u09c7", "\u09cd"].map(function (ch) { return ["in", ch, label]; }));
  var poiFilter = ["all", ["has", "name"], ["==", ["geometry-type"], "Point"], ["within", corridor(R.path, 80)], ["!", localScript]];
  map.addLayer({ id: "place-name", type: "symbol", source: "openmaptiles", "source-layer": "poi", minzoom: 13, filter: poiFilter,
    layout: { "icon-image": icon, "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.55 * tk, 17, 0.8 * tk],
      "text-field": label, "text-font": font, "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10.5 * tk, 17, 13 * tk],
      "text-variable-anchor": ["left", "right", "top-left", "top-right", "bottom-left", "bottom-right"], "text-radial-offset": 0.75, "text-justify": "auto", "text-max-width": 8,
      "text-padding": 2, "text-optional": false, "icon-optional": false, "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["coalesce", ["get", "rank"], 50] },
    paint: { "text-color": kind, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });

  map.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: R.path } } });
  map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#e8452c", "line-opacity": 0.18, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 14 * k, 18, 34 * k] } });
  map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 9 * k, 18, 20 * k] } });
  map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#e8452c", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 5.5 * k, 18, 13 * k] } });
  map.addLayer({ id: "route-arrows", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 60 * k, "icon-image": "route-arrow", "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.55 * k, 16, 0.8 * k, 18, 1.05 * k], "icon-allow-overlap": true, "icon-rotation-alignment": "map" } });

  // Street names and place names sit on top of the route line.
  map.getStyle().layers.forEach(function (l) {
    if (l["source-layer"] === "transportation_name" && l.type === "symbol") { try { map.moveLayer(l.id); } catch (e) {} }
  });
  map.moveLayer("place-name");
  // The route line reserves exactly its own width, so place dots and names sit beside it, never on it.
  map.addImage("route-space", { width: 2, height: 2, data: new Uint8Array(16) });
  map.addLayer({ id: "route-space", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 3, "icon-image": "route-space", "icon-allow-overlap": true, "icon-ignore-placement": false, "icon-padding": 0,
      "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 3.6 * k, 18, 8 * k] } });
  map._stops = R.stops.map(function (st) {
    var s = { st: st, side: st.label || "right", marker: null };
    placeStop(map, s);
    return s;
  });
  window.drawStepBadges(map);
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

// Numbered badges on the map for steps that are not stops (e.g. "1" at the fork).
window.drawStepBadges = function (map) {
  var R = window.ROUTE;
  R.steps.forEach(function (s) {
    if (!s.focus || s.focus.m === undefined) return;
    var el = document.createElement("div"); el.className = "stepnum"; el.textContent = s.mark;
    new maplibregl.Marker({ element: el }).setLngLat(window.pointAlong(R.path, s.focus.m)).addTo(map);
  });
};

// Area within about r metres of the route, as small squares (for showing names only along the path).
function corridor(path, r) {
  var polys = [], last = null, dy = r / 111320;
  path.forEach(function (c, i) {
    var p = new maplibregl.LngLat(c[0], c[1]);
    if (last && p.distanceTo(last) < r * 0.6 && i < path.length - 1) return;
    last = p;
    var dx = dy / Math.cos(c[1] * Math.PI / 180);
    polys.push([[[c[0] - dx, c[1] - dy], [c[0] + dx, c[1] - dy], [c[0] + dx, c[1] + dy], [c[0] - dx, c[1] + dy], [c[0] - dx, c[1] - dy]]]);
  });
  return { type: "MultiPolygon", coordinates: polys };
}

// Small squares around each stop, so place names do not crowd the stop labels.
function nearStops(stops, r) {
  var dy = r / 111320;
  return { type: "MultiPolygon", coordinates: stops.map(function (s) {
    var y = s.at[0], x = s.at[1], dx = dy / Math.cos(y * Math.PI / 180);
    return [[[x - dx, y - dy], [x + dx, y - dy], [x + dx, y + dy], [x - dx, y + dy], [x - dx, y - dy]]];
  }) };
}

// Draw (or redraw) one stop with its label on the chosen side.
var D = 24, Q = 17;
var SIDES = {
  right:      { anchor: "left",         offset: [D, 0] },
  left:       { anchor: "right",        offset: [-D, 0] },
  up:         { anchor: "bottom",       offset: [0, -D] },
  down:       { anchor: "top",          offset: [0, D] },
  upright:    { anchor: "bottom-left",  offset: [Q, -Q] },
  upleft:     { anchor: "bottom-right", offset: [-Q, -Q] },
  downright:  { anchor: "top-left",     offset: [Q, Q] },
  downleft:   { anchor: "top-right",    offset: [-Q, Q] }
};
function placeStop(map, s) {
  var st = s.st, side = SIDES[s.side] || SIDES.right, cls = "stop" + (st.end ? " end" : "") + (st.turn ? " turn" : "");
  if (!s.dot) {
    var d = document.createElement("div"); d.className = cls + " dot";
    var b = document.createElement("b"); b.textContent = st.key; d.appendChild(b);
    s.dot = new maplibregl.Marker({ element: d }).setLngLat([st.at[1], st.at[0]]).addTo(map);
  }
  if (s.marker) s.marker.remove();
  var el = document.createElement("div"); el.className = cls + " lab";
  var tag = document.createElement("span");
  var t = (window.LANG === "bn" && st.bn) ? st.bn : st;
  var nm = document.createElement("strong"); nm.textContent = t.short || t.name;
  tag.appendChild(nm);
  if (t.note) { var nt = document.createElement("em"); nt.textContent = t.note; tag.appendChild(nt); }
  el.appendChild(tag);
  s.marker = new maplibregl.Marker({ element: el, anchor: side.anchor, offset: side.offset })
    .setLngLat([st.at[1], st.at[0]]).addTo(map);
  s.dot.getElement().style.zIndex = 3;
}

// Fit the route so every stop label and badge sits fully inside the map.
// Hide place names that sit under the A-D stop labels (those labels are drawn over the map).
function hideCovered(map) {
  if (!map.getLayer("place-name")) return;
  var el = map.getContainer(), box = el.getBoundingClientRect();
  var sx = (el.offsetWidth || box.width) / (box.width || 1), sy = (el.offsetHeight || box.height) / (box.height || 1);
  var names = {};
  (map._stops || []).forEach(function (s) {
    [s.marker, s.dot].forEach(function (mk) {
      if (!mk) return;
      var r = mk.getElement().firstElementChild.getBoundingClientRect(), pad = 4;
      var bbox = [[(r.left - box.left - pad) * sx, (r.top - box.top - pad) * sy], [(r.right - box.left + pad) * sx, (r.bottom - box.top + pad) * sy]];
      map.queryRenderedFeatures(bbox, { layers: ["place-name"] }).forEach(function (f) { if (f.properties.name) names[f.properties.name] = 1; });
    });
  });
  var list = Object.keys(names);
  if (!list.length) return;
  var base = map._placeFilter || (map._placeFilter = map.getFilter("place-name"));
  map.setFilter("place-name", ["all", base, ["!", ["in", ["get", "name"], ["literal", list]]]]);
}

window.fitWithLabels = function (map, pad) {
  // The route comes first: fit it tightly, flip labels that would run off the edge,
  // and only widen the framing if a label cannot fit on either side.
  var p = { top: pad.top, bottom: pad.bottom, left: pad.left, right: pad.right }, mg = 8;
  var fit = function () { map.fitBounds(window.routeBounds(), { padding: p, duration: 0, bearing: map.getBearing() }); };
  var box = function () { return map.getContainer().getBoundingClientRect(); };
  var over = function (el) {
    var b = box(), r = el.getBoundingClientRect();
    return { L: b.left + mg - r.left, R: r.right - (b.right - mg), T: b.top + mg - r.top, B: r.bottom - (b.bottom - mg) };
  };
  fit();
  arrangeStops(map);
  for (var n = 0; n < 4; n++) {
    var L = 0, R = 0, T = 0, B = 0;
    map.getContainer().querySelectorAll(".stop span, .stop b, .stepnum, .turn-call").forEach(function (el) {
      var o = over(el); L = Math.max(L, o.L); R = Math.max(R, o.R); T = Math.max(T, o.T); B = Math.max(B, o.B);
    });
    if (L <= 0 && R <= 0 && T <= 0 && B <= 0) break;
    var c = map.getContainer(), f = (c.offsetWidth || 1) / (box().width || 1);
    p.left += Math.max(0, L) * f; p.right += Math.max(0, R) * f; p.top += Math.max(0, T) * f; p.bottom += Math.max(0, B) * f;
    fit();
    arrangeStops(map);
  }
  map.once("idle", function () { hideCovered(map); });
  return p;
};

// Put each stop label on the side (left, right, above, below) where it stays inside the map
// and does not cover another stop or its label.
function arrangeStops(map) {
  var stops = map._stops || [], box = map.getContainer().getBoundingClientRect(), mg = 8;
  var area = function (a, b) {
    var w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  };
  var outside = function (r) {
    return Math.max(0, box.left + mg - r.left) + Math.max(0, r.right - box.right + mg) + Math.max(0, box.top + mg - r.top) + Math.max(0, r.bottom - box.bottom + mg);
  };
  // Points every few pixels along the route, in page coordinates.
  var pts = [], path = window.ROUTE.path, el = map.getContainer();
  var sx = box.width / (el.offsetWidth || box.width), sy = box.height / (el.offsetHeight || box.height);
  for (var i = 0; i < path.length; i++) {
    var p = map.project(path[i]), q = { x: p.x * sx + box.left, y: p.y * sy + box.top };
    if (pts.length) {
      var last = pts[pts.length - 1], dx = q.x - last.x, dy = q.y - last.y, n = Math.floor(Math.hypot(dx, dy) / 4);
      for (var k = 1; k < n; k++) pts.push({ x: last.x + dx * k / n, y: last.y + dy * k / n });
    }
    pts.push(q);
  }
  var onRoute = function (r) {
    var c = 0, pad = 9;
    pts.forEach(function (t) { if (t.x > r.left - pad && t.x < r.right + pad && t.y > r.top - pad && t.y < r.bottom + pad) c++; });
    return c;
  };
  var dots = stops.map(function (o) { return o.dot.getElement().querySelector("b").getBoundingClientRect(); });
  var placed = [];
  stops.forEach(function (s) {
    var pref = s.st.label || "right", best = null;
    Object.keys(SIDES).forEach(function (side) {
      s.side = side; placeStop(map, s);
      var r = s.marker.getElement().querySelector("span").getBoundingClientRect();
      var cost = outside(r) * 400 + onRoute(r) * 600;
      placed.concat(dots).forEach(function (q) { cost += area(r, q) * 4; });
      if (side !== pref) cost += side.length > 5 ? 60 : 40;
      if (!best || cost < best.cost) best = { side: side, cost: cost };
    });
    s.side = best.side; placeStop(map, s);
    placed.push(s.marker.getElement().querySelector("span").getBoundingClientRect());
  });
}

// Shared setup for the print layouts.
window.printMap = function (container, o) {
  o = o || {};
  var map = new maplibregl.Map({ container: container, style: window.MAP_STYLE, bounds: window.routeBounds(),
    fitBoundsOptions: { padding: 80, bearing: o.bearing || 0 }, bearing: o.bearing || 0,
    interactive: false, attributionControl: { compact: false }, preserveDrawingBuffer: true,
    pixelRatio: Math.max(window.devicePixelRatio || 1, 3), fadeDuration: 0 });
  map.on("load", function () {
    window.drawRoute(map, { scale: o.scale || 1, text: o.text || 1.4 });
    requestAnimationFrame(function () { window.fitWithLabels(map, o.pad || { top: 36, bottom: 36, left: 36, right: 36 }); });
  });
  return map;
};

window.printQR = function (el, color) {
  var target = new URLSearchParams(location.search).get("qr") || new URL("./", location.href).href;
  var q = qrcode(0, "M"); q.addData(target); q.make();
  el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }).replace(/fill="black"|fill="#000000"/g, 'fill="' + (color || "#141a1c") + '"');
  return target;
};

window.printReady = function (maps, status, button) {
  var left = maps.length, done = function () { status.textContent = "Map ready"; };
  maps.forEach(function (m) { m.once("idle", function () { if (--left <= 0) done(); }); });
  button.addEventListener("click", function () {
    if (maps.every(function (m) { return m.loaded(); })) window.print();
    else { status.textContent = "Waiting for the map\u2026"; var w = maps.length;
      maps.forEach(function (m) { m.once("idle", function () { if (--w <= 0) setTimeout(function () { window.print(); }, 300); }); }); }
  });
};

// Redraw the stop labels (e.g. after switching language).
window.relabel = function (map) { (map._stops || []).forEach(function (s) { placeStop(map, s); }); };
