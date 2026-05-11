// Provider command center, metrics, facility list, detail tabs, and spatial console.
window.IRIS = window.IRIS || {};

function renderProviderView() {
  const properties = state.provider.properties;
  const lots = getAllLots();
  const metrics = getPortfolioMetrics(lots);
  const paidStatus = state.provider.billing.status;

  renderProviderHero(metrics);
  renderProviderOpsRail(metrics, lots);
  document.getElementById('providerMetrics').innerHTML = [
    metricMarkup('Properties', properties.length, `${lots.length} facilities managed`),
    metricMarkup('Total spaces', metrics.totalCapacity.toLocaleString(), `${metrics.openSpots.toLocaleString()} open right now`),
    metricMarkup('Occupied spaces', (metrics.totalCapacity - metrics.openSpots).toLocaleString(), `${metrics.occupancyRate}% portfolio occupancy`),
    metricMarkup('Revenue est.', `$${metrics.revenueEstimate.toLocaleString()}`, 'Today, simulated from rules'),
    metricMarkup('Camera health', `${metrics.avgConfidence}%`, `${metrics.cameraCount} mapped cameras`),
    metricMarkup('Alerts', metrics.alerts.length, metrics.alerts[0] || 'No urgent action'),
    metricMarkup('Facilities online', `${metrics.onlineLots}/${lots.length}`, 'Live camera sync enabled'),
    metricMarkup('Billing', paidStatus.replace(' paid workspace', ''), state.provider.providerParking.freeInManagedLots ? 'Provider parking comp enabled' : 'Provider parking billed')
  ].join('');

  renderPropertyTabs();
  renderFacilityToolbar();
  renderLotRows();
  renderLotDetail();
}

function renderProviderOpsRail(metrics, lots) {
  const target = document.getElementById('providerOpsRail');
  if (!target) return;
  const selected = getSelectedLot();
  const alerts = metrics.alerts.slice(0, 3);
  const lastScan = state.lastScan ? `${state.lastScan.time} · ${state.lastScan.changes} changed` : 'No scan run this session';
  const selectedHealth = selected ? getCameraHealth(selected) : { online: 0, total: 0, confidence: 0 };
  target.innerHTML = `
    <div class="ops-card accent">
      <span>Live operation queue</span>
      <strong>${alerts[0] ? escapeHtml(alerts[0]) : 'Portfolio stable. No urgent intervention.'}</strong>
      <div class="ops-chip-row">
        <span class="status-pill"><span class="status-dot"></span>${metrics.onlineLots}/${lots.length} online</span>
        <span class="status-pill">${metrics.occupancyRate}% occupied</span>
      </div>
    </div>
    <div class="ops-card">
      <span>Selected facility health</span>
      <strong>${escapeHtml(selected?.name || 'No facility selected')}</strong>
      <p>${selected ? `${selectedHealth.online}/${selectedHealth.total} cameras online · ${selectedHealth.confidence}% average confidence · ${getOpenSpots(selected).toLocaleString()} open spaces.` : 'Choose a facility to inspect inventory, rules, and camera coverage.'}</p>
    </div>
    <div class="ops-card">
      <span>Last sync</span>
      <strong>${escapeHtml(lastScan)}</strong>
      <p>${state.lastScan ? 'Provider metrics and driver guidance were refreshed from the same occupancy event.' : 'Run a camera scan to publish a fresh simulated occupancy state.'}</p>
    </div>
  `;
}

