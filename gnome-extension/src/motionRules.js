// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): how the island moves like the windows, as Hypr Motion animates them.
// No GNOME here, so tests run it anywhere (tests/).

/** Without Hypr Motion (off, or its close left to GNOME) or with motion reduced: a short plain fade. */
const PLAIN = {style: 'fade', curve: [0, 0, 0.58, 1], duration: 150, scale: 1, slide: 0};
/** Hypr Motion's own curves, for one that can't be read. */
const OPEN_CURVE = [0.05, 0.9, 0.1, 1.05];
const CLOSE_CURVE = [0.4, 0, 0.2, 1];
const STYLES = ['popin', 'slide', 'slidefade', 'fade'];

/** The four values of a CSS-like curve written "0.4, 0, 0.2, 1", or null if it isn't one. */
export function parseCurve(text) {
    const values = String(text).split(/[\s,]+/).filter(Boolean).map(Number);
    if (values.length !== 4 || !values.every(Number.isFinite) || [values[0], values[2]].some(x => x < 0 || x > 1))
        return null;
    return values;
}

/** How far along `curve` is at `progress` (0..1) of its time; past 0..1 where it overshoots. */
export function curveAt([x1, y1, x2, y2], progress) {
    if (progress <= 0)
        return 0;
    if (progress >= 1)
        return 1;
    const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
    // x only grows with t, so halving finds it.
    let low = 0, high = 1;
    for (let i = 0; i < 30; i++) {
        const t = (low + high) / 2;
        if (at(x1, x2, t) < progress)
            low = t;
        else
            high = t;
    }
    return at(y1, y2, (low + high) / 2);
}

/** A window's motion from Hypr Motion's settings (`hypr`: null while it is off): `scale` and `slide` are how small
 * and how far (of the way off the screen) it is while gone. Null when it has none: off, left to GNOME, or with
 * motion reduced. */
function windowMotion(hypr, reduced, fallback) {
    if (!hypr || reduced || !STYLES.includes(hypr.style))
        return null;
    return {
        style: hypr.style,
        curve: parseCurve(hypr.curve) ?? fallback,
        duration: hypr.duration,
        scale: hypr.style === 'popin' ? hypr.popin / 100 : 1,
        slide: hypr.style === 'slide' ? 1 : hypr.style === 'slidefade' ? hypr.slidefade / 100 : 0,
    };
}

/** How windows open, or null when Hypr Motion doesn't say. */
export function openMotion(hypr, reduced = false) {
    return windowMotion(hypr, reduced, OPEN_CURVE);
}

/** How windows close, or null when Hypr Motion doesn't say. */
export function closeMotion(hypr, reduced = false) {
    return windowMotion(hypr, reduced, CLOSE_CURVE);
}

/** How the island closes on the spot: as windows do, else a plain fade. */
export function closeAwayMotion(hypr, reduced = false) {
    return closeMotion(hypr, reduced) ?? PLAIN;
}

/** The island opening on the spot at `progress` of `motion`'s time, from `start` ({scale, opacity, slide}: gone, or
 * part-way through a closing) to whole. */
export function openingAt(motion, progress, start = closingAt(motion, 1)) {
    const come = curveAt(motion.curve, progress);
    const mix = (from, to) => from + (to - from) * come;
    return {
        scale: Math.max(0.01, mix(start.scale, 1)),
        opacity: Math.round(Math.min(255, Math.max(0, mix(start.opacity, 255)))),
        slide: mix(start.slide, 0),
    };
}

/** The island closing on the spot at `progress` of `motion`'s time: {scale, opacity: 0..255, slide: 0..1 of the way off the screen}. */
export function closingAt(motion, progress) {
    const gone = curveAt(motion.curve, progress);
    return {
        scale: Math.max(0.01, 1 + (motion.scale - 1) * gone),
        opacity: motion.style === 'slide' ? 255 : Math.round(255 * Math.min(1, Math.max(0, 1 - gone))),
        slide: motion.slide * gone,
    };
}
