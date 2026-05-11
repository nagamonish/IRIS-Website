// Global demo runtime state and DOM anchors shared across non-module scripts.
window.IRIS = window.IRIS || {};

let state = null;
let threeRuntime = null;
let renderLoopStarted = false;
let threeRetryTimer = null;
let occupancySyncTimer = null;

const roleGate = document.getElementById('roleGate');
const providerSignup = document.getElementById('providerSignup');
const appShell = document.getElementById('appShell');
const roleNav = document.getElementById('roleNav');
const currentRoleLabel = document.getElementById('currentRoleLabel');
const viewTitle = document.getElementById('viewTitle');
const viewSubtitle = document.getElementById('viewSubtitle');
const viewActions = document.getElementById('viewActions');
const lotDrawer = document.getElementById('lotDrawer');

function getActiveRole() {
  return state?.currentRole || null;
}

function getAllLots() {
  return state.provider.properties.flatMap((property) =>
    property.facilities.map((lot) => decorateLot(lot, property))
  );
}

function getActiveProvider() {
  return state.provider;
}

function getActiveFacility() {
  return state.currentRole === 'driver' ? getDriverLot() : getSelectedLot();
}

function decorateLot(lot, property) {
  if (!lot || !property) return lot;
  lot.propertyId = property.id;
  lot.propertyName = property.name;
  return lot;
}

function getLotRecord(lotId) {
  for (const property of state.provider.properties) {
    const lot = property.facilities.find((facility) => facility.id === lotId);
    if (lot) return { property, lot };
  }
  return null;
}

function getSelectedProperty() {
  return state.provider.properties.find((property) => property.id === state.selectedPropertyId) || state.provider.properties[0];
}

function getSelectedLot() {
  const property = getSelectedProperty();
  if (!property) return null;
  return property.facilities.find((lot) => lot.id === state.selectedLotId) || property.facilities[0] || null;
}

function getDriverLot() {
  const record = getLotRecord(state.driverLotId);
  if (record) return decorateLot(record.lot, record.property);
  const property = state.provider.properties.find((item) => item.facilities.length) || state.provider.properties[0];
  return property?.facilities[0] ? decorateLot(property.facilities[0], property) : null;
}

function getOccupancyMetrics(lot) {
  if (!lot) return { total: 0, open: 0, occupied: 0, occupancyRate: 0 };
  const open = getOpenSpots(lot);
  const occupied = Math.max(0, lot.totalCapacity - open);
  return { total: lot.totalCapacity, open, occupied, occupancyRate: lot.occupancy || 0 };
}

function getCameraHealth(lot) {
  const cameras = lot?.cameras || [];
  const online = cameras.filter((camera) => camera.status === 'online').length;
  const calibrating = cameras.filter((camera) => camera.status === 'calibrating').length;
  const offline = cameras.filter((camera) => camera.status === 'offline').length;
  return { total: cameras.length, online, calibrating, offline, confidence: averageConfidence(lot) };
}

function getFacilityAlerts(lot) {
  if (!lot) return [];
  const health = getCameraHealth(lot);
  const alerts = [];
  if (lot.occupancy >= 88) alerts.push({ tone: 'danger', title: 'High occupancy', detail: `${lot.name} is ${lot.occupancy}% occupied. Prepare overflow or pricing rules.` });
  if (health.offline) alerts.push({ tone: 'danger', title: 'Camera offline', detail: `${health.offline} camera feed needs attention before route assignments rely on it.` });
  if (health.calibrating) alerts.push({ tone: 'warning', title: 'Camera calibrating', detail: `${health.calibrating} camera is calibrating; confidence is temporarily reduced.` });
  if (health.confidence && health.confidence < 90) alerts.push({ tone: 'warning', title: 'Low confidence', detail: `Average detection confidence is ${health.confidence}%. Review camera placement.` });
  if (lot.ev > 0 && lot.occupancy > 78) alerts.push({ tone: 'warning', title: 'EV/ADA watch', detail: 'Protected inventory should be monitored as occupancy rises.' });
  return alerts.length ? alerts : [{ tone: 'ok', title: 'Facility stable', detail: 'No critical occupancy, camera, or restricted-area conflicts detected.' }];
}

