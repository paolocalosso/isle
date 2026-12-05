// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the island as the centre zone of a Trilands bar (Open Bar).
//
// With Open Bar's Trilands the top bar is three floating islands. The clock's zone in the middle is where the closed
// island sits, as a pill of the same place, size, corners and colours; opened, it comes away below it. What is read
// from GNOME (the clock's place and its style) comes in as plain numbers, so tests run this anywhere (tests/).

/** The space between the pill and the island opened below it, in CSS px. */
export const DETACH_GAP = 6;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const nonNegative = value => Math.max(0, Number(value) || 0);

/**
 * The pill from the clock's box: `top` (from the display's top) and `height` in stage px, and its four corner radii
 * [top-left, top-right, bottom-right, bottom-left]. The island has one radius for its top corners (`crown`) and one
 * for its bottom ones (`radius`): each pair's mean, no more than half the height. Null without a box to sit in.
 */
export function pillShape({top, height, radii = []}) {
    const tall = nonNegative(height);
    if (tall <= 0)
        return null;
    const [tl, tr, br, bl] = [0, 1, 2, 3].map(i => nonNegative(radii[i]));
    return {
        top: nonNegative(top),
        height: tall,
        crown: clamp((tl + tr) / 2, 0, tall / 2),
        radius: clamp((br + bl) / 2, 0, tall / 2),
    };
}

/**
 * The zone's colours from its style: `background` [r, g, b, a] and `borders` [{width, color: [r, g, b, a]}] per
 * side, colours 0..255 as St gives them. `fill` is RGBA 0..1, or null when the zone has no background of its own;
 * `border` the widest side's ({color: RGB 0..1, width, sides: 'outline'}), or null for none.
 */
export function zoneLook({background = null, borders = []}) {
    const unit = channels => channels.slice(0, 3).map(c => clamp(nonNegative(c) / 255, 0, 1));
    const fill = background && nonNegative(background[3]) > 0
        ? [...unit(background), clamp(nonNegative(background[3]) / 255, 0, 1)]
        : null;
    const widest = borders
        .filter(side => side && nonNegative(side.width) > 0 && side.color && nonNegative(side.color[3]) > 0)
        .reduce((best, side) => (!best || side.width > best.width ? side : best), null);
    const border = widest ? {color: unit(widest.color), width: nonNegative(widest.width), sides: 'outline'} : null;
    return {fill, border};
}

/**
 * The island opened from the pill (`pill` as `pillShape` gives it): below it, `gap` stage px away, with all four
 * corners `radius` round. `content` is the opened view's height; `drop` is where the shape starts below the pill's
 * top and `height` where it ends, both from the pill's top (the island's own top stays there, so the pointer on its
 * way down from the pill is never off it).
 */
export function detached(pill, content, radius, gap) {
    const drop = pill.height + nonNegative(gap);
    const tall = nonNegative(content);
    const round = clamp(nonNegative(radius), 0, tall / 2);
    return {drop, height: drop + tall, radius: round, crown: round, shoulder: 0};
}
