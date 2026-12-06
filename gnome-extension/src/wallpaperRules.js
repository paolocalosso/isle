// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the island's border in the wallpaper's colour, as Hypr Paper gives it.
//
// Hypr Paper (hypr-paper@oprtorino.net) keeps the accent colour of each display's wallpaper in its `monitor-colors`
// key, as JSON: {"<width>x<height>@<x>,<y>": [r, g, b], "idx:<i>": [r, g, b]} (0..255), displays numbered from left
// to right. Open Bar, Rounded Window Corners and Launchpad Search read the same key, so the island's border matches
// theirs. No GNOME here, so tests run it anywhere (tests/).

/** The colours in Hypr Paper's `monitor-colors` text; {} for none or anything unreadable. */
export function parseMonitorColors(text) {
    try {
        const colors = JSON.parse(text || '{}');
        return colors && typeof colors === 'object' && !Array.isArray(colors) ? colors : {};
    } catch {
        return {};
    }
}

/** The accent of the wallpaper on `monitor` ({x, y, width, height}, one of `monitors`) as RGB 0..1: by its geometry,
 * else by its place from the left; null when Hypr Paper has none for it. */
export function accentFor(colors, monitor, monitors = []) {
    if (!monitor)
        return null;
    let rgb = colors[`${monitor.width}x${monitor.height}@${monitor.x},${monitor.y}`];
    if (!Array.isArray(rgb)) {
        const sorted = [...monitors].sort((a, b) => a.x - b.x || a.y - b.y);
        const index = sorted.indexOf(monitor);
        rgb = index >= 0 ? colors[`idx:${index}`] : null;
    }
    if (!Array.isArray(rgb) || rgb.length < 3)
        return null;
    return rgb.slice(0, 3).map(v => Math.min(255, Math.max(0, Math.round(Number(v) || 0))) / 255);
}
