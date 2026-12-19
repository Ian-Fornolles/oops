import { createSwitch } from "../sounds.ts";

/** Whether the themes' little surprises may appear. */
export const eggSwitch = createSwitch("oops.surprises", true);

/** Whether this visitor has been given the golden key. It stays in the settings from then on, whatever the theme. */
export const keyring = createSwitch("oops.goldenKey", false);