function renderProviderHero(metrics) {
  const target = document.getElementById('providerHero');
  if (!target) return;
  const properties = state.provider.properties;
  const lots = getAllLots();
  const activeLot = getSelectedLot();
  const health = activeLot ? getCameraHealth(activeLot) : { online: 0, total: 0, confidence: metrics.avgConfidence };
  target.innerHTML = `
    <div>
      <span class="driver-guidance-kicker">Provider operating system</span>
      <h2>${escapeHtml(state.provider.organizationName)}</h2>
      <p>${escapeHtml(state.provider.providerType)} workspace managing ${properties.length} propert${properties.length === 1 ? 'y' : 'ies'} and ${lots.length} parking facilit${lots.length === 1 ? 'y' : 'ies'} with local AI occupancy simulation.</p>
      <div class="driver-assignment-meta" style="margin-top: 12px;">
        <span class="status-pill"><span class="status-dot"></span>${metrics.onlineLots}/${lots.length} facilities online</span>
        <span class="status-pill"><span class="status-dot"></span>${metrics.cameraCount} cameras mapped</span>
        <span class="status-pill">Demo-safe billing</span>
      </div>
    </div>
    <div class="provider-hero-grid">
      <div class="hero-stat"><span>Open inventory</span><strong>${metrics.openSpots.toLocaleString()} spaces</strong></div>
      <div class="hero-stat"><span>Occupancy</span><strong>${metrics.occupancyRate}% portfolio</strong></div>
      <div class="hero-stat"><span>Selected facility</span><strong>${escapeHtml(activeLot?.name || 'None')}</strong></div>
      <div class="hero-stat"><span>Camera confidence</span><strong>${health.confidence || metrics.avgConfidence}%</strong></div>
    </div>
  `;
}

function getPortfolioMetrics(lots) {
  const totalCapacity = lots.reduce((sum, lot) => sum + lot.totalCapacity, 0);
  const openSpots = lots.reduce((sum, lot) => sum + getOpenSpots(lot), 0);
  const cameraCount = lots.reduce((sum, lot) => sum + lot.cameras.length, 0);
  const confidenceTotal = lots.reduce((sum, lot) => sum + lot.cameras.reduce((camSum, camera) => camSum + camera.confidence, 0), 0);
  const onlineLots = lots.filter((lot) => lot.cameras.some((camera) => camera.status === 'online')).length;
  const occupancyRate = totalCapacity ? Math.round(((totalCapacity - openSpots) / totalCapacity) * 100) : 0;
  const revenueEstimate = lots.reduce((sum, lot) => sum + Math.round((lot.totalCapacity - getOpenSpots(lot)) * estimateRate(lot)), 0);
  const alerts = getPortfolioAlerts(lots);
  return {
    totalCapacity,
    openSpots,
    cameraCount,
    onlineLots,
    occupancyRate,
    revenueEstimate,
    avgConfidence: cameraCount ? Math.round(confidenceTotal / cameraCount) : 0,
    alerts
  };
}

function estimateRate(lot) {
  if (/monthly|resident|permit/i.test(lot.pricingRules || '')) return 2;
  if (/event/i.test(lot.validationRules || lot.restrictions || '')) return 6;
  if (/\$/.test(lot.pricingRules || '')) return 4;
  return 3;
}

function getPortfolioAlerts(lots) {
  return lots.flatMap((lot) => {
    const alerts = [];
    if (lot.occupancy >= 88) alerts.push(`${lot.name}: near capacity`);
    if (lot.cameras.some((camera) => camera.status === 'calibrating')) alerts.push(`${lot.name}: camera calibrating`);
    if (averageConfidence(lot) < 90) alerts.push(`${lot.name}: confidence below 90%`);
    return alerts;
  });
}

function averageConfidence(lot) {
  if (!lot?.cameras?.length) return 0;
  return Math.round(lot.cameras.reduce((sum, camera) => sum + camera.confidence, 0) / lot.cameras.length);
}

function renderFacilityToolbar() {
  const search = document.getElementById('facilitySearch');
  const sort = document.getElementById('facilitySort');
  const count = document.getElementById('facilityCountChip');
  if (!search || !sort || !count) return;
  search.value = state.facilityQuery || '';
  sort.value = state.facilitySort || 'occupancy-desc';
  search.oninput = () => {
    state.facilityQuery = search.value;
    saveState();
    renderLotRows();
  };
  sort.onchange = () => {
    state.facilitySort = sort.value;
    saveState();
    renderLotRows();
  };
}

function metricMarkup(label, value, delta) {
  return `<div class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong><em>${escapeHtml(delta)}</em></div>`;
}

