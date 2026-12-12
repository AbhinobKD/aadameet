/** Minimal typed-ish event emitter. */
export function createEmitter() {
  const map = new Map();
  return {
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => this.off(type, fn);
    },
    off(type, fn) { map.get(type)?.delete(fn); },
    emit(type, ...args) {
      map.get(type)?.forEach(fn => { try { fn(...args); } catch (e) { console.error(`[emitter:${type}]`, e); } });
    },
  };
}
