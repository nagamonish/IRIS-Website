// Spatial layout generation, Three.js rendering, interaction, and CSS 3D fallback.
window.IRIS = window.IRIS || {};

function ensureSpatialLayout(lot) {
  if (!lot.spatialLayout || lot.spatialLayout.version !== SPATIAL_LAYOUT_VERSION) {
    lot.spatialLayout = generateSpatialLayout(lot, { sourceNotes: lot.spatialLayoutNotes || 'Procedural layout generated from provider inventory fields.' });
  }
  return lot.spatialLayout;
}

function generateSpatialLayout(lot, options = {}) {
  const zones = lot.zones?.length ? lot.zones : ['A'];
  const levels = Array.from({ length: Math.max(1, lot.levels || 1) }, (_, index) => ({
    id: `L${index + 1}`,
    level: index + 1,
    label: `Level ${index + 1}`,
    elevation: Number(((index) * 0.72).toFixed(2))
  }));
  const spots = [];
  const drivingLanes = [];
  const obstacles = [];
  const ramps = [];
  const cols = 10;
  const rows = 4;

  levels.forEach(({ level, elevation }) => {
    drivingLanes.push({
      id: `lane-L${level}-main`,
      level,
      points: [
        { x: -3.65, y: elevation + 0.2, z: 2.5 },
        { x: -1.45, y: elevation + 0.2, z: 1.08 },
        { x: 1.7, y: elevation + 0.2, z: 0.1 },
        { x: 3.2, y: elevation + 0.2, z: -1.2 }
      ]
    });
    ramps.push({ id: `ramp-L${level}`, level, x: 3.76, y: elevation + 0.24, z: 0.05, width: 1.0, depth: 4.7 });

    [-3.55, -1.2, 1.2, 3.55].forEach((x, columnIndex) => {
      [-2.35, 2.35].forEach((z, rowIndex) => {
        obstacles.push({ id: `pole-L${level}-${columnIndex}-${rowIndex}`, type: 'pole', level, x, y: elevation + 0.36, z });
      });
    });

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = row * cols + col;
        const zone = zones[(row + level + Math.floor(col / 3)) % zones.length];
        const zoneInitial = zone.replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase() || 'P';
        const number = level * 100 + index + 1;
        const statusSeed = (index * 17 + level * 13 + Math.round(lot.occupancy || 50)) % 100;
        const type = index % 29 === 0 ? 'visitor' : index % 23 === 0 ? 'staff' : index % 19 === 0 ? 'ada' : index % 13 === 0 ? 'reserved' : index % 17 === 0 ? 'ev' : 'standard';
        const status = type === 'reserved' ? 'reserved' : statusSeed < (lot.occupancy || 50) ? 'occupied' : 'available';
        spots.push({
          id: `${lot.id}-L${level}-${index}`,
          label: `${zoneInitial}-${number}`,
          level,
          zone,
          x: Number((-3.5 + col * 0.76).toFixed(2)),
          y: Number((elevation + 0.18).toFixed(2)),
          z: Number((row < 2 ? -1.86 + row * 0.78 : 0.86 + (row - 2) * 0.78).toFixed(2)),
          row,
          col,
          status,
          type
        });
      }
    }
  });

  return {
    version: SPATIAL_LAYOUT_VERSION,
    source: options.source || 'procedural-provider-layout',
    sourceNotes: options.sourceNotes || '',
    coordinateSystem: 'deck-local-meters',
    entrance: { id: 'gate-a', label: 'Gate A', level: 1, x: -3.55, y: 0.28, z: 2.62 },
    exit: { id: 'exit-b', label: 'Exit B', level: 1, x: 3.8, y: 0.28, z: 2.42 },
    levels,
    spots,
    drivingLanes,
    ramps,
    obstacles,
    cameraZones: (lot.cameras || []).map((camera, index) => ({
      id: camera.id,
      level: camera.level,
      zone: camera.zone,
      confidence: camera.confidence,
      center: { x: -3.7 + (index % 4) * 2.3, y: ((camera.level - 1) * 0.72) + 0.45, z: -2.4 + Math.floor(index / 4) * 4.8 },
      radius: 1.45
    })),
    updatedAt: formatSyncTime()
  };
}

function syncSpatialLayoutFromOccupancy(lot) {
  const layout = ensureSpatialLayout(lot);
  const tick = state.liveSyncTick || 0;
  layout.spots.forEach((spot, index) => {
    if (spot.type === 'reserved') {
      spot.status = 'reserved';
      return;
    }
    const signal = (index * 23 + spot.level * 19 + tick * 11) % 100;
    spot.status = signal < (lot.occupancy || 50) ? 'occupied' : 'available';
  });
  getAssignedSpot(layout, lot);
  layout.cameraZones = (lot.cameras || []).map((camera, index) => ({
    id: camera.id,
    level: camera.level,
    zone: camera.zone,
    confidence: camera.confidence,
    center: { x: -3.7 + (index % 4) * 2.3, y: ((camera.level - 1) * 0.72) + 0.45, z: -2.4 + Math.floor(index / 4) * 4.8 },
    radius: 1.45
  }));
  layout.updatedAt = formatSyncTime();
  return layout;
}