function renderPropertyTabs() {
  const tabs = document.getElementById('propertyTabs');
  tabs.innerHTML = '';
  state.provider.properties.forEach((property) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = property.id === state.selectedPropertyId ? 'active' : '';
    button.textContent = property.name;
    button.addEventListener('click', () => {
      state.selectedPropertyId = property.id;
      state.selectedLotId = property.facilities[0]?.id || null;
      saveState();
      renderProviderView();
    });
    tabs.appendChild(button);
  });
}

function renderLotRows() {
  const rows = document.getElementById('lotRows');
  const property = getSelectedProperty();
  if (!property || property.facilities.length === 0) {
    rows.innerHTML = '<tr><td colspan="6"><div class="empty-state">No parking facilities yet. Add the first lot for this property.</div></td></tr>';
    return;
  }

  const query = String(state.facilityQuery || '').trim().toLowerCase();
  const filtered = property.facilities
    .filter((lot) => !query || [lot.name, lot.address, lot.type, lot.validationRules, lot.restrictions, lot.notes].some((value) => String(value || '').toLowerCase().includes(query)))
    .sort((a, b) => {
      const sort = state.facilitySort || 'occupancy-desc';
      if (sort === 'open-desc') return getOpenSpots(b) - getOpenSpots(a);
      if (sort === 'capacity-desc') return b.totalCapacity - a.totalCapacity;
      if (sort === 'name-asc') return a.name.localeCompare(b.name);
      return b.occupancy - a.occupancy;
    });
  const count = document.getElementById('facilityCountChip');
  if (count) count.textContent = `${filtered.length} of ${property.facilities.length} facilities`;
  if (!filtered.length) {
    rows.innerHTML = '<tr><td colspan="6"><div class="empty-state">No facilities match this search. Clear the filter or add a new lot.</div></td></tr>';
    return;
  }

  rows.innerHTML = filtered.map((lot) => {
    const open = getOpenSpots(lot);
    const statusClass = lot.occupancy > 88 ? 'danger' : lot.occupancy > 72 ? 'warning' : '';
    const health = getCameraHealth(lot);
    const alerts = getFacilityAlerts(lot);
    const lastScan = state.lastScan?.lotId === lot.id ? state.lastScan.time : 'Not scanned';
    const selected = lot.id === state.selectedLotId;
    return `
      <tr class="${selected ? 'selected' : ''}">
        <td><button class="row-link" type="button" data-select-lot="${lot.id}" ${selected ? 'aria-current="true"' : ''}>${escapeHtml(lot.name)}</button><br><span class="source-note">${escapeHtml(lot.address)}</span></td>
        <td>${escapeHtml(lot.type)}<br><span class="source-note">${lot.levels} level${lot.levels === 1 ? '' : 's'} · ${escapeHtml((lot.zones || []).slice(0, 3).join(', ') || 'A')}</span></td>
        <td>${lot.totalCapacity.toLocaleString()}<br><span class="source-note">${lot.reserved + lot.handicap + lot.ev + lot.staff + lot.visitor} specialized</span></td>
        <td>
          <span class="status-pill"><span class="status-dot ${statusClass}"></span>${open.toLocaleString()} open</span>
          <div class="lot-progress" aria-hidden="true" style="margin-top: 8px;"><span style="--value: ${lot.occupancy}%;"></span></div>
        </td>
        <td>${escapeHtml(shorten(lot.validationRules, 42))}<br><span class="source-note">${escapeHtml(alerts[0]?.title || 'Stable')}</span></td>
        <td>${health.online}/${health.total} online<br><span class="source-note">${health.confidence}% confidence · ${escapeHtml(lastScan)}</span></td>
      </tr>
    `;
  }).join('');

  rows.querySelectorAll('[data-select-lot]').forEach((button) => {
    button.addEventListener('click', () => {
      state.selectedLotId = button.dataset.selectLot;
      saveState();
      renderProviderView();
    });
  });
}

