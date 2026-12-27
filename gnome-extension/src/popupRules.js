// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the open island's background, as Blur my Shell gives GNOME's popups.
//
// Blur my Shell blurs what is behind a popup by twice its `sigma`, dims it to `brightness`, and lays a colour over
// it: one's own (`custom-background`), else its style's. No GNOME here, so tests run it anywhere (tests/).

/** Its styles' colours (its styles/popup/base.css): 0 is transparent; the island's text is white, so its light and
 * automatic styles come as the dark one. */
const CLEAR = [0, 0, 0, 0], DARK = [45 / 255, 45 / 255, 50 / 255, 0.22];

const unit = value => Math.min(1, Math.max(0, Number(value) || 0));

/**
 * The popups' look from Blur my Shell's popup settings: {fill: RGBA 0..1, radius: the blur's in stage px, at `scale`,
 * brightness: 0..1}; null when it blurs no popups, or leaves them the shell theme's own background.
 */
export function popupLook({blur, override, custom, color, style, sigma, brightness}, scale = 1) {
    if (!blur || (!override && !custom))
        return null;
    const fill = custom && color?.length === 4 ? color.map(unit) : [...style === 0 ? CLEAR : DARK];
    return {fill, radius: Math.round(2 * Math.max(0, Number(sigma) || 0) * scale), brightness: unit(brightness)};
}
