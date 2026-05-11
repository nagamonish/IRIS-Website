// App bootstrap and cross-feature event wiring.
window.IRIS = window.IRIS || {};

function resetDemoData() {
  state = clone(seedState);
  try { window.localStorage.removeItem(STORAGE_KEY); } catch (error) {}
  openRoleGate();
  initProviderTypes();
}

function syncOccupancyFrame({ force = false } = {}) {
  if (!force && !document.body.classList.contains('platform-active')) return;
  state.liveSyncTick = (state.liveSyncTick || 0) + 1;
  state.driverProgress = Math.max(8, Math.min(92, (state.driverProgress || 34) + 7));
  if (state.driverProgress >= 92) state.driverProgress = 18;

  state.provider.properties.forEach((property) => {
    property.facilities.forEach((lot) => {
      const drift = ((state.liveSyncTick + lot.id.length) % 5) - 2;
      lot.occupancy = Math.max(8, Math.min(98, lot.occupancy + drift));
      lot.cameras = lot.cameras.map((camera, index) => ({
        ...camera,
        status: 'online',
        confidence: Math.max(88, Math.min(99, camera.confidence + ((state.liveSyncTick + index) % 3 === 0 ? 1 : 0))),
        spacesDetected: lot.spotCounts[camera.level - 1] || camera.spacesDetected
      }));
      syncSpatialLayoutFromOccupancy(lot);
    });
  });

  saveState();
  if (state.activeView === 'provider') renderProviderView();
  if (state.activeView === 'detection') renderDetectionView();
  if (state.activeView === 'driver') renderDriverView();
}

function startOccupancySync() {
  if (occupancySyncTimer) return;
  occupancySyncTimer = window.setInterval(syncOccupancyFrame, OCCUPANCY_SYNC_MS);
}