function handleLayoutAction(action, lotId) {
  const record = getLotRecord(lotId);
  if (!record) return;
  if (action === 'regenerate') {
    record.lot.spatialLayout = generateSpatialLayout(record.lot, { source: 'provider-auto-map', sourceNotes: record.lot.spatialLayoutNotes || 'Auto-mapped from floor counts, camera assignments, and operator rules.' });
  }
  if (action === 'sync') {
    syncSpatialLayoutFromOccupancy(record.lot);
    record.lot.cameras = record.lot.cameras.map((camera) => ({ ...camera, confidence: Math.min(99, camera.confidence + 1), status: 'online' }));
  }
  saveState();
  renderLotDetail();
  if (state.activeView === 'driver') renderDriverView();
}

function formatSyncTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function renderThreeDeck(lot, assignment, layout = null) {
  const canvas = document.getElementById('deckCanvas');
  if (!canvas) return;
  if (!window.THREE) {
    renderDeckFallback(canvas.parentElement, lot, assignment, layout);
    canvas.hidden = true;
    scheduleThreeRetry();
    return;
  }
  if (isWebGlDisabledForSession()) {
    renderDeckFallback(canvas.parentElement, lot, assignment, layout);
    canvas.hidden = true;
    return;
  }

  const THREE = window.THREE;
  canvas.hidden = false;
  canvas.parentElement.querySelector('.deck-fallback')?.remove();
  if (!threeRuntime) {
    const webglContext = getWebGlContext(canvas);
    if (!webglContext) {
      renderDeckFallback(canvas.parentElement, lot, assignment, layout);
      canvas.hidden = true;
      return;
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, context: webglContext, antialias: true, alpha: true });
    } catch (error) {
      rememberWebGlDisabled();
      renderDeckFallback(canvas.parentElement, lot, assignment, layout);
      canvas.hidden = true;
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04070b, 0.026);
    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 1000);
    camera.position.set(9, 9, 12);
    camera.lookAt(0, 1.5, 0);

    scene.add(new THREE.HemisphereLight(0xbfeaff, 0x05070a, 1.05));
    scene.add(new THREE.AmbientLight(0xc5f2ff, 0.72));
    const key = new THREE.DirectionalLight(0x9de9ff, 1.35);
    key.position.set(4.6, 10.5, 5.8);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 26;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb57eff, 0.52);
    fill.position.set(-6, 4, -8);
    scene.add(fill);

    const group = new THREE.Group();
    scene.add(group);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    threeRuntime = { renderer, scene, camera, group, raycaster, pointer, currentVisualStamp: null, baseRotationY: -0.5 };
    canvas.addEventListener('click', handleThreeScenePick);
    canvas.addEventListener('pointermove', (event) => handleThreeSceneHover(event));
    window.addEventListener('resize', resizeThree);
    resizeThree();
  }

  const visualStamp = [
    lot.id,
    assignment.activeLevel,
    assignment.destinationLevel,
    assignment.spotId,
    lot.occupancy,
    state.liveSyncTick || 0,
    state.visionIsolate ? 'isolated' : 'all',
    state.lastScan?.time || ''
  ].join('|');
  if (threeRuntime.currentVisualStamp !== visualStamp) {
    threeRuntime.currentVisualStamp = visualStamp;
    buildDeckGeometry(lot, assignment);
  }
  applyVisionCamera();

  if (!renderLoopStarted) {
    renderLoopStarted = true;
    animateThree();
  }
}

function scheduleThreeRetry() {
  if (threeRetryTimer || isWebGlDisabledForSession()) return;
  let attempts = 0;
  threeRetryTimer = window.setInterval(() => {
    attempts += 1;
    if (window.THREE) {
      window.clearInterval(threeRetryTimer);
      threeRetryTimer = null;
      if (state?.activeView === 'driver') renderDriverView();
      return;
    }
    if (attempts >= 40) {
      window.clearInterval(threeRetryTimer);
      threeRetryTimer = null;
    }
  }, 250);
}

function isWebGlDisabledForSession() {
  try {
    return window.sessionStorage.getItem(WEBGL_DISABLED_KEY) === '1';
  } catch (error) {
    return false;
  }
}

function rememberWebGlDisabled() {
  try {
    window.sessionStorage.setItem(WEBGL_DISABLED_KEY, '1');
  } catch (error) {
    // Keep the runtime fallback local if storage is unavailable.
  }
}

function getWebGlContext(canvas) {
  try {
    return canvas.getContext('webgl2', { antialias: true, alpha: true })
      || canvas.getContext('webgl', { antialias: true, alpha: true })
      || canvas.getContext('experimental-webgl', { antialias: true, alpha: true });
  } catch (error) {
    return null;
  }
}

function resizeThree() {
  if (!threeRuntime) return;
  const canvas = document.getElementById('deckCanvas');
  const box = canvas.getBoundingClientRect();
  const width = Math.max(320, Math.floor(box.width));
  const height = Math.max(360, Math.floor(box.height));
  threeRuntime.renderer.setSize(width, height, false);
  threeRuntime.camera.aspect = width / height;
  threeRuntime.camera.updateProjectionMatrix();
}

function pickThreeTarget(event) {
  if (!threeRuntime) return null;
  const canvas = document.getElementById('deckCanvas');
  const rect = canvas.getBoundingClientRect();
  threeRuntime.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  threeRuntime.pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  threeRuntime.raycaster.setFromCamera(threeRuntime.pointer, threeRuntime.camera);
  const hits = threeRuntime.raycaster.intersectObjects(threeRuntime.group.children, true);
  return hits.find((hit) => hit.object?.userData?.sceneTarget)?.object || null;
}

