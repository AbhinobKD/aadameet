import { local, KEYS } from './storage.js';
import { createEmitter } from './emitter.js';

/**
 * Rooms, device→room assignment and custom device names.
 * Previously duplicated (and re-read from localStorage on every call) in both the dashboard and the controller.
 */
const emitter = createEmitter();
export const roomsEvents = emitter;

export const ROOM_EMOJIS = ['🏠', '🛋️', '🛏️', '🍳', '🚿', '💼', '🎮', '📚', '🌿', '💡', '🔌', '🏋️', '🎵', '🌙', '☀️', '❄️'];

export const ROOM_PRESETS = [
  { label: 'Bedroom',     emoji: '🛏️', key: 'bedroom' },
  { label: 'Living Room', emoji: '🛋️', key: 'living_room' },
  { label: 'Dining Room', emoji: '🍴', key: 'dining_room' },
  { label: 'TV Room',     emoji: '📺', key: 'tv_room' },
  { label: 'Kitchen',     emoji: '🍳', key: 'kitchen' },
  { label: 'Study Room',  emoji: '📚', key: 'study_room' },
];

/** Theme-aware room hero images. Empty string = no image for that theme. */
export const ROOM_PRESET_IMAGES = {
  bedroom:     { light: 'assets/roomsBG_pics/bedroom_light.png',     dark: 'assets/roomsBG_pics/bedroom_dark.png' },
  living_room: { light: 'assets/roomsBG_pics/living_room_light.png', dark: 'assets/roomsBG_pics/living_room_dark.png' },
  dining_room: { light: 'assets/roomsBG_pics/dining_room_light.png', dark: 'assets/roomsBG_pics/dining_room_dark.png' },
  tv_room:     { light: '', dark: '' },
  kitchen:     { light: 'assets/roomsBG_pics/kitchen_light.png',     dark: 'assets/roomsBG_pics/kitchen_dark.png' },
  study_room:  { light: 'assets/roomsBG_pics/study_room_light.png',  dark: 'assets/roomsBG_pics/study_room_dark.png' },
};

const NAME_TO_PRESET = [
  { key: 'bedroom',     tokens: ['bedroom', 'bed room', 'bed'] },
  { key: 'living_room', tokens: ['living room', 'livingroom', 'living', 'lounge'] },
  { key: 'dining_room', tokens: ['dining room', 'diningroom', 'dining'] },
  { key: 'kitchen',     tokens: ['kitchen', 'kitchenette'] },
  { key: 'study_room',  tokens: ['study room', 'studyroom', 'study', 'office', 'home office'] },
  { key: 'tv_room',     tokens: ['tv room', 'tvroom', 'tv', 'media room', 'mediaroom'] },
];
export function resolvePresetFromName(name) {
  if (!name) return null;
  const n = name.toLowerCase().replace(/[-_]+/g, ' ').trim();
  for (const entry of NAME_TO_PRESET) {
    if (entry.tokens.some(t => n === t || n.startsWith(t + ' ') || n.endsWith(' ' + t))) return entry.key;
  }
  return null;
}

let rooms = local.getJSON(KEYS.rooms, []);
let deviceRooms = local.getJSON(KEYS.deviceRooms, {});
let deviceNames = local.getJSON(KEYS.deviceNames, {});
if (!Array.isArray(rooms)) rooms = [];

// Another tab / window changed the data
window.addEventListener('storage', (e) => {
  if (e.key === KEYS.rooms) rooms = local.getJSON(KEYS.rooms, []);
  else if (e.key === KEYS.deviceRooms) deviceRooms = local.getJSON(KEYS.deviceRooms, {});
  else if (e.key === KEYS.deviceNames) deviceNames = local.getJSON(KEYS.deviceNames, {});
  else return;
  emitter.emit('change');
});

const persist = () => {
  local.setJSON(KEYS.rooms, rooms);
  local.setJSON(KEYS.deviceRooms, deviceRooms);
  local.setJSON(KEYS.deviceNames, deviceNames);
  emitter.emit('change');
};

export const roomsStore = {
  all: () => rooms,
  get: (id) => rooms.find(r => r.id === id) || null,
  create({ name, emoji, preset = null }) {
    const room = { id: 'room_' + Date.now(), name, emoji, preset };
    rooms = [...rooms, room];
    persist();
    return room;
  },
  existsByName: (name) => rooms.some(r => r.name.toLowerCase() === name.toLowerCase()),
  remove(id) {
    rooms = rooms.filter(r => r.id !== id);
    deviceRooms = Object.fromEntries(Object.entries(deviceRooms).filter(([, rid]) => rid !== id));
    persist();
  },

  roomOfDevice: (deviceId) => roomsStore.get(deviceRooms[deviceId]),
  devicesInRoom: (roomId) => Object.entries(deviceRooms).filter(([, rid]) => rid === roomId).map(([did]) => did),
  assign(deviceIds, roomId) {
    [].concat(deviceIds).forEach(id => { deviceRooms[id] = roomId; });
    persist();
  },
  unassign(deviceId) { delete deviceRooms[deviceId]; persist(); },

  nameOf: (deviceId) => deviceNames[deviceId] || deviceId,
  hasCustomName: (deviceId) => !!deviceNames[deviceId],
  names: () => deviceNames,
  rename(deviceId, name) { deviceNames[deviceId] = name; persist(); },
};
