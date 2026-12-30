"""District and tile metadata for future on-demand Karachi OSM packs.

The base map remains the committed OSM pack. Tiles here are deterministic geographic work units;
fetching is deliberately delegated to the existing jev.osm.fetch pipeline so cache and attribution
semantics stay shared.
"""

from __future__ import annotations

from dataclasses import dataclass

ORIGIN = (24.81, 67.05)  # latitude, longitude; shared with static/js/regions.js
TILE_DEGREES = 0.01


@dataclass(frozen=True)
class Region:
    id: str
    label: str
    bbox: tuple[float, float, float, float]  # west, south, east, north
    ready: bool = False


REGIONS = (
    Region("dha-clifton", "DHA · Clifton / Sea View", (67.0011, 24.8, 67.05, 24.85), True),
    Region("saddar", "Saddar", (66.99, 24.85, 67.04, 24.89)),
    Region("shahrah-e-faisal", "Shahrah-e-Faisal", (67.04, 24.82, 67.13, 24.9)),
)


def tile_boxes(bbox: tuple[float, float, float, float], size: float = TILE_DEGREES):
    """Return stable W,S,E,N tile boxes clipped to the requested region."""
    west, south, east, north = bbox
    if not (west < east and south < north and 0 < size <= 0.05):
        raise ValueError("invalid region bbox or tile size")
    y = south
    while y < north:
        x = west
        top = min(y + size, north)
        while x < east:
            right = min(x + size, east)
            yield (round(x, 7), round(y, 7), round(right, 7), round(top, 7))
            x = right
        y = top