function handleThreeScenePick(event) {
  const target = pickThreeTarget(event);
  if (!target) return;
  const lot = getDriverLot();
  const assignment = lot ? getDriverAssignment(lot) : null;
  state.sceneDetailDismissed = false;
  state.selectedSceneTarget = target.userData.sceneTarget;
  renderSceneDetail(lot, assignment);
}

function handleThreeSceneHover(event) {
  const target = pickThreeTarget(event);
  const canvas = document.getElementById('deckCanvas');
  if (canvas) canvas.style.cursor = target ? 'pointer' : 'default';
}

function clearThreeGroup(group) {
  group.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.filter(Boolean).forEach((material) => {
      if (material.map) material.map.dispose();
      material.dispose?.();
    });
  });
  while (group.children.length) group.remove(group.children[0]);
}

function buildDeckGeometry(lot, assignment) {
  const THREE = window.THREE;
  const group = threeRuntime.group;
  clearThreeGroup(group);
  const layout = syncSpatialLayoutFromOccupancy(lot);
  const targetSpot = getAssignedSpot(layout, lot)
    || layout.spots.find((spot) => spot.id === assignment.spotId)
    || layout.spots.find((spot) => spot.label === assignment.spot)
    || getRecommendedSpot(layout, assignment.destinationLevel);

  const levelGap = 0.72;
  const activeLevel = assignment.activeLevel || assignment.level;
  const destinationLevel = assignment.destinationLevel || assignment.level;
  const isolate = Boolean(state.visionIsolate);
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0x101925,
    metalness: 0.05,
    roughness: 0.46,
    transparent: true,
    opacity: 0.96
  });
  const destinationFloorMaterial = new THREE.MeshStandardMaterial({
    color: 0x132435,
    metalness: 0.05,
    roughness: 0.5,
    transparent: true,
    opacity: 0.78
  });
  const inactiveFloorMaterial = new THREE.MeshStandardMaterial({
    color: 0x151b24,
    metalness: 0.04,
    roughness: 0.76,
    transparent: true,
    opacity: isolate ? 0.1 : 0.2
  });
  const activeHaloMat = new THREE.MeshBasicMaterial({ color: 0x55d6ff, transparent: true, opacity: 0.16, depthWrite: false });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x2f4051, roughness: 0.58 });
  const laneMat = new THREE.MeshStandardMaterial({ color: 0x55d6ff, emissive: 0x04364b, roughness: 0.32 });
  const laneGhostMat = new THREE.MeshStandardMaterial({ color: 0x6b7888, transparent: true, opacity: 0.24, roughness: 0.72 });
  const stallLineMat = new THREE.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.34 });
  const openMat = new THREE.MeshStandardMaterial({ color: 0xe6edf3, emissive: 0x03131a, roughness: 0.42 });
  const filledMat = new THREE.MeshStandardMaterial({ color: 0x2b323d, roughness: 0.72 });
  const targetMat = new THREE.MeshStandardMaterial({ color: 0x55d6ff, emissive: 0x0a5f83, roughness: 0.2 });
  const targetGlowMat = new THREE.MeshBasicMaterial({ color: 0x55d6ff, transparent: true, opacity: 0.28, depthWrite: false });
  const reservedMat = new THREE.MeshStandardMaterial({ color: 0x768190, emissive: 0x11161c, roughness: 0.5 });
  const evMat = new THREE.MeshStandardMaterial({ color: 0x7dddf5, emissive: 0x052834, roughness: 0.38 });
  const adaMat = new THREE.MeshStandardMaterial({ color: 0x9fd9ff, emissive: 0x082537, roughness: 0.38 });
  const staffMat = new THREE.MeshStandardMaterial({ color: 0xb57eff, emissive: 0x180b2c, roughness: 0.42 });
  const visitorMat = new THREE.MeshStandardMaterial({ color: 0xffce73, emissive: 0x2a1703, roughness: 0.42 });
  const cameraMat = new THREE.MeshStandardMaterial({ color: 0x55d6ff, emissive: 0x063b58, transparent: true, opacity: 0.34 });
  const routeMat = new THREE.MeshStandardMaterial({ color: 0x55d6ff, emissive: 0x0a5f83, roughness: 0.2 });
  const routeHaloMat = new THREE.MeshBasicMaterial({ color: 0x55d6ff, transparent: true, opacity: 0.2, depthWrite: false });
  const columnMat = new THREE.MeshStandardMaterial({ color: 0xb0bac7, roughness: 0.54 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x273442, roughness: 0.5, transparent: true, opacity: 0.88 });
  const destinationY = (destinationLevel - 1) * levelGap;

  const addBox = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const addLabelSprite = (text, x, y, z, accent = false, subtext = '') => {
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 150;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = accent ? 'rgba(85, 214, 255, 0.96)' : 'rgba(5, 8, 12, 0.82)';
    context.strokeStyle = accent ? 'rgba(255, 255, 255, 0.42)' : 'rgba(85, 214, 255, 0.26)';
    context.lineWidth = 3;
    context.beginPath();
    if (typeof context.roundRect === 'function') {
      context.roundRect(18, 24, 484, 94, 38);
    } else {
      context.rect(18, 24, 484, 94);
    }
    context.fill();
    context.stroke();
    context.fillStyle = accent ? '#031018' : '#f7fbff';
    context.font = '800 34px -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText(text, 260, subtext ? 66 : 82);
    if (subtext) {
      context.fillStyle = accent ? 'rgba(3, 16, 24, 0.74)' : 'rgba(247, 251, 255, 0.62)';
      context.font = '700 19px -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif';
      context.fillText(subtext, 260, 94);
    }
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(accent ? 2.22 : 1.82, accent ? 0.64 : 0.52, 1);
    sprite.renderOrder = 10;
    group.add(sprite);
    return sprite;
  };

  const addSceneTarget = (mesh, id, kind) => {
    mesh.userData.sceneTarget = id;
    mesh.userData.sceneKind = kind;
    return mesh;
  };

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.2, 0);
  ground.receiveShadow = true;
  group.add(ground);

  for (let level = 1; level <= lot.levels; level += 1) {
    const y = (level - 1) * levelGap;
    const isActive = level === activeLevel;
    const isDestination = level === destinationLevel;
    const renderDetails = !isolate || isActive || isDestination;
    const floorMat = isActive ? floorMaterial : isDestination ? destinationFloorMaterial : inactiveFloorMaterial;
    addBox(new THREE.BoxGeometry(8.4, 0.1, 5.8), floorMat, 0, y, 0);
    if (isActive) {
      addBox(new THREE.BoxGeometry(8.85, 0.035, 6.2), activeHaloMat, 0, y + 0.115, 0);
    }
    addBox(new THREE.BoxGeometry(8.55, 0.16, 0.16), edgeMat, 0, y + 0.1, -2.98);
    addBox(new THREE.BoxGeometry(8.55, 0.16, 0.16), edgeMat, 0, y + 0.1, 2.98);
    addBox(new THREE.BoxGeometry(0.16, 0.16, 5.8), edgeMat, -4.28, y + 0.1, 0);
    addBox(new THREE.BoxGeometry(0.16, 0.16, 5.8), edgeMat, 4.28, y + 0.1, 0);

    addBox(new THREE.BoxGeometry(7.1, 0.035, 0.08), isActive || isDestination ? laneMat : laneGhostMat, -0.18, y + 0.16, 0.02);
    addBox(new THREE.BoxGeometry(0.08, 0.035, 4.6), isActive || isDestination ? laneMat : laneGhostMat, 3.34, y + 0.16, 0.02);
    if (renderDetails) {
      [-2.2, -0.5, 1.2].forEach((x, arrowIndex) => {
        const arrow = addBox(new THREE.ConeGeometry(0.08, 0.26, 3), isActive || isDestination ? laneMat : laneGhostMat, x, y + 0.22, 0.02, Math.PI / 2, 0, -Math.PI / 2);
        arrow.name = `laneArrow-L${level}-${arrowIndex}`;
      });
    }

    layout.spots.filter((spot) => spot.level === level).forEach((spot) => {
      if (!renderDetails && spot.col % 2) return;
      const material = spot.id === assignment.spotId
        ? targetMat
        : spot.type === 'target'
          ? targetMat
          : spot.type === 'ev'
          ? evMat
          : spot.type === 'ada'
            ? adaMat
            : spot.type === 'staff'
              ? staffMat
              : spot.type === 'visitor'
                ? visitorMat
                : spot.status === 'occupied'
                  ? filledMat
                  : spot.status === 'reserved'
                    ? reservedMat
                    : openMat;
      const mesh = addBox(new THREE.BoxGeometry(0.5, spot.id === assignment.spotId ? 0.09 : 0.055, 0.62), material, spot.x, y + 0.18, spot.z);
      addSceneTarget(mesh, spot.id, 'spot');
      if (isActive || isDestination) {
        addBox(new THREE.BoxGeometry(0.54, 0.018, 0.035), stallLineMat, spot.x, y + 0.224, spot.z - 0.34);
      }
    });

    const ramp = addBox(new THREE.BoxGeometry(1.02, 0.12, 4.7), wallMat, 3.78, y + 0.22, 0.02, 0, 0, level % 2 ? 0.14 : -0.14);
    addSceneTarget(ramp, `ramp-L${level}`, 'ramp');

    if (isActive) {
      const markerX = Number.isFinite(targetSpot?.x) ? targetSpot.x : 2.28;
      const markerZ = Number.isFinite(targetSpot?.z) ? targetSpot.z : -1.08;
      addLabelSprite(`L${level} ACTIVE`, -2.3, y + 0.9, -2.72, false, level === destinationLevel ? `Zone ${assignment.zone} · ${assignment.spot}` : `Destination on Level ${destinationLevel}`);
      if (level !== destinationLevel) {
        addLabelSprite(`B-329 on L${destinationLevel}`, 1.78, y + 0.86, -2.64, false, 'Return to assigned level');
      }
    }

    layout.obstacles.filter((obstacle) => obstacle.level === level && obstacle.type === 'pole').forEach((obstacle) => {
      if (!renderDetails && obstacle.x < 0) return;
      addBox(new THREE.CylinderGeometry(0.06, 0.06, levelGap * 0.82, 12), columnMat, obstacle.x, y + levelGap * 0.42, obstacle.z);
    });
  }

  const entryMat = new THREE.MeshStandardMaterial({ color: 0xb57eff, emissive: 0x271044, roughness: 0.3 });
  addSceneTarget(addBox(new THREE.BoxGeometry(1.4, 0.12, 0.28), entryMat, -3.25, 0.25, 3.24), 'gate-a', 'gate');
  addLabelSprite('Gate A', -3.38, 0.78, 3.54, false, 'Entry point');

  const routePoints = [
    new THREE.Vector3(layout.entrance.x, 0.36, layout.entrance.z),
    new THREE.Vector3(-1.7, 0.42, 1.15),
    new THREE.Vector3(2.7, destinationY + 0.36, 1.05),
    new THREE.Vector3(2.35, destinationY + 0.36, 0.12),
    new THREE.Vector3(Number.isFinite(targetSpot?.x) ? targetSpot.x : 2.28, destinationY + 0.36, Number.isFinite(targetSpot?.z) ? targetSpot.z : -1.08)
  ];
  const routeCurve = new THREE.CatmullRomCurve3(routePoints);
  const routeHalo = new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 64, 0.12, 12, false), routeHaloMat);
  routeHalo.name = 'routeHalo';
  group.add(routeHalo);
  const routeTube = new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 64, 0.055, 14, false), routeMat);
  routeTube.name = 'routeTube';
  group.add(routeTube);
  routeCurve.getPoints(7).slice(1, 6).forEach((point, index, points) => {
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 3), targetMat);
    arrow.position.set(point.x, point.y + 0.09, point.z);
    const tangent = routeCurve.getTangent((index + 1) / (points.length + 1)).normalize();
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    arrow.castShadow = true;
    arrow.name = 'routeArrow';
    arrow.userData.baseY = arrow.position.y;
    group.add(arrow);
  });
  getRouteWaypoints(assignment).forEach((waypoint, index) => {
    const point = routeCurve.getPoint(index / 4);
    if (index === 4) return;
    addLabelSprite(waypoint.label, point.x, point.y + 0.48, point.z, false, waypoint.title);
  });

  const targetX = Number.isFinite(targetSpot?.x) ? targetSpot.x : 2.28;
  const targetZ = Number.isFinite(targetSpot?.z) ? targetSpot.z : -1.08;
  threeRuntime.destination = { x: targetX, y: destinationY + 0.7, z: targetZ };
  const targetBeacon = addBox(new THREE.CylinderGeometry(0.28, 0.2, 1.52, 32), targetMat, targetX, destinationY + 0.92, targetZ);
  targetBeacon.name = 'targetBeacon';
  addSceneTarget(targetBeacon, targetSpot?.id || assignment.spotId, 'spot');
  const targetLight = addBox(new THREE.CylinderGeometry(0.34, 0.34, 2.25, 32, 1, true), targetGlowMat, targetX, destinationY + 1.32, targetZ);
  targetLight.name = 'targetLightColumn';
  const targetRing = addBox(new THREE.TorusGeometry(0.58, 0.035, 12, 52), targetMat, targetX, destinationY + 0.28, targetZ, Math.PI / 2, 0, 0);
  targetRing.name = 'targetRing';
  const targetRingOuter = addBox(new THREE.TorusGeometry(0.82, 0.025, 12, 64), targetGlowMat, targetX, destinationY + 0.3, targetZ, Math.PI / 2, 0, 0);
  targetRingOuter.name = 'targetRingOuter';
  addLabelSprite(assignment.spot, targetX + 0.2, destinationY + 1.74, targetZ - 0.34, true, 'Assigned · camera-confirmed');
  addLabelSprite('Ramp to L3', 3.94, destinationY + 0.92, 0.86, false, 'Guided climb');

  layout.cameraZones.slice(0, 7).forEach((cameraZone) => {
    const y = cameraZone.center.y;
    const cone = addBox(new THREE.ConeGeometry(0.56, 1.28, 28, 1, true), cameraMat, cameraZone.center.x, y, cameraZone.center.z, Math.PI / 2, 0, 0);
    cone.name = 'scanCone';
    addSceneTarget(cone, `camera-${cameraZone.level}`, 'camera');
    const head = addBox(new THREE.SphereGeometry(0.12, 16, 16), cameraMat, cone.position.x, y + 0.05, cone.position.z);
    addSceneTarget(head, `camera-${cameraZone.level}`, 'camera');
    const scanRing = addBox(new THREE.TorusGeometry(cameraZone.radius * 0.48, 0.012, 8, 32), cameraMat, cameraZone.center.x, y - 0.1, cameraZone.center.z, Math.PI / 2, 0, 0);
    scanRing.name = 'scanPulse';
  });
  addLabelSprite(`Camera ${assignment.cameraId}`, -1.34, destinationY + 1.06, -2.68, false, `${assignment.confidence}% confidence`);

  group.rotation.x = -0.22;
  group.rotation.y = -0.5;
  group.position.y = -1.82;
}

