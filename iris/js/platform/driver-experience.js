// Driver guidance UI, route explanation, permissions, and account rendering.
window.IRIS = window.IRIS || {};

function renderDriverView() {
  const select = document.getElementById('driverLotSelect');
  const lots = getAllLots();
  select.innerHTML = lots.map((lot) => `<option value="${lot.id}" ${lot.id === state.driverLotId ? 'selected' : ''}>${escapeHtml(lot.name)} - ${escapeHtml(lot.propertyName)}</option>`).join('');
  select.onchange = () => {
    state.driverLotId = select.value;
    const lot = getDriverLot();
    state.driverLevel = Math.min(state.driverLevel, lot?.levels || 1);
    saveState();
    renderDriverView();
  };

  const lot = getDriverLot();
  if (!lot) return;
  const assignment = getDriverAssignment(lot);
  const layout = ensureSpatialLayout(lot);
  const guidance = getDriverGuidance(lot, assignment);
  const cameraSync = getCameraSyncState(lot);
  renderDriverContext(lot, assignment, guidance, cameraSync);
  renderDriverGuidancePanel(lot, assignment, guidance, cameraSync);
  document.querySelector('.deck-viewport')?.classList.toggle('scan-sweep-active', cameraSync.status === 'Updated' || cameraSync.status === 'Warning');
  document.getElementById('driverSpotReadout').textContent = `${assignment.destinationLevelLabel} · ${assignment.zoneLabel} · ${assignment.spot}`;
  document.getElementById('driverStatusReadout').textContent = `${getOpenSpots(lot)} open · ${lot.occupancy}% occupied`;
  document.getElementById('hudEtaLabel').textContent = guidance.eta;
  document.getElementById('hudWalkLabel').textContent = guidance.walkingDistance;
  document.getElementById('routePrimary').textContent = assignment.primary;
  document.getElementById('routeSecondary').textContent = assignment.secondary;
  document.getElementById('mapTargetLabel').textContent = `Spot ${assignment.spot}`;
  document.getElementById('mapCameraLabel').textContent = `Camera ${assignment.cameraId}`;
  document.getElementById('visionSyncLabel').textContent = `${cameraSync.status} · ${assignment.cameraId}`;
  document.getElementById('visionFloorLabel').textContent = `L${assignment.activeLevel}`;
  document.getElementById('visionZoneLabel').textContent = assignment.zone;
  document.getElementById('visionRouteLabel').textContent = `${assignment.routeProgress}%`;
  document.getElementById('visionConfidenceLabel').textContent = `${cameraSync.confidence}%`;
  document.getElementById('visionScanLabel').textContent = cameraSync.lastScanLabel;
  document.getElementById('visionSpacesLabel').textContent = `${cameraSync.changes || cameraSync.affectedSpaces} changed`;
  document.getElementById('visionProgressBar').style.setProperty('--progress', `${assignment.routeProgress}%`);
  document.getElementById('driverIntelGrid').innerHTML = guidance.metrics.map((metric) =>
    `<div class="driver-intel"><span>${escapeHtml(metric.label)}</span><strong>${escapeHtml(metric.value)}</strong></div>`
  ).join('');
  document.getElementById('driverReasonCard').innerHTML = `<strong>${escapeHtml(guidance.reasonTitle)}</strong><span>${escapeHtml(guidance.reason)}</span>`;
  document.getElementById('routeWaypoints').innerHTML = guidance.waypoints.map((waypoint, index) =>
    `<div class="route-waypoint"><i>${index + 1}</i><span><strong>${escapeHtml(waypoint.title)}</strong>${escapeHtml(waypoint.detail)}</span></div>`
  ).join('');
  document.getElementById('driverRouteSteps').innerHTML = guidance.steps.map((step, index) =>
    `<div class="route-step"><strong>${index + 1}. ${escapeHtml(step.title)}</strong><span>${escapeHtml(step.detail)}</span></div>`
  ).join('');
  updateVisionControls();
  renderSceneDetail(lot, assignment);

  const levels = document.getElementById('driverLevels');
  levels.innerHTML = '';
  for (let level = 1; level <= lot.levels; level += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.level = String(level);
    button.setAttribute('aria-label', level === assignment.destinationLevel
      ? `Show Level ${level}, assigned destination level`
      : `Show Level ${level}`);
    button.className = level === assignment.activeLevel ? 'active' : '';
    button.textContent = level === assignment.destinationLevel ? `Level ${level} · assigned` : `Level ${level}`;
    button.addEventListener('click', () => {
      state.driverLevel = level;
      saveState();
      renderDriverView();
    });
    levels.appendChild(button);
  }
  const returnLevel = document.getElementById('returnAssignedLevel');
  if (returnLevel) {
    returnLevel.hidden = assignment.activeLevel === assignment.destinationLevel;
    returnLevel.textContent = `Return to assigned level (${assignment.destinationLevelLabel})`;
    returnLevel.onclick = () => {
      state.driverLevel = assignment.destinationLevel;
      saveState();
      renderDriverView();
    };
  }

  document.getElementById('driverPermissions').innerHTML = [
    ['Find parking', 'Allowed', true],
    ['Reserve assigned space', 'Allowed', true],
    ['Navigate to B-329', 'Allowed', true],
    ['Manage lots or cameras', 'Provider only', false],
    ['Edit pricing or restrictions', 'Provider only', false]
  ].map(([label, value, allowed]) =>
    `<div class="permission-row ${allowed ? '' : 'denied'}"><span>${escapeHtml(label)}</span><span class="status-pill">${allowed ? '<span class="status-dot"></span>' : '<span class="status-dot danger"></span>'}${escapeHtml(value)}</span></div>`
  ).join('');

  requestAnimationFrame(() => renderThreeDeck(lot, assignment, layout));
}

