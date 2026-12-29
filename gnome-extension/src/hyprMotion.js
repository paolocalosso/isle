// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): reads how Hypr Motion opens and closes windows, for the island to move
// alike (see motionRules.js). Read anew at each motion, so it follows Hypr Motion's settings with nothing to watch.

import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {openSettings} from './foreignSettings.js';
import {closeAwayMotion, closeMotion, openMotion} from './motionRules.js';

const UUID = 'hypr-motion@paolo.local';
const SCHEMA = 'org.gnome.shell.extensions.hypr-motion';
const KEYS = ['open-style', 'open-bezier', 'open-duration', 'close-style', 'close-bezier', 'close-duration',
    'popin-percent', 'slidefade-percent'];
/** GNOME's ExtensionState for one that is on (ENABLED till 45, ACTIVE since). */
const ACTIVE = 1;

export class HyprMotion {
    constructor() {
        this._settings = null;
    }

    /** How windows open, or null when Hypr Motion doesn't say. */
    get opening() {
        return openMotion(this._read('open'), this._reduced);
    }

    /** How windows close, or null when Hypr Motion doesn't say. */
    get closing() {
        return closeMotion(this._read('close'), this._reduced);
    }

    /** How the island closes on the spot: as windows do, else a plain fade. */
    get closingAway() {
        return closeAwayMotion(this._read('close'), this._reduced);
    }

    get _reduced() {
        // GNOME before 51 has no such setting.
        return St.ReducedMotion !== undefined && St.Settings.get().reducedMotion === St.ReducedMotion.REDUCE;
    }

    /** Hypr Motion's settings for `kind` ('open' or 'close'), or null while it is off. */
    _read(kind) {
        if (Main.extensionManager.lookup(UUID)?.state !== ACTIVE)
            return null;
        this._settings ??= openSettings(UUID, SCHEMA, KEYS);
        const settings = this._settings;
        return settings && {
            style: settings.get_string(`${kind}-style`),
            curve: settings.get_string(`${kind}-bezier`),
            duration: settings.get_int(`${kind}-duration`),
            popin: settings.get_int('popin-percent'),
            slidefade: settings.get_int('slidefade-percent'),
        };
    }
}