function applyVisionCamera() {
  if (!threeRuntime) return;
  const mode = state.visionMode || 'driver';
  const zoom = Math.max(0.74, Math.min(1.34, state.visionZoom || 1));
  const camera = threeRuntime.camera;
  const target = threeRuntime.destination || { x: 0, y: 1.45, z: 0 };
  if (mode === 'orbit') {
    camera.position.set(10 / zoom, 8.6 / zoom, 11.6 / zoom);
    threeRuntime.baseRotationY = -0.78;
    threeRuntime.group.position.x = 0;
    camera.lookAt(0, 1.45, 0);
  } else if (mode === 'pan') {
    camera.position.set(5.4 / zoom, 4.8 / zoom, 10.6 / zoom);
    threeRuntime.baseRotationY = -0.34;
    threeRuntime.group.position.x = -0.72;
    camera.lookAt(0, 1.45, 0);
  } else if (mode === 'top') {
    camera.position.set(0.1, 13 / zoom, 0.1);
    threeRuntime.baseRotationY = -0.5;
    threeRuntime.group.position.x = 0;
    camera.lookAt(0, target.y, 0);
  } else if (mode === 'focus') {
    camera.position.set((target.x + 3.1) / zoom, (target.y + 2.15) / zoom, (target.z + 4.15) / zoom);
    threeRuntime.baseRotationY = -0.42;
    threeRuntime.group.position.x = -0.12;
    camera.lookAt(target.x, target.y, target.z);
  } else {
    camera.position.set(7.4 / zoom, 5.9 / zoom, 9.4 / zoom);
    threeRuntime.baseRotationY = -0.52;
    threeRuntime.group.position.x = 0;
    camera.lookAt(target.x * 0.28, 1.55, target.z * 0.16);
  }
}