function bindEvents() {
  document.querySelectorAll('[data-role-choice]').forEach((button) => {
    button.addEventListener('click', () => selectRole(button.dataset.roleChoice));
  });

  document.getElementById('openProductDemo').addEventListener('click', showProductDemo);
  document.getElementById('returnToPlatform').addEventListener('click', openSavedPlatform);
  document.getElementById('returnToSlideshow').addEventListener('click', () => showProductDemo());
  document.getElementById('backToRoles').addEventListener('click', openRoleGate);
  document.getElementById('switchRole').addEventListener('click', () => {
    state.currentRole = null;
    saveState();
    openRoleGate();
  });
  document.getElementById('resetDemo').addEventListener('click', () => {
    const confirmed = window.confirm('Reset IRIS demo data to the polished seed state? Local provider edits, camera scans, and role selection will be cleared.');
    if (!confirmed) return;
    resetDemoData();
  });

  document.querySelectorAll('[name="providerTypeChoice"]').forEach((input) => {
    input.addEventListener('change', () => {
      const select = document.getElementById('providerType');
      if (input.checked && select) select.value = input.value;
    });
  });
  document.getElementById('providerType').addEventListener('change', (event) => {
    document.querySelectorAll('[name="providerTypeChoice"]').forEach((input) => {
      input.checked = input.value === event.target.value;
    });
  });
  document.querySelectorAll('[name="billingPlanChoice"]').forEach((input) => {
    input.addEventListener('change', () => {
      const select = document.getElementById('billingPlan');
      if (input.checked && select) select.value = input.value;
    });
  });
  document.getElementById('billingPlan').addEventListener('change', (event) => {
    document.querySelectorAll('[name="billingPlanChoice"]').forEach((input) => {
      input.checked = input.value === event.target.value;
    });
  });

  document.getElementById('providerSignupForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selectedType = String(form.get('providerType') || 'Commercial Parking Company');
    const typeChoice = document.querySelector('[name="providerTypeChoice"]:checked')?.value;
    const selectedPlan = String(form.get('billingPlan') || 'Operator Pro - paid monthly');
    const planChoice = document.querySelector('[name="billingPlanChoice"]:checked')?.value;
    state.provider.onboarded = true;
    state.provider.organizationName = String(form.get('orgName') || 'Parking Provider');
    state.provider.providerType = String(typeChoice === selectedType ? typeChoice : selectedType);
    state.provider.contactName = String(form.get('contactName') || '');
    state.provider.contactEmail = String(form.get('contactEmail') || '');
    state.provider.billing.plan = String(planChoice === selectedPlan ? planChoice : selectedPlan);
    state.provider.billing.status = 'Active paid workspace';
    state.provider.providerParking.freeInManagedLots = document.getElementById('freeParking').checked;
    const firstProperty = String(form.get('firstProperty') || '').trim();
    if (firstProperty && !state.provider.properties.some((property) => property.name === firstProperty)) {
      const levels = Math.max(1, Number(form.get('firstLevels')) || 1);
      const totalCapacity = Math.max(1, Number(form.get('firstCapacity')) || 120);
      const spotCounts = parseSpotCounts('', levels, totalCapacity);
      state.provider.properties.push({
        id: `prop-${Date.now()}`,
        name: firstProperty,
        address: String(form.get('firstPropertyAddress') || 'New provider address'),
        providerType: state.provider.providerType,
        notes: String(form.get('providerNotes') || ''),
        facilities: [{
          id: `lot-${Date.now()}`,
          name: `${firstProperty} Primary ${String(form.get('firstFacilityType') || 'Garage')}`,
          address: String(form.get('firstPropertyAddress') || 'New provider address'),
          type: String(form.get('firstFacilityType') || 'Garage'),
          levels,
          totalCapacity,
          spotCounts,
          reserved: Math.round(totalCapacity * 0.06),
          handicap: Math.max(2, Math.round(totalCapacity * 0.02)),
          ev: Math.max(2, Math.round(totalCapacity * 0.025)),
          staff: Math.round(totalCapacity * 0.08),
          visitor: Math.round(totalCapacity * 0.16),
          operatingHours: String(form.get('onboardingHours') || '24/7'),
          pricingRules: String(form.get('onboardingValidation') || 'Visitor validation and permit rules'),
          validationRules: String(form.get('onboardingValidation') || 'Visitor validation and permit rules'),
          restrictions: 'Provider-defined rules by visitor, staff, permit, event, and restricted zones.',
          notes: String(form.get('providerNotes') || ''),
          spatialLayoutNotes: 'Seeded during provider onboarding from capacity, levels, and camera assumptions.',
          metadata: 'Provider onboarding seeded facility',
          images: [],
          occupancy: 48,
          cameras: Array.from({ length: Math.min(levels, 4) }, (_, index) => ({
            id: `ONB-CAM-L${index + 1}-B`,
            level: index + 1,
            zone: index + 1 === ASSIGNED_LEVEL ? ASSIGNED_ZONE : 'A',
            status: 'online',
            spacesDetected: spotCounts[index] || spotCounts[0],
            confidence: 93 + (index % 3)
          })),
          zones: ['A', 'B', 'Visitor']
        }]
      });
    }
    if (!getSelectedProperty()?.facilities?.length) {
      const populated = state.provider.properties.find((property) => property.facilities.length);
      state.selectedPropertyId = populated?.id || state.provider.properties[0]?.id || null;
      state.selectedLotId = populated?.facilities[0]?.id || null;
    }
    openShell('provider', 'provider');
  });

  document.getElementById('closeLotDrawer').addEventListener('click', closeLotDrawer);
  document.getElementById('cancelLot').addEventListener('click', closeLotDrawer);
  document.getElementById('lotDrawer').addEventListener('click', (event) => {
    if (event.target === lotDrawer) closeLotDrawer();
  });
  document.getElementById('lotForm').addEventListener('submit', saveLot);
  document.getElementById('deleteLot').addEventListener('click', deleteSelectedLot);
  document.getElementById('runScan').addEventListener('click', runDetectionScan);
  ['levels', 'capacity', 'spotCounts', 'reservedSpots', 'handicapSpots', 'evSpots', 'staffSpots', 'visitorSpots'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', updateLotComputedSummary);
  });
  document.getElementById('sceneDetailClose').addEventListener('click', () => {
    state.selectedSceneTarget = null;
    state.sceneDetailDismissed = true;
    renderSceneDetail(getDriverLot(), getDriverLot() ? getDriverAssignment(getDriverLot()) : null);
    renderDriverView();
  });
  document.querySelectorAll('[data-vision-mode]').forEach((button) => {
    button.addEventListener('click', () => setVisionMode(button.dataset.visionMode));
  });
  document.querySelectorAll('[data-vision-action]').forEach((button) => {
    button.addEventListener('click', () => setVisionAction(button.dataset.visionAction));
  });
  document.querySelectorAll('[data-vision-zoom]').forEach((button) => {
    button.addEventListener('click', () => setVisionZoom(button.dataset.visionZoom));
  });
  startOccupancySync();
}

function boot() {
  initProviderTypes();
  bindEvents();
  window.addEventListener('hashchange', routeFromHash);
  routeFromHash();
}

state = loadState();
state.driverSpotLabel = ASSIGNED_SPOT;
state.driverLevel = getActiveLevel(getDriverLot()) || ASSIGNED_LEVEL;

window.IRIS.app = {
  boot,
  resetDemoData,
  updateOccupancyFromScan,
  getActiveRole,
  getActiveProvider,
  getActiveFacility,
  getAssignedSpot,
  getOccupancyMetrics,
  getCameraHealth,
  getFacilityAlerts,
  getDriverRoute
};

boot();
