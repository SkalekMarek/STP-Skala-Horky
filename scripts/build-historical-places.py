#!/usr/bin/env python3
"""Build geographic browser tiles from the two CShapes GeoJSON releases."""
import argparse
import json
from collections import defaultdict
from pathlib import Path

from shapely import box, make_valid
from shapely.geometry import shape

STEP = 15
SCALE = 1000
SIMPLIFY = 0.004
WORLD_FIRST = 18860101
WORLD_LAST = 20191231


def dates(props, europe):
    if europe:
        start, end = props["From"] * 10000 + 101, props["To"] * 10000 + 1231
        if start < WORLD_FIRST:
            yield start, min(end, 18851231)
        if end > WORLD_LAST:
            yield max(start, 20200101), end
    else:
        def date(prefix):
            return sum(props[prefix + unit] * factor
                       for unit, factor in (("year", 10000), ("month", 100), ("day", 1)))

        yield date("gws"), date("gwe")


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif geometry.geom_type in ("MultiPolygon", "GeometryCollection"):
        for member in geometry.geoms:
            yield from polygons(member)


def encode(polygon):
    def ring(coords):
        points = []
        for x, y, *_ in coords:
            px, py = round(x * SCALE), round(y * SCALE)
            if not points or points[-2:] != [px, py]:
                points.extend([px, py])
        return points

    outer = ring(polygon.exterior.coords)
    if len(outer) < 8:
        return None
    xs, ys = outer[::2], outer[1::2]
    holes = [hole for interior in polygon.interiors if len(hole := ring(interior.coords)) >= 8]
    return [[min(xs), min(ys), max(xs), max(ys)], outer, *holes]


def build(world, europe):
    tiles = defaultdict(dict)
    for source, is_europe in ((world, False), (europe, True)):
        features = json.loads(source.read_text())["features"]
        for feature in features:
            props = feature["properties"]
            periods = list(dates(props, is_europe))
            name = props["Name" if is_europe else "cntry_name"]
            if not name or not periods or not feature["geometry"]:
                continue
            geometry = shape(feature["geometry"])
            geometry = make_valid(geometry).simplify(SIMPLIFY, preserve_topology=True)
            if geometry.is_empty:
                continue
            west, south, east, north = geometry.bounds
            for x in range(max(0, int((west + 180) // STEP)), min(360 // STEP - 1, int((east + 180) // STEP)) + 1):
                for y in range(max(0, int((south + 90) // STEP)), min(180 // STEP - 1, int((north + 90) // STEP)) + 1):
                    left, bottom = STEP*x - 180, STEP*y - 90
                    clipped = geometry.intersection(box(left, bottom, left + STEP, bottom + STEP))
                    encoded = [coords for polygon in polygons(clipped.normalize()) if (coords := encode(polygon))]
                    if encoded:
                        key = name, json.dumps(encoded, separators=(",", ":"))
                        record = tiles[(x, y)].setdefault(key, [name, [], encoded])
                        record[1].extend(periods)
    return tiles


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("world", type=Path)
    parser.add_argument("europe", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    for existing in args.output.glob("*-*.js"):
        if existing.read_bytes().startswith(b"/* CShapes 2.0 a CShapes-Europe"):
            existing.unlink()
    for (x, y), records in sorted(build(args.world, args.europe).items()):
        path = args.output / f"{x}-{y}.js"
        lines = [json.dumps(record, ensure_ascii=False, separators=(",", ":")) for record in records.values()]
        path.write_text(
            "/* CShapes 2.0 a CShapes-Europe, CC BY-NC-SA 4.0. Viz LICENSE.md. */\n"
            f"HistoricalCountries.register(\"{x}-{y}\",[\n" + ",\n".join(lines) + "\n]);\n"
        )


if __name__ == "__main__":
    main()
