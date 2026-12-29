// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): reads how Hypr Motion closes windows, for the island to close alike (see
// closeRules.js). Read anew at each closing, so it follows Hypr Motion's settings with nothing to watch.

import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {closeMotion} from './closeRules.js';
import {openSettings} from './foreignSettings.js';

const UUID = 'hypr-motion@paolo.local';
const SCHEMA = 'org.gnome.shell.extensions.hypr-motion';
const KEYS = ['close-style', 'close-bezier', 'close-duration', 'popin-percent', 'slidefade-percent'];
/** GNOME's ExtensionState for one that is on (ENABLED till 45, ACTIVE since). */
const ACTIVE = 1;

export class HyprMotion {
    constructor() {
        this._settings = null;
    }

    /** The closing's motion, as `closeMotion` gives it. */
    get closing() {
        const on = Main.extensionManager.lookup(UUID)?.state === ACTIVE;
        if (on)
            this._settings ??= openSettings(UUID, SCHEMA, KEYS);
        const settings = on ? this._settings : null;
        // GNOME before 51 has no such setting.
        const reduced = St.ReducedMotion !== undefined && St.Settings.get().reducedMotion === St.ReducedMotion.REDUCE;
        return closeMotion(settings && {
            style: settings.get_string('close-style'),
            curve: settings.get_string('close-bezier'),
            duration: settings.get_int('close-duration'),
            popin: settings.get_int('popin-percent'),
            slidefade: settings.get_int('slidefade-percent'),
        }, reduced);
    }
}