function animateThree() {
  if (!threeRuntime) return;
  const seconds = performance.now() * 0.001;
  const mode = state.visionMode || 'driver';
  threeRuntime.group.rotation.y = threeRuntime.baseRotationY + (mode === 'orbit' ? seconds * 0.085 : Math.sin(seconds * 0.62) * 0.026);
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    const pulse = 1 + Math.sin(seconds * 3.2) * 0.08;
    const targetBeacon = threeRuntime.group.getObjectByName('targetBeacon');
    const targetRing = threeRuntime.group.getObjectByName('targetRing');
    const targetRingOuter = threeRuntime.group.getObjectByName('targetRingOuter');
    const targetLight = threeRuntime.group.getObjectByName('targetLightColumn');
    const routeTube = threeRuntime.group.getObjectByName('routeTube');
    if (targetBeacon) targetBeacon.scale.setScalar(pulse);
    if (targetRing) targetRing.scale.setScalar(1 + Math.sin(seconds * 2.2) * 0.12);
    if (targetRingOuter) targetRingOuter.scale.setScalar(1 + Math.sin(seconds * 1.6) * 0.2);
    if (targetLight) targetLight.scale.set(1 + Math.sin(seconds * 2.6) * 0.08, 1 + Math.sin(seconds * 2) * 0.14, 1 + Math.sin(seconds * 2.6) * 0.08);
    if (routeTube?.material?.emissiveIntensity !== undefined) {
      routeTube.material.emissiveIntensity = 0.75 + Math.sin(seconds * 2.6) * 0.22;
    }
    threeRuntime.group.children.filter((child) => child.name === 'routeArrow').forEach((arrow, index) => {
      arrow.position.y = (arrow.userData.baseY || arrow.position.y) + Math.sin(seconds * 4 + index) * 0.025;
    });
    threeRuntime.group.children.filter((child) => child.name === 'scanPulse').forEach((ring, index) => {
      const scale = 1 + ((Math.sin(seconds * 2 + index) + 1) * 0.18);
      ring.scale.setScalar(scale);
    });
  }
  threeRuntime.renderer.render(threeRuntime.scene, threeRuntime.camera);
  requestAnimationFrame(animateThree);
}