function renderLotDetail() {
  const target = document.getElementById('lotDetail');
  const lot = getSelectedLot();
  if (!lot) {
    target.innerHTML = '<div class="empty-state">Select or add a lot to manage inventory.</div>';
    return;
  }
  const layout = syncSpatialLayoutFromOccupancy(lot);
  const detailTabs = [
    ['overview', 'Overview'],
    ['levels', 'Levels'],
    ['cameras', 'Cameras'],
    ['pricing', 'Pricing'],
    ['restrictions', 'Restrictions'],
    ['spatial', 'Spatial'],
    ['activity', 'Activity']
  ];
  if (!detailTabs.some(([id]) => id === state.lotDetailTab)) state.lotDetailTab = 'overview';

  target.innerHTML = `
    <div class="detail-title">
      <div>
        <h3>${escapeHtml(lot.name)}</h3>
        <p>${escapeHtml(lot.address)}</p>
      </div>
      ${state.currentRole === 'provider' ? `<button class="iris-btn small" type="button" id="editSelectedLot">Edit</button>` : ''}
    </div>
    <div class="detail-tabs" aria-label="Facility detail sections">
      ${detailTabs.map(([id, label]) => `<button type="button" class="${state.lotDetailTab === id ? 'active' : ''}" data-detail-tab="${id}">${label}</button>`).join('')}
    </div>
    ${renderLotDetailSection(lot, layout)}
  `;

  document.getElementById('editSelectedLot')?.addEventListener('click', () => openLotDrawer(lot.id));
  target.querySelectorAll('[data-layout-action]').forEach((button) => {
    button.addEventListener('click', () => handleLayoutAction(button.dataset.layoutAction, button.dataset.layoutLot));
  });
  target.querySelectorAll('[data-detail-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      state.lotDetailTab = button.dataset.detailTab;
      saveState();
      renderLotDetail();
    });
  });
}

function renderLotDetailSection(lot, layout) {
  const tab = state.lotDetailTab || 'overview';
  if (tab === 'levels') {
    return `
      <div class="detail-grid">
        ${lot.spotCounts.map((count, index) => detailItem(`Level ${index + 1}`, `${count.toLocaleString()} spaces · ${levelZoneSummary(lot, index + 1)}`)).join('')}
      </div>
      <div class="intelligence-card"><strong>Level strategy</strong><span>IRIS uses level capacity, camera coverage, restrictions, and occupancy drift to keep assignments away from constrained areas.</span></div>
    `;
  }
  if (tab === 'cameras') {
    return `
      <div class="camera-list">
        ${lot.cameras.map((camera) => `
          <div class="camera-row">
            <div><strong>${escapeHtml(camera.id)}</strong><br><span>Level ${camera.level} · Zone ${escapeHtml(camera.zone)} · ${camera.spacesDetected} detected spaces</span></div>
            <span class="status-pill"><span class="status-dot ${camera.status === 'calibrating' ? 'warning' : ''}"></span>${escapeHtml(camera.status)} · ${camera.confidence}%</span>
          </div>
        `).join('')}
      </div>
      <div class="intelligence-card"><strong>Average confidence ${averageConfidence(lot)}%</strong><span>${escapeHtml(getDetectionNarrative(lot).summary)}</span></div>
    `;
  }
  if (tab === 'pricing') {
    return `
      <div class="detail-item"><span>Pricing rules</span><strong>${escapeHtml(lot.pricingRules)}</strong></div>
      <div class="detail-item"><span>Validation rules</span><strong>${escapeHtml(lot.validationRules)}</strong></div>
      <div class="detail-item"><span>Revenue estimate</span><strong>$${Math.round((lot.totalCapacity - getOpenSpots(lot)) * estimateRate(lot)).toLocaleString()} today</strong></div>
    `;
  }
  if (tab === 'restrictions') {
    const alerts = getFacilityAlerts(lot);
    return `
      <div class="detail-item"><span>Custom restrictions</span><strong>${escapeHtml(lot.restrictions || 'No restrictions configured')}</strong></div>
      <div class="detail-item"><span>Operating notes</span><strong>${escapeHtml(lot.notes || lot.metadata || 'No operator notes')}</strong></div>
      <div class="activity-list">
        ${alerts.map((alert) => `<div class="activity-item"><strong>${escapeHtml(alert.title)}</strong><span>${escapeHtml(alert.detail)}</span></div>`).join('')}
      </div>
    `;
  }
  if (tab === 'spatial') {
    return renderSpatialConsole(lot, layout);
  }
  if (tab === 'activity') {
    return `<div class="activity-list">${getLotActivity(lot).map((item) => `<div class="activity-item"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail)}</span></div>`).join('')}</div>`;
  }
  return `
    <div class="detail-grid">
      ${detailItem('Type', lot.type)}
      ${detailItem('Levels', lot.levels)}
      ${detailItem('Capacity', lot.totalCapacity.toLocaleString())}
      ${detailItem('Open spots', getOpenSpots(lot).toLocaleString())}
      ${detailItem('Reserved', lot.reserved)}
      ${detailItem('ADA / Handicap', lot.handicap)}
      ${detailItem('EV charging', lot.ev)}
      ${detailItem('Visitor spots', lot.visitor)}
    </div>
    <div class="detail-item"><span>Operating hours</span><strong>${escapeHtml(lot.operatingHours)}</strong></div>
    <div class="detail-item"><span>Restrictions</span><strong>${escapeHtml(lot.restrictions)}</strong></div>
    <div class="detail-item"><span>Notes / metadata</span><strong>${escapeHtml(lot.notes || lot.metadata || 'None')}</strong></div>
  `;
}

