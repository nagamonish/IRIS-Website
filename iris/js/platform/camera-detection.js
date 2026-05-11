// Camera detection pipeline, camera-to-space mapping, and occupancy scan simulation.
window.IRIS = window.IRIS || {};

function renderDetectionView() {
  const lot = getSelectedLot() || getAllLots()[0];
  const narrative = getDetectionNarrative(lot);
  renderDetectionHero(lot, narrative);
  const pipeline = [
    { label: 'Camera ingest', value: `${lot?.cameras.length || 0} feeds online`, status: 'Complete' },
    { label: 'Space detection', value: `${detectedSpaces(lot).toLocaleString()} spaces inferred`, status: 'Live' },
    { label: 'Lot mapping', value: `${lot?.levels || 0} levels, ${(lot?.zones || []).length} zones`, status: 'Mapped' },
    { label: 'Occupancy publish', value: `${lot?.occupancy || 0}% occupied`, status: 'Streaming' }
  ];

  document.getElementById('pipelineList').innerHTML = `
    <div class="intelligence-card">
      <strong>${escapeHtml(narrative.title)}</strong>
      <span>${escapeHtml(narrative.summary)}</span>
      <div class="scan-meter" aria-hidden="true"><span style="--scan-progress: ${narrative.confidence}%;"></span></div>
    </div>
    ${renderCameraMappingPanel(lot, narrative)}
    ${pipeline.map((item) => `
    <div class="pipeline-row">
      <div><strong>${escapeHtml(item.label)}</strong><br><span>${escapeHtml(item.value)}</span></div>
      <span class="status-pill"><span class="status-dot"></span>${escapeHtml(item.status)}</span>
    </div>
    `).join('')}
    <div class="activity-list">
      ${narrative.actions.map((action) => `<div class="activity-item"><strong>${escapeHtml(action.title)}</strong><span>${escapeHtml(action.detail)}</span></div>`).join('')}
    </div>
  `;

  renderCameraList(lot);
}

function renderCameraMappingPanel(lot, narrative) {
  if (!lot) return '';
  const lastScan = state.lastScan?.lotId === lot.id ? state.lastScan : null;
  const health = getCameraHealth(lot);
  const assignedLevel = getAssignedLevel(lot);
  const cells = lot.cameras.map((camera) => {
    const statusClass = camera.status === 'offline' ? 'offline' : camera.status === 'calibrating' ? 'calibrating' : 'online';
    const changed = Boolean(lastScan && camera.level === assignedLevel);
    return `
      <div class="vision-map-cell ${statusClass} ${changed ? 'changed' : ''}">
        <strong>${escapeHtml(camera.id)}</strong>
        <span>Level ${camera.level} · Zone ${escapeHtml(camera.zone)}<br>${camera.spacesDetected.toLocaleString()} spaces mapped to stall coordinates</span>
        <em>${escapeHtml(camera.status)} · ${camera.confidence}% confidence</em>
      </div>
    `;
  }).join('');
  return `
    <div class="vision-map-panel" aria-label="Camera-to-space visual mapping">
      <div class="vision-map-head">
        <div>
          <strong>Camera-to-space map</strong>
          <span>IRIS links every feed to a floor, zone, confidence band, and driver-visible occupancy state.</span>
        </div>
        <span class="status-pill"><span class="status-dot ${health.calibrating ? 'warning' : ''}"></span>${lastScan ? 'Synced' : 'Idle'} · ${health.confidence}% avg</span>
      </div>
      <div class="vision-map-grid">${cells}</div>
      <div class="camera-explain-grid">
        <div><span>Last update</span><strong>${escapeHtml(lastScan?.time || 'Not scanned')}</strong></div>
        <div><span>Affected spaces</span><strong>${lastScan ? `${lastScan.changes} changed · ${lastScan.openSpots.toLocaleString()} open` : `${detectedSpaces(lot).toLocaleString()} mapped`}</strong></div>
        <div><span>IRIS recommendation</span><strong>${escapeHtml(narrative.actions.at(-1)?.detail || 'Keep live sync enabled.')}</strong></div>
      </div>
    </div>
  `;
}

function renderDetectionHero(lot, narrative) {
  const target = document.getElementById('detectionHero');
  if (!target || !lot) return;
  const health = getCameraHealth(lot);
  const lastScan = state.lastScan?.lotId === lot.id ? state.lastScan : null;
  target.innerHTML = `
    <div>
      <span class="driver-guidance-kicker">Autopark Vision AI</span>
      <h2>${escapeHtml(lot.name)} camera intelligence</h2>
      <p>${escapeHtml(narrative.summary)} IRIS maps camera observations to level, zone, stall state, and driver routing in the same local state model.</p>
      <div class="driver-assignment-meta" style="margin-top: 12px;">
        <span class="status-pill"><span class="status-dot"></span>${health.online} online</span>
        <span class="status-pill"><span class="status-dot ${health.calibrating ? 'warning' : ''}"></span>${health.calibrating} calibrating</span>
        <span class="status-pill">${lastScan ? `${lastScan.changes} spaces changed` : 'Awaiting scan'}</span>
      </div>
    </div>
    <div class="detection-hero-grid">
      <div class="detection-stat"><span>Confidence</span><strong>${health.confidence}%</strong></div>
      <div class="detection-stat"><span>Detected spaces</span><strong>${detectedSpaces(lot).toLocaleString()}</strong></div>
      <div class="detection-stat"><span>Last scan</span><strong>${escapeHtml(lastScan?.time || 'Not scanned')}</strong></div>
      <div class="detection-stat"><span>Sync status</span><strong>${lastScan ? 'Updated' : 'Idle'}</strong></div>
    </div>
  `;
}

