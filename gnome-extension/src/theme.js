// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

// The island's look: Isle's own black, or glass over what is behind it. What Cairo paints in the island's
// colour asks here; CSS does the rest. Settings loads it too: no shell imports.

// What is behind is blurred and toned in one pass (glass.js): its lightness mapped to lo + span × l^gamma, its
// colour kept × saturation (`small` on a closed island or an alert, `large` open), a sheen and a glow added.
const LOOKS = {
    black: {fill: [0, 0, 0, 1], solid: [0, 0, 0], edge: null, blur: null},
    // Clear, calm glass: a thin cool smoke over a backdrop held in a narrow, even band of light, its brightest a fifth
    // deeper (a white page ends near GNOME's menu grey, text reads), its colour soft; a faint rim lit from above, a sheen.
    glass: {fill: [0.06, 0.068, 0.09, 0.45], solid: [0.085, 0.09, 0.11],
        edge: {color: [1, 1, 1], top: 0.13, bottom: 0.05},
        blur: {radius: 40, brightness: 1, small: 0.35, large: 1.6, lo: 0.12, span: 0.345, gamma: 0.6, deep: 0.21,
            sheen: 0.11, glow: 0.05}},
};

// Glass at its darkest (Settings' tint at 100): dark smoked glass, as GNOME's blurred menus look: what is behind
// blurred, its light dimmed to about two fifths and its colour kept, under a thin dark smoke; a faint rim.
const DARK_GLASS = {fill: [0.02, 0.025, 0.03, 0.3], solid: [0.06, 0.07, 0.07],
    edge: {top: 0.07, bottom: 0.04},
    blur: {small: 0.7, large: 0.85, lo: 0, span: 0.48, gamma: 1, deep: 0.25, sheen: 0, glow: 0}};

let current = 'black';
/** Glass with Settings' tint applied (see `setTheme`). */
let tinted = LOOKS.glass;

const mix = (a, b, t) => a + (b - a) * t;

/** Sets the look by its Settings name (anything unknown is black), glass `tint` 0 (clear) to 100 (dark). */
export function setTheme(name, tint = 0) {
    current = name in LOOKS ? name : 'black';
    const t = Math.min(1, Math.max(0, tint / 100));
    // Not one blend: the smoke's grey comes early and the sheen goes early, the backdrop's tone late, so along the
    // slider the glass only ever greys and settles (a plain blend dipped darker than both ends halfway).
    const early = Math.sqrt(t), late = t * t;
    const ease = {sheen: early, glow: early};
    const clear = LOOKS.glass, dark = DARK_GLASS;
    tinted = {
        fill: clear.fill.map((v, i) => mix(v, dark.fill[i], i < 3 ? early : t)),
        solid: clear.solid.map((v, i) => mix(v, dark.solid[i], early)),
        edge: {...clear.edge, top: mix(clear.edge.top, dark.edge.top, t), bottom: mix(clear.edge.bottom, dark.edge.bottom, t)},
        blur: {...clear.blur, ...Object.fromEntries(Object.entries(dark.blur).map(([k, v]) => [k, mix(clear.blur[k], v, ease[k] ?? late)]))},
    };
}

/** A background colour of one's own (custom.js), as RGB 0..1, or null for the look's own. */
let customBg = null;

/** A border of one's own ({color: RGB 0..1, width: CSS px, sides: 'bottom' | 'outline'}), or null. */
let customBorder = null;

/** The look of the bar the island sits in (pillRules.js `zoneLook`: {fill, border}), or null. */
let external = null;

/** The look of GNOME's popups the opened island takes on glass (popupRules.js `popupLook`), or null for its own. */
let popup = null;

/** Sets the look of GNOME's popups for the opened island, or null to leave it as it is closed. */
export function setPopup(look) {
    popup = look ? {...look, fill: [...look.fill]} : null;
}

/** Whether the opened island takes the popups' look: on glass, with no background of one's own. */
const asPopup = () => popup !== null && current === 'glass' && !customBg;

/** The accent of the wallpaper under the island (wallpaper.js), RGB 0..1, or null. */
let wallpaperAccent = null;

/** Sets the wallpaper's accent under the island, for a border of one's own that takes its colour from it. */
export function setWallpaperAccent(rgb) {
    wallpaperAccent = rgb ? [...rgb] : null;
}

/** Sets the island's own border, or null for none. */
export function setCustomBorder(border) {
    customBorder = border && border.width > 0 ? {...border, color: [...border.color]} : null;
}

/** Takes the colours of the bar the island sits in (an Open Bar Trilands zone): its background and border, each
 * where Isle has none of its own in Settings. Null goes back to Isle's look. */
export function setExternal(look) {
    external = look && (look.fill || look.border) ? {
        fill: look.fill ? [...look.fill] : null,
        border: look.border && look.border.width > 0 ? {...look.border, color: [...look.border.color]} : null,
    } : null;
}

/** The island's own border (see `setCustomBorder`; in the wallpaper's accent if it says `fromWallpaper` and there is
 * one, else in its own colour), else the bar's (see `setExternal`), or null. */
export function border() {
    if (customBorder?.fromWallpaper && wallpaperAccent)
        return {...customBorder, color: [...wallpaperAccent]};
    return customBorder ?? external?.border ?? null;
}

/** Sets the island's own background colour (RGB 0..1), or null to go back to the look's. */
export function setCustomBackground(rgb) {
    customBg = rgb ? [...rgb] : null;
}

/** The look in use, glass with its tint; with a background of one's own, that colour (glass keeps its alpha);
 * else with the bar's, that colour and alpha, and no rim of light (the bar draws its own edges). */
const look = () => {
    const base = current === 'glass' ? tinted : LOOKS[current];
    if (customBg)
        return {...base, fill: [...customBg, base.fill[3]], solid: [...customBg]};
    if (external?.fill)
        return {...base, fill: [...external.fill], solid: external.fill.slice(0, 3), edge: null};
    return base;
};

/** Whether the island shows what is behind it (glass), with all on it made to match. */
export function translucent() {
    return current === 'glass';
}

/** The island's colour as RGBA in 0..1; glass lets the blur behind show through. `away` goes from 0 (closed) to 1
 * (open), where glass is in the popups' colour (see `setPopup`). */
export function fill(away = 0) {
    const closed = look().fill;
    return asPopup() ? closed.map((v, i) => mix(v, popup.fill[i], away)) : closed;
}

/** An opaque colour as dark as the island looks, as RGB: for rings and corners painted over it. */
export function solid() {
    return look().solid;
}

/** The rim of light round the island ({color, top, bottom}: its alpha at the top and the bottom), or null. */
export function edge() {
    return look().edge;
}

/** A signal colour (green, red, orange…) as RGB for the island: on black as it is, lifted a quarter towards white on
 * glass, whose lighter grey would dull it (an icon, a ring, a badge). */
export function semantic(rgb) {
    return current === 'black' ? rgb : rgb.map(c => c + (1 - c) * 0.25);
}

/** How what is behind the island is blurred and toned (see above and glass.js), or null for not at all; `opened` is the
 * same for the opened island in the popups' look: only blurred and dimmed, as Blur my Shell does. */
export function blur() {
    const behind = look().blur;
    if (!behind || !asPopup())
        return behind;
    return {...behind, opened: {radius: popup.radius, small: 1, large: 1, lo: 0, span: popup.brightness, gamma: 1, deep: 0,
        sheen: 0, glow: 0}};
}