function renderDeckFallback(container, lot, assignment = null, layout = null) {
  if (!container) return;
  container.querySelector('.deck-fallback')?.remove();
  const spatialLayout = layout || syncSpatialLayoutFromOccupancy(lot);
  const activeLevel = Math.max(1, Math.min(assignment?.activeLevel || state.driverLevel || 1, lot.levels || 1));
  const destinationLevel = Math.max(1, Math.min(assignment?.destinationLevel || ASSIGNED_LEVEL, lot.levels || 1));
  const visibleLevels = Array.from({ length: Math.min(lot.levels, 5) }, (_, index) => index + 1);
  if (!visibleLevels.includes(activeLevel)) visibleLevels[visibleLevels.length - 1] = activeLevel;
  if (!visibleLevels.includes(destinationLevel)) visibleLevels[0] = destinationLevel;
  const orderedLevels = [
    ...visibleLevels.filter((level) => level !== activeLevel),
    activeLevel
  ];
  const activeSpot = ASSIGNED_SPOT;
  const activeZone = `Zone ${ASSIGNED_ZONE}`;

  const spotMarkup = (level) => spatialLayout.spots
    .filter((spot) => spot.level === level)
    .slice(0, VISUAL_SPOTS_PER_LEVEL)
    .map((spot) => {
      const classes = ['css-spot'];
      if (spot.id === assignment?.spotId) classes.push('target');
      else if (spot.status === 'occupied') classes.push('taken');
      else if (spot.status === 'reserved' || spot.type === 'reserved') classes.push('reserved');
      if (spot.type === 'ev') classes.push('ev');
      if (spot.type === 'ada') classes.push('ada');
      if (spot.type === 'staff') classes.push('staff');
      if (spot.type === 'visitor') classes.push('visitor');
      if (state.selectedSceneTarget === spot.id) classes.push('selected');
      return `<button type="button" class="${classes.join(' ')}" data-scene-target="${escapeHtml(spot.id)}" data-scene-kind="spot" title="${escapeHtml(spot.label)} · ${escapeHtml(spot.status)}" aria-label="${escapeHtml(spot.label)} ${escapeHtml(spot.status)}"></button>`;
    }).join('');

  const targetSpot = getAssignedSpot(spatialLayout, lot)
    || spatialLayout.spots.find((spot) => spot.id === assignment?.spotId)
    || spatialLayout.spots.find((spot) => spot.level === destinationLevel && spot.status === 'available')
    || spatialLayout.spots.find((spot) => spot.level === destinationLevel);
  const targetPosition = getSpotMarkerPosition(targetSpot);
  const gatePosition = { left: 18, top: 64 };
  const rampPosition = { left: 84, top: 45 };
  const cameraPosition = { left: 36, top: 22 };
  const markerClass = (baseClass, targetId) => `${baseClass}${state.selectedSceneTarget === targetId ? ' selected' : ''}`;
  const targetSceneId = targetSpot?.id || assignment?.spotId || 'target';
  const markerMarkup = `
    <button type="button" class="${markerClass('css-marker target', targetSceneId)}" style="--marker-left: ${targetPosition.left}%; --marker-top: ${targetPosition.top}%;" data-scene-target="${escapeHtml(targetSceneId)}" data-scene-kind="spot">${escapeHtml(activeSpot)} · Assigned</button>
    <button type="button" class="${markerClass('css-marker gate', 'gate-a')}" style="--marker-left: ${gatePosition.left}%; --marker-top: ${gatePosition.top}%; --marker-color: var(--vision-warning);" data-scene-target="gate-a" data-scene-kind="gate">Gate A</button>
    <button type="button" class="${markerClass('css-marker ramp', `ramp-L${activeLevel}`)}" style="--marker-left: ${rampPosition.left}%; --marker-top: ${rampPosition.top}%; --marker-color: var(--vision-warning);" data-scene-target="ramp-L${activeLevel}" data-scene-kind="ramp">Ramp</button>
    <button type="button" class="${markerClass('css-marker camera', `camera-${activeLevel}`)}" style="--marker-left: ${cameraPosition.left}%; --marker-top: ${cameraPosition.top}%; --marker-color: var(--vision-warning);" data-scene-target="camera-${activeLevel}" data-scene-kind="camera">Camera</button>
    <span class="css-route-arrow" style="left: 28%; top: 70%; --arrow-rotation: -28deg;"></span>
    <span class="css-route-arrow" style="left: 48%; top: 56%; --arrow-rotation: -18deg; animation-delay: 0.18s;"></span>
    <span class="css-route-arrow" style="left: 66%; top: 45%; --arrow-rotation: -4deg; animation-delay: 0.36s;"></span>
  `;

  const fallback = document.createElement('div');
  fallback.className = 'deck-fallback';
  const zoom = Math.max(0.74, Math.min(1.34, state.visionZoom || 1));
  const mode = state.visionMode || 'driver';
  const rotate = mode === 'orbit' ? '-39deg' : mode === 'pan' ? '-22deg' : mode === 'top' ? '0deg' : mode === 'focus' ? '-20deg' : '-29deg';
  const rotateX = mode === 'top' ? '70deg' : '61deg';
  const pan = (state.visionMode || 'driver') === 'pan' ? '-52px' : '0px';
  fallback.innerHTML = `
    <div class="deck-fallback-notice">Enhanced 3D unavailable. Showing lightweight spatial guidance.</div>
    <div class="css-deck-model" style="--deck-rz: ${rotate}; --deck-rx: ${rotateX}; --deck-zoom: ${zoom}; --deck-pan: ${pan};" aria-label="CSS 3D fallback model">
      ${orderedLevels.map((level, index) => `
        <div class="css-deck-floor ${level === activeLevel ? 'active' : ''} ${level === destinationLevel ? 'destination-level' : ''}" style="--offset: ${index}; z-index: ${level === activeLevel ? 20 : index};" title="Level ${level}">
          <div class="css-floor-name">${level === activeLevel ? 'Active' : level === destinationLevel ? 'Destination' : 'Level'} ${level}</div>
          <div class="css-spot-grid">${spotMarkup(level)}</div>
          <div class="css-ramp"></div>
          ${level === activeLevel || level === destinationLevel ? `<div class="css-zone-band">${escapeHtml(level === destinationLevel ? `${activeZone} · ${activeSpot}` : `Destination on Level ${destinationLevel}`)}</div><div class="css-entry-marker">Gate A</div><div class="css-route"></div><div class="css-target-pin dynamic" style="--target-left: ${targetPosition.left}%; --target-top: ${targetPosition.top}%;" data-spot="${escapeHtml(activeSpot)}"></div><div class="css-destination-beacon" style="left: ${targetPosition.left}%; top: ${targetPosition.top}%;"></div><div class="css-camera-cone"></div><div class="css-deck-legend"><span>Route</span><span>Camera zone</span><span>Target spot</span><span>Level ${destinationLevel}</span></div>` : ''}
        </div>
      `).join('')}
    </div>
    <div class="css-scene-markers" aria-label="Interactive 3D scene markers">
      ${markerMarkup}
    </div>
  `;
  container.appendChild(fallback);
  bindSceneTargets(container, lot, assignment);
}

