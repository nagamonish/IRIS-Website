// Hash routing, role-gated shell navigation, and command bar actions.
window.IRIS = window.IRIS || {};

function replaceHash(nextHash) {
  const nextUrl = `${window.location.pathname}${window.location.search}${nextHash || ''}`;
  try {
    window.history.replaceState(null, '', nextUrl);
  } catch (error) {
    if (nextHash) window.location.hash = nextHash;
  }
}

function showPlatformMode() {
  document.body.classList.add('platform-active');
  document.body.classList.remove('demo-active');
  if (window.location.hash !== '#platform') replaceHash('#platform');
}

function showProductDemo({ keepUrl = false } = {}) {
  document.body.classList.remove('platform-active');
  document.body.classList.add('demo-active');
  if (!keepUrl && window.location.hash) replaceHash('');
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (typeof window.goToScene === 'function') {
    window.goToScene(0, { force: true });
  }
}

function openSavedPlatform() {
  if (state.currentRole === 'provider' && state.provider.onboarded) {
    openShell('provider', state.activeView);
  } else if (state.currentRole === 'driver') {
    openShell('driver', state.activeView);
  } else {
    openRoleGate();
  }
}

function routeFromHash() {
  if (window.location.hash === '#platform') {
    openSavedPlatform();
  } else {
    showProductDemo({ keepUrl: true });
  }
}

function openRoleGate() {
  showPlatformMode();
  roleGate.hidden = false;
  providerSignup.hidden = true;
  appShell.hidden = true;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function openProviderSignup() {
  showPlatformMode();
  roleGate.hidden = true;
  providerSignup.hidden = false;
  appShell.hidden = true;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function openShell(role, viewId) {
  showPlatformMode();
  state.currentRole = role;
  state.activeView = viewId || (role === 'driver' ? 'driver' : 'provider');
  if (role === 'driver') state.activeView = state.activeView === 'provider' || state.activeView === 'detection' ? 'driver' : state.activeView;
  roleGate.hidden = true;
  providerSignup.hidden = true;
  appShell.hidden = false;
  window.scrollTo({ top: 0, behavior: 'auto' });
  saveState();
  renderShell();
}

function selectRole(role) {
  if (role === 'provider' && !state.provider.onboarded) {
    state.currentRole = 'provider';
    saveState();
    openProviderSignup();
    return;
  }
  openShell(role);
}

function renderShell() {
  appShell.dataset.role = state.currentRole || '';
  currentRoleLabel.textContent = state.currentRole === 'provider'
    ? `Provider - ${state.provider.organizationName}`
    : 'Driver - free access';

  renderSidebarStatus();
  renderNav();
  renderActiveView();
}

function renderSidebarStatus() {
  const target = document.getElementById('sidebarStatus');
  if (!target) return;
  const lots = getAllLots();
  const metrics = getPortfolioMetrics(lots);
  const active = getActiveFacility();
  const health = active ? getCameraHealth(active) : { online: 0, total: 0, confidence: 0 };
  const roleLabel = state.currentRole === 'provider' ? state.provider.providerType : 'Free driver workspace';
  target.innerHTML = `
    <div class="sidebar-status-row"><span>Workspace</span><strong>${escapeHtml(roleLabel)}</strong></div>
    <div class="sidebar-status-row"><span><i class="sync-dot" aria-hidden="true"></i> Live sync</span><strong>${metrics.openSpots.toLocaleString()} open</strong></div>
    <div class="sidebar-status-row"><span>Cameras online</span><strong>${health.online}/${health.total}</strong></div>
    <div class="sidebar-status-row"><span>Local data</span><strong>Persisted</strong></div>
  `;
}

function renderNav() {
  roleNav.innerHTML = '';
  const items = navConfig[state.currentRole] || [];
  items.forEach((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.view = item.id;
    button.className = state.activeView === item.id ? 'active' : '';
    button.innerHTML = `${icons[item.icon] || ''}<span>${item.label}</span>`;
    button.addEventListener('click', () => {
      state.activeView = item.id;
      saveState();
      renderActiveView();
    });
    roleNav.appendChild(button);
  });
}

function renderActiveView() {
  const allowed = (navConfig[state.currentRole] || []).map((item) => item.id);
  if (!allowed.includes(state.activeView)) {
    state.activeView = state.currentRole === 'driver' ? 'driver' : 'provider';
    saveState();
  }
  document.querySelectorAll('.iris-platform .view').forEach((view) => view.classList.remove('active'));
  const view = document.getElementById(`${state.activeView}View`);
  if (view) view.classList.add('active');

  const title = titles[state.activeView] || titles.provider;
  viewTitle.textContent = title.title;
  viewSubtitle.textContent = title.subtitle;
  renderActions();
  renderNav();

  if (state.activeView === 'provider') renderProviderView();
  if (state.activeView === 'detection') renderDetectionView();
  if (state.activeView === 'driver') renderDriverView();
  if (state.activeView === 'account') renderAccountView();
}

function renderActions() {
  viewActions.innerHTML = '';
  if (state.activeView === 'provider' && state.currentRole === 'provider') {
    const add = document.createElement('button');
    add.className = 'iris-btn primary';
    add.type = 'button';
    add.innerHTML = `${icons.plus} Add parking lot`;
    add.addEventListener('click', () => openLotDrawer());
    viewActions.appendChild(add);
  }

  if (state.activeView === 'driver') {
    const assign = document.createElement('button');
    assign.className = 'iris-btn primary';
    assign.type = 'button';
    assign.innerHTML = `${icons.route} Reassign nearest spot`;
    assign.addEventListener('click', () => {
      const lot = getDriverLot();
      if (!lot) return;
      state.driverLevel = Math.min(3, lot.levels);
      state.driverSpotLabel = lot.id === 'lot-east1' ? 'B-329' : state.driverSpotLabel;
      state.driverProgress = 18;
      state.rerouteNotice = 'Reroute refreshed: B-329 remains the best camera-confirmed option.';
      syncSpatialLayoutFromOccupancy(lot);
      saveState();
      renderDriverView();
    });
    viewActions.appendChild(assign);
  }
}