function renderSpatialConsole(lot, layout) {
  return `
    <div class="layout-console">
      <div class="panel-head" style="margin-bottom: 0;">
        <div>
          <h4>3D spatial layout</h4>
          <p>Configurable floors, stall coordinates, driving lanes, obstacles, ramps, and camera coverage zones for Tesla-style guidance.</p>
        </div>
      </div>
      <div class="layout-stat-grid">
        ${layoutStat('Mapped spots', layout.spots.length)}
        ${layoutStat('Drive lanes', layout.drivingLanes.length)}
        ${layoutStat('Obstacles', layout.obstacles.length)}
      </div>
      <div class="layout-pill-row">
        <span>${escapeHtml(layout.coordinateSystem)}</span>
        <span>${layout.levels.length} floors</span>
        <span>${layout.cameraZones.length} camera zones</span>
        <span>Updated ${escapeHtml(layout.updatedAt)}</span>
      </div>
      ${state.currentRole === 'provider' ? `
        <div class="layout-actions">
          <button class="iris-btn small" type="button" data-layout-action="regenerate" data-layout-lot="${escapeHtml(lot.id)}">Auto-map 3D layout</button>
          <button class="iris-btn small" type="button" data-layout-action="sync" data-layout-lot="${escapeHtml(lot.id)}">Sync camera zones</button>
        </div>
      ` : ''}
    </div>
  `;
}

function levelZoneSummary(lot, level) {
  const zones = (lot.zones || []).slice(0, 3).join(', ');
  const cameras = lot.cameras.filter((camera) => camera.level === level).length;
  return `${zones || 'A'} zones · ${cameras} camera${cameras === 1 ? '' : 's'}`;
}

function getLotActivity(lot) {
  const tick = state.liveSyncTick || 0;
  return [
    { title: `Occupancy ${lot.occupancy}%`, detail: `${getOpenSpots(lot).toLocaleString()} spaces open after live sync cycle ${tick}.` },
    { title: `Camera confidence ${averageConfidence(lot)}%`, detail: getDetectionNarrative(lot).summary },
    { title: 'Validation rules checked', detail: lot.validationRules || 'Provider-defined validation rules are ready for enforcement.' },
    { title: 'Driver assignment model updated', detail: 'Recommended spots use open status, floor, zone, restrictions, and route distance.' }
  ];
}

function detailItem(label, value) {
  return `<div class="detail-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></div>`;
}

function layoutStat(label, value) {
  return `<div class="layout-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></div>`;
}
