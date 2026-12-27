// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): follows the look Blur my Shell gives GNOME's popups (see popupRules.js).
// Signals: `changed`, when it changes, or Blur my Shell is turned on or off.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

import {openSettings} from './foreignSettings.js';
import {popupLook} from './popupRules.js';

const UUID = 'blur-my-shell@aunetx';
const SCHEMA = 'org.gnome.shell.extensions.blur-my-shell.popup';
const KEYS = ['blur', 'override-background', 'custom-background', 'background-color', 'style-popup', 'sigma', 'brightness'];
/** GNOME's ExtensionState for one that is on (ENABLED till 45, ACTIVE since). */
const ACTIVE = 1;

export class PopupStyle extends Signals.EventEmitter {
    constructor() {
        super();
        this._settings = null;
        this._open();
        this._stateId = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension?.uuid !== UUID)
                return;
            this._open();
            this.emit('changed');
        });
    }

    /** The popups' look at `scale` (see `popupLook`), or null while Blur my Shell is off or gives them none. */
    look(scale) {
        const settings = this._settings;
        if (!settings || Main.extensionManager.lookup(UUID)?.state !== ACTIVE)
            return null;
        return popupLook({
            blur: settings.get_boolean('blur'),
            override: settings.get_boolean('override-background'),
            custom: settings.get_boolean('custom-background'),
            color: settings.get_value('background-color').deepUnpack(),
            style: settings.get_int('style-popup'),
            sigma: settings.get_int('sigma'),
            brightness: settings.get_double('brightness'),
        }, scale);
    }

    /** Opens Blur my Shell's settings, once they can be found. */
    _open() {
        if (this._settings)
            return;
        this._settings = openSettings(UUID, SCHEMA, KEYS);
        this._changedId = this._settings?.connect('changed', () => this.emit('changed')) ?? 0;
    }

    destroy() {
        this.disconnectAll();
        Main.extensionManager.disconnect(this._stateId);
        if (this._settings)
            this._settings.disconnect(this._changedId);
        this._settings = null;
    }
}