function renderCameraList(lot) {
  const list = document.getElementById('cameraList');
  if (!lot) {
    list.innerHTML = '<div class="empty-state">Select a facility to inspect camera assignments.</div>';
    return;
  }
  list.innerHTML = lot.cameras.map((camera) => `
    <div class="camera-row">
      <div><strong>${escapeHtml(camera.id)}</strong><br><span>Level ${camera.level} · Zone ${escapeHtml(camera.zone)} · ${camera.spacesDetected} spaces</span></div>
      <span class="status-pill"><span class="status-dot ${camera.status === 'calibrating' ? 'warning' : ''}"></span>${escapeHtml(camera.status)} · ${camera.confidence}%</span>
    </div>
  `).join('');
}

function getDetectionNarrative(lot) {
  if (!lot) {
    return {
      title: 'No facility selected',
      summary: 'Select a lot to inspect camera inference, stall mapping, and occupancy sync.',
      confidence: 0,
      actions: []
    };
  }
  const confidence = averageConfidence(lot);
  const calibrating = lot.cameras.filter((camera) => camera.status === 'calibrating').length;
  const title = confidence >= 95 ? 'IRIS vision confidence is strong' : confidence >= 90 ? 'IRIS vision is monitoring calibration drift' : 'IRIS recommends camera review';
  const scanTime = state.lastScan?.lotId === lot.id ? ` Last scan ${state.lastScan.time}.` : '';
  const summary = `${lot.cameras.length} camera${lot.cameras.length === 1 ? '' : 's'} cover ${detectedSpaces(lot).toLocaleString()} detected spaces across ${lot.levels} level${lot.levels === 1 ? '' : 's'} with ${confidence}% average confidence.${scanTime}`;
  const actions = [
    {
      title: calibrating ? `${calibrating} camera${calibrating === 1 ? '' : 's'} calibrating` : 'Camera coverage stable',
      detail: calibrating ? 'Finish calibration before using this zone for premium reserved routing.' : 'No blind zones detected in the mapped demo layout.'
    },
    {
      title: `${getOpenSpots(lot).toLocaleString()} driver-ready spaces`,
      detail: 'Available spaces are pushed into the provider dashboard and driver 3D route planner.'
    },
    {
      title: 'Recommended action',
      detail: lot.occupancy > 88 ? 'Enable overflow pricing or redirect drivers to a lower-occupancy facility.' : 'Keep live sync enabled and continue assigning nearest validated spaces.'
    }
  ];
  return { title, summary, confidence, actions };
}

function runDetectionScan() {
  const lot = getSelectedLot();
  if (!lot) return;
  const previousOpen = getOpenSpots(lot);
  lot.cameras = lot.cameras.map((camera) => {
    const count = lot.spotCounts[camera.level - 1] || Math.round(lot.totalCapacity / lot.levels);
    return {
      ...camera,
      status: 'online',
      spacesDetected: count,
      confidence: Math.min(99, camera.confidence + Math.floor(Math.random() * 5) + 1)
    };
  });
  lot.occupancy = Math.max(18, Math.min(96, lot.occupancy + Math.round(Math.random() * 10 - 4)));
  syncSpatialLayoutFromOccupancy(lot);
  const nextOpen = getOpenSpots(lot);
  state.lastScan = {
    lotId: lot.id,
    time: formatSyncTime(),
    confidence: averageConfidence(lot),
    openSpots: nextOpen,
    affectedSpaces: detectedSpaces(lot),
    changes: Math.abs(nextOpen - previousOpen),
    status: 'updated'
  };
  state.driverLotId = lot.id;
  state.driverLevel = getAssignedLevel(lot);
  state.rerouteNotice = Math.abs(nextOpen - previousOpen) > 8
    ? 'Camera scan detected a meaningful occupancy shift; IRIS refreshed the route and kept B-329 reserved.'
    : 'Camera scan confirmed the route is stable and B-329 remains available.';
  saveState();
  renderDetectionView();
  renderProviderView();
  if (state.activeView === 'driver') renderDriverView();
}

function detectedSpaces(lot) {
  if (!lot) return 0;
  return lot.cameras.reduce((sum, camera) => sum + camera.spacesDetected, 0);
}

function getOpenSpots(lot) {
  return Math.max(0, Math.round(lot.totalCapacity * (1 - lot.occupancy / 100)));
}

function updateOccupancyFromScan() {
  return runDetectionScan();
}

window.IRIS.cameraDetection = { runDetectionScan, updateOccupancyFromScan, detectedSpaces };