function getSpotMarkerPosition(spot) {
  if (!spot) return { left: 64, top: 42 };
  const left = 8 + ((spot.col || 0) + 0.5) * 8.45;
  const top = 16 + ((spot.row || 0) + 0.5) * 17.4;
  return {
    left: Math.max(9, Math.min(91, Number(left.toFixed(2)))),
    top: Math.max(14, Math.min(84, Number(top.toFixed(2))))
  };
}

function bindSceneTargets(container, lot, assignment) {
  if (!container) return;
  container.querySelectorAll('[data-scene-target]').forEach((control) => {
    control.addEventListener('click', () => {
      state.sceneDetailDismissed = false;
      state.selectedSceneTarget = control.dataset.sceneTarget;
      container.querySelectorAll('[data-scene-target]').forEach((item) => {
        item.classList.toggle('selected', item.dataset.sceneTarget === state.selectedSceneTarget);
      });
      renderSceneDetail(lot, assignment);
    });
  });
}

function renderSceneDetail(lot, assignment) {
  const panel = document.getElementById('sceneDetail');
  if (!panel) return;
  const allowDefaultDetail = !(window.matchMedia && window.matchMedia('(max-width: 760px)').matches);
  const targetId = state.selectedSceneTarget || (allowDefaultDetail ? assignment?.spotId : null);
  const detail = state.sceneDetailDismissed && !state.selectedSceneTarget
    ? null
    : getSceneTargetDetail(lot, assignment, targetId);
  panel.classList.toggle('visible', Boolean(detail));
  if (!detail) return;
  document.getElementById('sceneDetailType').textContent = detail.type;
  document.getElementById('sceneDetailTitle').textContent = detail.title;
  document.getElementById('sceneDetailBody').textContent = detail.body || '';
  document.getElementById('sceneDetailMeta').innerHTML = (detail.meta || []).map((item) => `<span>${escapeHtml(item)}</span>`).join('');
}

