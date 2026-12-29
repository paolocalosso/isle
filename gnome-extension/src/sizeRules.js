// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the open island's size as a share of its display (Settings).
// Kept apart so tests run it anywhere (tests/).

/** The open island as Isle draws it upstream, in CSS px: its width, and a page's height. Never smaller. */
export const BASE_WIDTH = 600;
export const BASE_PAGE_HEIGHT = 150;
/** Room kept free on either side of the display. */
const SIDE_ROOM = 16;
/** How much bigger the cover, the timer's ring and the like get at most. */
const MAX_ZOOM = 2.4;
/** From this zoom on, texts are a size larger too (`.isle-roomy`). */
const ROOMY_ZOOM = 1.4;

/** The open island on a `display` {width, height}, `widthShare` and `heightShare` percent of it, with `frame`
 * px of its height taken by the header and the room below the page. All in CSS px. */
export function openSize(display, {widthShare, heightShare, frame}) {
    const width = Math.max(BASE_WIDTH, Math.min(display.width - 2 * SIDE_ROOM, Math.round(display.width * widthShare / 100)));
    const height = Math.max(BASE_PAGE_HEIGHT, Math.round(display.height * heightShare / 100) - frame);
    // By the side that grew least; the width counts for a little more, as pages are wide with room in the middle.
    const zoom = Math.min(MAX_ZOOM, Math.max(1, Math.min(height / BASE_PAGE_HEIGHT, 1.25 * width / BASE_WIDTH)));
    return {width, height, zoom, roomy: zoom >= ROOMY_ZOOM};
}
