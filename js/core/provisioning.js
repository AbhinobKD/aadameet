import { session } from './storage.js';

/** Hand-off between "Add device" (dashboard) and the Wi-Fi setup view. Survives a reload of the setup screen. */
const KEY = 'provisioning';
let data = null;

export function setProvisioning(value) { data = value; session.setJSON(KEY, value); }
export function getProvisioning() { return data || (data = session.getJSON(KEY)); }
export function clearProvisioning() { data = null; session.remove(KEY); }
