// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): follows Hypr Paper's wallpaper colours (see wallpaperRules.js).
//
// Its settings are read whether or not it is enabled (see foreignSettings.js); till they are found (installed after
// Isle started), they are looked for again whenever it changes state.
// Signals: `changed`, when the colours change.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

import {openSettings} from './foreignSettings.js';
import {accentFor, parseMonitorColors} from './wallpaperRules.js';

const UUID = 'hypr-paper@oprtorino.net';
const SCHEMA = 'org.gnome.shell.extensions.hypr-paper';
const KEY = 'monitor-colors';

export class WallpaperColors extends Signals.EventEmitter {
    constructor() {
        super();
        this._settings = null;
        this._changedId = 0;
        this._colors = {};
        this._open();
        this._stateId = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension?.uuid === UUID && !this._settings && this._open())
                this.emit('changed');
        });
    }

    /** Whether Hypr Paper's colours can be read. */
    get available() {
        return this._settings !== null;
    }

    /** The accent of the wallpaper on `monitor` (one of GNOME's), RGB 0..1, or null. */
    accentFor(monitor) {
        return accentFor(this._colors, monitor, Main.layoutManager.monitors);
    }

    /** Opens Hypr Paper's settings if its schema can be found; whether it is open. */
    _open() {
        this._settings = openSettings(UUID, SCHEMA, [KEY]);
        if (!this._settings)
            return false;
        this._changedId = this._settings.connect(`changed::${KEY}`, () => {
            this._read();
            this.emit('changed');
        });
        this._read();
        return true;
    }

    _read() {
        this._colors = parseMonitorColors(this._settings?.get_string(KEY));
    }

    destroy() {
        this.disconnectAll();
        Main.extensionManager.disconnect(this._stateId);
        if (this._settings && this._changedId)
            this._settings.disconnect(this._changedId);
        this._settings = null;
        this._colors = {};
    }
}
