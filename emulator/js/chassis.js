/**
 * Dummy vehicle signals for the emulator — every app reads from here.
 */
export function createChassis() {
  const state = {
    locked: true,
    ignition: false,
    speed: 0,          // km/h
    rpm: 800,
    gear: 'P',
    yaw: 0,            // deg/s
    steer: 0,          // steering wheel deg
    ay: 0,
    ax: 0,
    coolant: 88,
    oil: 95,
    outside: 12,
    doors: { fl: false, fr: false, rl: false, rr: false, trunk: false },
    lamps: { L: false, R: false, high: false, fog: false, brake: false, reverse: false, drl: true },
    welcome: { active: false, step: 0, t: 0 },
  };

  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(snapshot()));
  const snapshot = () => JSON.parse(JSON.stringify(state));

  return {
    get() { return snapshot(); },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    set(partial) {
      Object.assign(state, partial);
      if (partial.lamps) state.lamps = Object.assign({}, state.lamps, partial.lamps);
      if (partial.doors) state.doors = Object.assign({}, state.doors, partial.doors);
      if (partial.welcome) state.welcome = Object.assign({}, state.welcome, partial.welcome);
      emit();
    },
    setLamp(name, on) { state.lamps[name] = !!on; emit(); },
    unlock() {
      state.locked = false;
      state.ignition = true;
      state.doors.fl = true;
      state.welcome = { active: true, step: 0, t: 0 };
      state.lamps = { L: false, R: false, high: false, fog: false, brake: false, reverse: false, drl: true };
      emit();
    },
    lock() {
      state.locked = true;
      state.ignition = false;
      state.speed = 0;
      state.rpm = 0;
      state.gear = 'P';
      state.doors = { fl: false, fr: false, rl: false, rr: false, trunk: false };
      state.welcome = { active: false, step: 0, t: 0 };
      state.lamps = { L: false, R: false, high: false, fog: false, brake: false, reverse: false, drl: false };
      emit();
    },
    moving() { return state.speed > 3; },
  };
}