function getSceneTargetDetail(lot, assignment, targetId) {
  if (!targetId || !lot) return null;
  if (!assignment) assignment = getDriverAssignment(lot);
  const layout = ensureSpatialLayout(lot);
  const guidance = assignment ? getDriverGuidance(lot, assignment) : null;
  const cameraSync = getCameraSyncState(lot);
  const spot = layout.spots.find((item) => item.id === targetId);
  if (spot) {
    const isAssigned = spot.id === assignment.spotId || spot.label === ASSIGNED_SPOT;
    const stateLabel = isAssigned ? 'Assigned destination' : spot.status === 'available' ? 'Open parking spot' : `${spot.status} spot`;
    return {
      type: `${stateLabel} · ${spot.type}`,
      title: `${spot.label} · Level ${spot.level} · Zone ${spot.zone}`,
      body: isAssigned ? ASSIGNED_SPOT_REASON : `This ${spot.type} stall is currently ${spot.status} in the live spatial model.`,
      meta: isAssigned
        ? [`Status: open / assigned`, `Confidence: ${cameraSync.confidence}%`, `Distance: ${guidance?.walkingDistance || '186 ft'}`, `ETA: ${guidance?.eta || '1:20'}`, 'Restrictions: clear']
        : [`Status: ${spot.status}`, `Level ${spot.level}`, `Zone ${spot.zone}`, `Type: ${spot.type}`]
    };
  }
  if (targetId === 'gate-a') {
    return {
      type: 'Entry marker',
      title: `Gate A · Start route to ${assignment.spot}`,
      body: 'IRIS starts the route at Gate A, confirms the entry lane, and reserves the destination while the driver approaches.',
      meta: ['Entry', 'Camera-monitored', `Route ${assignment.routeProgress}%`]
    };
  }
  if (targetId.startsWith('ramp')) {
    return {
      type: 'Ramp marker',
      title: `Ramp path · Climb to Level ${assignment.destinationLevel}`,
      body: `The guidance path uses the ramp spine to move the driver from Gate A to Level ${assignment.destinationLevel}.`,
      meta: ['Ramp', `Destination L${assignment.destinationLevel}`, 'Cyan route']
    };
  }
  if (targetId.startsWith('camera')) {
    const camera = lot.cameras.find((item) => item.level === assignment.destinationLevel && item.zone === assignment.zone)
      || lot.cameras.find((item) => item.level === assignment.destinationLevel)
      || lot.cameras[0];
    return {
      type: 'Camera coverage',
      title: `${camera?.id || 'Camera'} · Zone ${camera?.zone || assignment.zone}`,
      body: `Computer vision is mapping stalls, detecting occupancy, and syncing driver recommendations with ${camera?.confidence || 92}% confidence.`,
      meta: [`Confidence: ${camera?.confidence || 92}%`, `Detected: ${camera?.spacesDetected || 0} spaces`, `Status: ${camera?.status || 'online'}`]
    };
  }
  return null;
}

function updateVisionControls() {
  const mode = state.visionMode || 'driver';
  document.querySelectorAll('[data-vision-mode]').forEach((button) => {
    button.classList.toggle('active', button.dataset.visionMode === mode);
  });
  document.querySelectorAll('[data-vision-action="isolate"]').forEach((button) => {
    button.classList.toggle('active', Boolean(state.visionIsolate));
    button.setAttribute('aria-pressed', state.visionIsolate ? 'true' : 'false');
  });
}

function setVisionMode(mode) {
  state.visionMode = ['orbit', 'pan', 'top', 'focus'].includes(mode) ? mode : 'driver';
  saveState();
  updateVisionControls();
  applyVisionCamera();
  if (state.activeView === 'driver') renderDriverView();
}

function setVisionAction(action) {
  if (action === 'reset') {
    state.visionMode = 'driver';
    state.visionZoom = 1;
    state.visionIsolate = false;
  }
  if (action === 'isolate') {
    state.visionIsolate = !state.visionIsolate;
  }
  saveState();
  updateVisionControls();
  applyVisionCamera();
  if (state.activeView === 'driver') renderDriverView();
}

function setVisionZoom(direction) {
  const current = Number(state.visionZoom || 1);
  state.visionZoom = Math.max(0.74, Math.min(1.34, current + (direction === 'in' ? 0.1 : -0.1)));
  saveState();
  applyVisionCamera();
  if (state.activeView === 'driver') renderDriverView();
}
