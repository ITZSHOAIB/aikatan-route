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

window.drawRoute = function (map, opts) {
  opts = opts || {};
  var R = window.ROUTE, k = opts.scale || 1;

  // Show every named place in the map data (the default style hides most of them),
  // and make shop, place and street names easy to read.
  var poiDone = false;
  map.getStyle().layers.forEach(function (l) {
    if (l.type !== "symbol") return;
    try {
      if (l["source-layer"] === "poi") {
        if (/transit|bus|rail/.test(l.id)) return;
        if (poiDone) { map.setLayoutProperty(l.id, "visibility", "none"); return; }
        poiDone = true;
        map.setLayerZoomRange(l.id, 14, 24);
        map.setFilter(l.id, ["all", ["==", ["geometry-type"], "Point"], ["has", "name"]]);
        map.setLayoutProperty(l.id, "symbol-sort-key", ["coalesce", ["get", "rank"], 30]);
        map.setLayoutProperty(l.id, "text-size", ["interpolate", ["linear"], ["zoom"], 14, 11.5 * k, 17, 14 * k]);
        map.setLayoutProperty(l.id, "text-max-width", 8);
        map.setLayoutProperty(l.id, "text-optional", true);
        map.setLayoutProperty(l.id, "text-padding", 1);
        map.setPaintProperty(l.id, "text-color", "#5b3a12");
        map.setPaintProperty(l.id, "text-halo-width", 1.8);
        map.setPaintProperty(l.id, "text-halo-color", "#ffffff");
      } else if (l["source-layer"] === "transportation_name") {
        map.setPaintProperty(l.id, "text-color", "#22292c");
        map.setPaintProperty(l.id, "text-halo-color", "#ffffff");
        map.setPaintProperty(l.id, "text-halo-width", 2);
      } else if (l["source-layer"] === "place") {
        map.setPaintProperty(l.id, "text-color", "#0e4f52");
      }
    } catch (e) {}
  });
  ["building-3d"].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none"); });

  // Bold chevron arrows showing the direction of travel
  map.addImage("route-arrow", canvasImage(function (g, s) {
    g.lineJoin = "round"; g.lineCap = "round";
    var path = function () { g.beginPath(); g.moveTo(s * .3, s * .2); g.lineTo(s * .7, s * .5); g.lineTo(s * .3, s * .8); };
    g.strokeStyle = "#0b2f80"; g.lineWidth = s * .26; path(); g.stroke();
    g.strokeStyle = "#ffffff"; g.lineWidth = s * .13; path(); g.stroke();
  }, 64), { pixelRatio: 2 });
  map.addImage("no-entry", canvasImage(function (g, s) {
    g.fillStyle = "#fff"; g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, 7); g.fill();
    g.fillStyle = "#c8102e"; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 4, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.fillRect(s * .22, s * .42, s * .56, s * .16);
  }, 48), { pixelRatio: 2 });

  // Wrong turns (filled in once the street data has loaded)
  map.addSource("wrong", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({ id: "wrong-line", type: "line", source: "wrong", filter: ["==", "$type", "LineString"],
    layout: { "line-cap": "round" },
    paint: { "line-color": "#c8102e", "line-opacity": 0.75, "line-width": 3.5 * k, "line-dasharray": [1.2, 1.2] } });
  map.addLayer({ id: "wrong-sign", type: "symbol", source: "wrong", filter: ["==", "$type", "Point"],
    layout: { "icon-image": "no-entry", "icon-size": 0.8 * k, "icon-allow-overlap": true, "icon-ignore-placement": true } });

  map.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: R.path } } });
  map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#1a56db", "line-opacity": 0.2, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 14 * k, 18, 34 * k] } });
  map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 9 * k, 18, 20 * k] } });
  map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#1a56db", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 5.5 * k, 18, 13 * k] } });
  map.addLayer({ id: "route-arrows", type: "symbol", source: "route",
    layout: { "symbol-placement": "line", "symbol-spacing": 55 * k, "icon-image": "route-arrow", "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.6 * k, 16, 0.85 * k, 18, 1.1 * k], "icon-allow-overlap": true, "icon-rotation-alignment": "map" } });

  // Stops: map pins whose tip sits exactly on the route
  R.stops.forEach(function (st) {
    var left = st.label === "left";
    var color = st.end ? "#1a56db" : st.turn ? "#0e4f52" : "#141a1c";
    var el = document.createElement("div");
    el.className = "stop" + (left ? " l" : "") + (st.end ? " end" : "") + (st.turn ? " turn" : "");
    el.innerHTML = '<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 50C20 50 37 30 37 18A17 17 0 0 0 3 18C3 30 20 50 20 50Z" fill="' + color + '" stroke="#fff" stroke-width="3"/></svg>';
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

  var done = false;
  map.on("idle", function () { if (!done) { done = true; markWrongTurns(map); } });
};

// Find every side road that meets the route and mark it as a turn not to take.
function markWrongTurns(map) {
  var R = window.ROUTE, path = R.path, n = path.length;
  var pts = path.map(LL);
  var seg = [0];
  for (var i = 1; i < n; i++) seg.push(seg[i - 1] + pts[i - 1].distanceTo(pts[i]));
  var total = seg[n - 1];

  function routeDir(j, dir) {
    var k2 = j;
    while (k2 + dir >= 0 && k2 + dir < n && Math.abs(seg[k2] - seg[j]) < 14) k2 += dir;
    return k2 === j ? null : bearing(pts[j], pts[k2]);
  }

  var feats;
  try {
    feats = map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation",
      filter: ["match", ["get", "class"], ["primary", "secondary", "tertiary", "minor", "service", "trunk"], true, false] });
  } catch (e) { map._wrongDone = true; return; }

  var bb = window.routeBounds(), pad = 0.0008;
  var minX = bb.getWest() - pad, maxX = bb.getEast() + pad, minY = bb.getSouth() - pad, maxY = bb.getNorth() + pad;
  var out = [], seen = {};

  feats.forEach(function (f) {
    var lines = f.geometry.type === "LineString" ? [f.geometry.coordinates] :
      f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [];
    lines.forEach(function (line) {
      for (var v = 0; v < line.length; v++) {
        var c = line[v];
        if (c[0] < minX || c[0] > maxX || c[1] < minY || c[1] > maxY) continue;
        var cv = LL(c), best = -1, bd = 9;
        for (var j = 0; j < n; j++) {
          if (Math.abs(path[j][1] - c[1]) > 0.0001) continue;
          var d = cv.distanceTo(pts[j]);
          if (d < bd) { bd = d; best = j; }
        }
        if (best < 0) continue;
        if (seg[best] < 25 || total - seg[best] < 10) continue; // skip start and finish
        var inB = routeDir(best, -1), outB = routeDir(best, 1);
        [-1, 1].forEach(function (dir) {
          var acc = 0, w = v, stub = [c], ref = null;
          while (w + dir >= 0 && w + dir < line.length && acc < 32) {
            var a = LL(line[w]), b = LL(line[w + dir]);
            acc += a.distanceTo(b); w += dir; stub.push(line[w]);
            if (!ref && acc >= 8) ref = line[w];
          }
          if (acc < 12) return;
          if (!ref) ref = stub[stub.length - 1];
          var br = bearing(cv, LL(ref));
          if ((inB !== null && angDiff(br, inB) < 35) || (outB !== null && angDiff(br, outB) < 35)) return;
          // ignore stubs that run along the route itself
          var end = LL(stub[stub.length - 1]), near = false;
          for (var q = 0; q < n; q++) { if (end.distanceTo(pts[q]) < 10) { near = true; break; } }
          if (near) return;
          var key = best + ":" + Math.round(br / 20);
          if (seen[key]) return; seen[key] = 1;
          out.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: stub } });
          var mid = stub[Math.min(stub.length - 1, Math.max(1, Math.round(stub.length * 0.75)))];
          out.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: mid } });
        });
      }
    });
  });
  map.getSource("wrong").setData({ type: "FeatureCollection", features: out });
  map._wrongDone = true;
}