function renderDriverContext(lot, assignment, guidance, cameraSync) {
  const target = document.getElementById('driverContextBar');
  if (!target) return;
  const metrics = getOccupancyMetrics(lot);
  target.innerHTML = `
    <div>
      <span class="driver-guidance-kicker">Driver guidance mission</span>
      <h2>${escapeHtml(assignment.destinationLevelLabel)} · ${escapeHtml(assignment.zoneLabel)} · ${escapeHtml(assignment.spot)}</h2>
      <p>${escapeHtml(lot.name)} is routing you from Gate A to a camera-confirmed destination outside restricted zones. ${state.rerouteNotice ? escapeHtml(state.rerouteNotice) : 'IRIS is monitoring occupancy for reroute risk.'}</p>
    </div>
    <div class="driver-context-grid">
      <div class="driver-context-stat"><span>Open spaces</span><strong>${metrics.open.toLocaleString()}</strong></div>
      <div class="driver-context-stat"><span>ETA</span><strong>${escapeHtml(guidance.eta)}</strong></div>
      <div class="driver-context-stat"><span>Camera sync</span><strong>${escapeHtml(cameraSync.label)}</strong></div>
      <div class="driver-context-stat"><span>Reroute risk</span><strong>${lot.occupancy > 86 ? 'Elevated' : 'Low'}</strong></div>
    </div>
  `;
}

function renderDriverGuidancePanel(lot, assignment, guidance, cameraSync) {
  const panel = document.getElementById('driverGuidancePanel');
  const facility = document.getElementById('driverFacilityCard');
  if (!panel || !facility) return;
  const metrics = getOccupancyMetrics(lot);
  const health = getCameraHealth(lot);
  const validation = (lot.validationRules || lot.pricingRules || 'No validation required').split(',')[0];
  panel.innerHTML = `
    <div class="driver-assignment-card">
      <span>Assigned and reserved for you</span>
      <h2>${escapeHtml(assignment.destinationLevelLabel)} · ${escapeHtml(assignment.zoneLabel)} · ${escapeHtml(assignment.spot)}</h2>
      <div class="driver-assignment-meta">
        <span class="status-pill"><span class="status-dot"></span>Open</span>
        <span class="status-pill"><span class="status-dot"></span>Camera confirmed</span>
        <span class="status-pill">${cameraSync.confidence}% confidence</span>
        <span class="status-pill">${escapeHtml(guidance.walkingDistance)} walk</span>
      </div>
      <div class="route-progress" aria-label="Route progress" style="margin-top: 2px;"><span style="--value: ${assignment.routeProgress}%;"></span></div>
    </div>
    ${state.rerouteNotice ? `<div class="reroute-alert"><strong>IRIS route status</strong>${escapeHtml(state.rerouteNotice)}</div>` : ''}
    <div class="driver-live-card">
      <strong>Live availability</strong>
      <p>${metrics.open.toLocaleString()} spaces open · ${metrics.occupancyRate}% occupied · last camera sync ${escapeHtml(cameraSync.lastScanLabel)}. Reroute risk is ${lot.occupancy > 86 ? 'elevated' : 'low'}.</p>
      <p><strong>Validation:</strong> ${escapeHtml(validation)}.</p>
    </div>
    <div class="assist-card">
      <strong>${escapeHtml(guidance.reasonTitle)}</strong>
      <span>${escapeHtml(guidance.reason)} Best balance of availability and walking distance.</span>
      <div class="driver-ai-list">
        <span>Open</span><span>Camera-confirmed</span><span>Near ramp exit</span><span>Outside restricted zones</span>
      </div>
    </div>
  `;
  facility.innerHTML = `
    <strong>${escapeHtml(lot.name)}</strong>
    <p>${escapeHtml(lot.address)} · ${lot.levels} levels · ${health.online}/${health.total} cameras online · ${metrics.open.toLocaleString()} open spaces.</p>
  `;
}