function getDriverRoute(lot, assignment) {
  return getRouteWaypoints(assignment).map((waypoint) => ({ ...waypoint, facility: lot?.name || 'Selected facility' }));
}

function getActiveLevel(lot) {
  return Math.max(1, Math.min(Number(state.driverLevel) || ASSIGNED_LEVEL, lot?.levels || ASSIGNED_LEVEL));
}

function getAssignedLevel(lot) {
  return Math.max(1, Math.min(ASSIGNED_LEVEL, lot?.levels || ASSIGNED_LEVEL));
}

function getAssignedSpot(layout, lot) {
  if (!layout?.spots?.length) return null;
  const level = getAssignedLevel(lot);
  const explicit = layout.spots.find((spot) => spot.level === level && spot.label === ASSIGNED_SPOT);
  const fallback = layout.spots.find((spot) => spot.level === level && spot.row === 2 && spot.col === 8)
    || layout.spots.find((spot) => spot.level === level && spot.type !== 'reserved')
    || layout.spots.find((spot) => spot.level === level)
    || layout.spots[0];
  const spot = explicit || fallback;
  if (!spot) return null;
  spot.label = ASSIGNED_SPOT;
  spot.zone = ASSIGNED_ZONE;
  spot.status = 'available';
  spot.type = 'target';
  spot.routePriority = 1;
  return spot;
}

function getCameraSyncState(lot) {
  const confidence = averageConfidence(lot);
  const lastScan = state.lastScan?.lotId === lot?.id ? state.lastScan : null;
  const warning = confidence < 90;
  return {
    status: warning ? 'Warning' : lastScan ? 'Updated' : 'Idle',
    label: warning ? 'Low confidence' : lastScan ? 'Updated' : 'Idle',
    lastScanLabel: lastScan?.time || 'Not scanned',
    confidence,
    affectedSpaces: lastScan?.affectedSpaces || lastScan?.openSpots || getOpenSpots(lot),
    changes: lastScan?.changes || 0
  };
}

function getOccupancyByLevel(lot, level) {
  const count = lot?.spotCounts?.[level - 1] || Math.round((lot?.totalCapacity || 0) / Math.max(1, lot?.levels || 1));
  const occupied = Math.round(count * ((lot?.occupancy || 0) / 100));
  return { total: count, occupied, open: Math.max(0, count - occupied), rate: count ? Math.round((occupied / count) * 100) : 0 };
}

function getOccupancyByZone(lot, layout, zone = ASSIGNED_ZONE, level = getAssignedLevel(lot)) {
  const spots = (layout?.spots || []).filter((spot) => spot.level === level && spot.zone === zone);
  const occupied = spots.filter((spot) => spot.status === 'occupied').length;
  return { total: spots.length, occupied, open: Math.max(0, spots.length - occupied), rate: spots.length ? Math.round((occupied / spots.length) * 100) : 0 };
}

function getRouteWaypoints(assignment) {
  return [
    { label: 'Gate A', title: 'Enter Gate A', detail: 'IRIS locks onto the camera-confirmed entry lane.' },
    { label: 'Lane', title: 'Follow main lane', detail: 'Stay on the cyan guidance path through the deck spine.' },
    { label: 'Ramp', title: `Take ramp to Level ${assignment.destinationLevel}`, detail: 'Route arrows climb with the ramp to the active destination floor.' },
    { label: ASSIGNED_ZONE, title: `Continue to Zone ${ASSIGNED_ZONE}`, detail: 'Zone B remains highlighted with live occupancy density.' },
    { label: ASSIGNED_SPOT, title: `Park at ${ASSIGNED_SPOT}`, detail: 'Destination beacon marks the assigned open stall.' }
  ];
}

window.IRIS.state = { getActiveRole, getActiveProvider, getActiveFacility, getSelectedLot, getDriverLot, getOccupancyMetrics, getCameraHealth, getFacilityAlerts, getDriverRoute };
