// LocalStorage persistence and saved-state migration.
window.IRIS = window.IRIS || {};

function loadState() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return mergeState(clone(seedState), parsed);
    }
  } catch (error) {
    // Local files can be opened with restrictive storage settings. Fall back to seed data.
  }
  return clone(seedState);
}

function mergeState(base, incoming) {
  return {
    ...base,
    ...incoming,
    provider: {
      ...base.provider,
      ...(incoming.provider || {}),
      billing: { ...base.provider.billing, ...((incoming.provider || {}).billing || {}) },
      providerParking: { ...base.provider.providerParking, ...((incoming.provider || {}).providerParking || {}) },
      properties: (incoming.provider && incoming.provider.properties) || base.provider.properties
    },
    driver: {
      ...base.driver,
      ...(incoming.driver || {})
    }
  };
}

function saveState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Non-blocking persistence.
  }
}

window.IRIS.storage = { loadState, mergeState, saveState };