function getDriverGuidance(lot, assignment) {
  const open = getOpenSpots(lot);
  const layout = ensureSpatialLayout(lot);
  const levelStats = getOccupancyByLevel(lot, assignment.destinationLevel);
  const zoneStats = getOccupancyByZone(lot, layout, ASSIGNED_ZONE, assignment.destinationLevel);
  const cameraSync = getCameraSyncState(lot);
  const walkingFeet = assignment.destinationLevel * 38 + 72;
  const etaSeconds = Math.max(45, Math.round((100 - assignment.routeProgress) * 1.4));
  const validation = lot.validationRules || lot.pricingRules || 'No validation required in this demo.';
  const eta = `${Math.floor(etaSeconds / 60)}:${String(etaSeconds % 60).padStart(2, '0')}`;
  return {
    eta,
    walkingDistance: `${walkingFeet} ft`,
    metrics: [
      { label: 'ETA to stall', value: eta },
      { label: 'Walking distance', value: `${walkingFeet} ft` },
      { label: 'Zone B density', value: `${zoneStats.open}/${zoneStats.total} open` },
      { label: 'Camera confidence', value: `${cameraSync.confidence}%` },
      { label: 'Availability', value: `${open} open` },
      { label: 'Validation', value: validation.split(',')[0] }
    ],
    reasonTitle: `Why ${assignment.spot}?`,
    reason: ASSIGNED_SPOT_REASON,
    waypoints: getRouteWaypoints(assignment),
    steps: [
      { title: 'Enter Gate A', detail: `Camera ${assignment.cameraId} confirms an open route into ${lot.name}.` },
      { title: `Climb to ${assignment.destinationLevelLabel}`, detail: `Stay on the cyan guidance path and follow ramp markers to ${assignment.zoneLabel}.` },
      { title: `Continue to Zone ${ASSIGNED_ZONE}`, detail: `${levelStats.open} Level ${assignment.destinationLevel} spaces remain open; Zone B has ${zoneStats.open} demo-ready stalls.` },
      { title: `Park in ${assignment.spot}`, detail: `Destination is reserved in the demo state while occupancy continues to sync live.` }
    ]
  };
}

function renderAccountView() {
  const permissions = state.currentRole === 'provider' ? state.provider.permissions : state.driver.permissions;
  document.getElementById('accountPermissions').innerHTML = permissions.map((permission) =>
    `<div class="permission-row"><span>${escapeHtml(permission)}</span><span class="status-pill"><span class="status-dot"></span>Allowed</span></div>`
  ).join('');

  const providerTypesList = document.getElementById('providerTypesList');
  providerTypesList.innerHTML = providerTypes.map((type) => `<span class="iris-chip">${escapeHtml(type)}</span>`).join('');
}

function getDriverAssignment(lot) {
  const layout = syncSpatialLayoutFromOccupancy(lot);
  const activeLevel = getActiveLevel(lot);
  const destinationLevel = getAssignedLevel(lot);
  const assignedSpot = getAssignedSpot(layout, lot);
  const recommended = assignedSpot
    || getRecommendedSpot(layout, destinationLevel)
    || layout.spots.find((spot) => spot.level === destinationLevel)
    || layout.spots[0];
  const zone = ASSIGNED_ZONE;
  const zoneInitial = ASSIGNED_ZONE;
  const spot = ASSIGNED_SPOT;
  const routeProgress = Math.max(8, Math.min(92, state.driverProgress || 42));
  const camera = lot.cameras.find((item) => item.level === destinationLevel && item.zone === ASSIGNED_ZONE)
    || lot.cameras.find((item) => item.level === destinationLevel)
    || lot.cameras[0];
  return {
    level: destinationLevel,
    activeLevel,
    activeLevelLabel: `Level ${activeLevel}`,
    destinationLevel,
    destinationLevelLabel: `Level ${destinationLevel}`,
    levelLabel: `Level ${destinationLevel}`,
    zone,
    zoneLabel: `Zone ${zone}`,
    zoneInitial,
    spot,
    spotId: recommended?.id || null,
    coordinates: recommended ? { x: recommended.x, y: recommended.y, z: recommended.z } : null,
    cameraId: camera?.id || `ED1-L${destinationLevel}-${zone}`,
    confidence: camera?.confidence || averageConfidence(lot),
    routeProgress,
    syncTime: layout.updatedAt,
    primary: `Enter Gate A, climb to Level ${destinationLevel}`,
    secondary: `Follow the premium cyan route to Zone ${zone}. Your destination is spot ${spot}; IRIS keeps it reserved while live camera occupancy updates around you.`
  };
}

function getRecommendedSpot(layout, level) {
  const candidates = layout.spots.filter((spot) => spot.level === level && spot.status === 'available' && spot.type !== 'reserved');
  if (!candidates.length) return layout.spots.find((spot) => spot.level === level && spot.type !== 'reserved') || null;
  return candidates[(state.liveSyncTick || 0) % candidates.length];
}

function getPreferredDriverSpot(layout, lot, level) {
  const preferredLabel = ASSIGNED_SPOT;
  if (!preferredLabel) return null;
  return layout.spots.find((spot) =>
    spot.level === level
    && spot.label === preferredLabel
    && spot.type !== 'reserved'
  ) || null;
}
