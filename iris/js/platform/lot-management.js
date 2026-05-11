// Provider parking lot add/edit/delete flow and lot form parsing.
window.IRIS = window.IRIS || {};

function openLotDrawer(lotId = null) {
  if (state.currentRole !== 'provider') return;
  const lot = lotId ? getAllLots().find((item) => item.id === lotId) : null;
  const property = getSelectedProperty();
  document.getElementById('lotDrawerTitle').textContent = lot ? 'Edit parking lot' : 'Add parking lot';
  document.getElementById('deleteLot').hidden = !lot;
  document.getElementById('lotId').value = lot?.id || '';
  document.getElementById('lotName').value = lot?.name || '';
  document.getElementById('lotType').value = lot?.type || 'Deck';
  document.getElementById('lotAddress').value = lot?.address || property?.address || '';
  document.getElementById('levels').value = lot?.levels || 1;
  document.getElementById('capacity').value = lot?.totalCapacity || 120;
  document.getElementById('spotCounts').value = lot?.spotCounts?.join(', ') || '';
  document.getElementById('reservedSpots').value = lot?.reserved || 0;
  document.getElementById('handicapSpots').value = lot?.handicap || 0;
  document.getElementById('evSpots').value = lot?.ev || 0;
  document.getElementById('staffSpots').value = lot?.staff || 0;
  document.getElementById('visitorSpots').value = lot?.visitor || 0;
  document.getElementById('operatingHours').value = lot?.operatingHours || '24/7';
  document.getElementById('pricingRules').value = lot?.pricingRules || 'Free for permitted users; visitor validation configurable.';
  document.getElementById('restrictions').value = lot?.restrictions || 'Provider-defined access rules by permit, visitor, event, or tenant.';
  document.getElementById('notes').value = lot?.notes || '';
  document.getElementById('cameraAssignments').value = lot?.cameras?.map((camera) => `${camera.id}, Level ${camera.level}, Zone ${camera.zone}, ${camera.status}`).join('\n') || '';
  document.getElementById('spatialLayoutNotes').value = lot?.spatialLayoutNotes || lot?.spatialLayout?.sourceNotes || '';
  lotDrawer.hidden = false;
  updateLotComputedSummary();
}

function closeLotDrawer() {
  lotDrawer.hidden = true;
}

function saveLot(event) {
  event.preventDefault();
  const property = getSelectedProperty();
  if (!property) return;

  const form = new FormData(event.currentTarget);
  const levels = Math.max(1, Number(form.get('levels')) || 1);
  const totalCapacity = Math.max(1, Number(form.get('capacity')) || 1);
  const spotCounts = parseSpotCounts(String(form.get('spotCounts') || ''), levels, totalCapacity);
  const files = Array.from(document.getElementById('lotImages').files || []).map((file) => file.name);
  const lotId = String(form.get('lotId') || '');
  const cameraText = String(form.get('cameraAssignments') || '').trim();
  const cameras = parseCameras(cameraText, levels, spotCounts);
  const existingLot = lotId ? getAllLots().find((item) => item.id === lotId) : null;
  const reserved = Number(form.get('reservedSpots')) || 0;
  const handicap = Number(form.get('handicapSpots')) || 0;
  const ev = Number(form.get('evSpots')) || 0;
  const staff = Number(form.get('staffSpots')) || 0;
  const visitor = Number(form.get('visitorSpots')) || 0;
  if (reserved + handicap + ev + staff + visitor > totalCapacity) {
    window.alert('Special spot counts exceed total capacity. Reduce reserved, ADA, EV, staff, or visitor counts before saving.');
    return;
  }

  const lot = {
    id: lotId || `lot-${Date.now()}`,
    name: String(form.get('lotName') || 'Untitled lot'),
    address: String(form.get('lotAddress') || ''),
    type: String(form.get('lotType') || 'Deck'),
    levels,
    totalCapacity,
    spotCounts,
    reserved,
    handicap,
    ev,
    staff,
    visitor,
    operatingHours: String(form.get('operatingHours') || '24/7'),
    pricingRules: String(form.get('pricingRules') || ''),
    validationRules: String(form.get('pricingRules') || ''),
    restrictions: String(form.get('restrictions') || ''),
    notes: String(form.get('notes') || ''),
    spatialLayoutNotes: String(form.get('spatialLayoutNotes') || ''),
    metadata: 'Provider-created lot',
    images: files.length ? files : (existingLot?.images || []),
    occupancy: lotId ? (existingLot?.occupancy || 48) : 48,
    cameras,
    zones: uniqueZones(cameras)
  };
  lot.spatialLayout = generateSpatialLayout(lot, { sourceNotes: lot.spatialLayoutNotes });

  const existingIndex = property.facilities.findIndex((item) => item.id === lot.id);
  if (existingIndex >= 0) {
    property.facilities[existingIndex] = lot;
  } else {
    property.facilities.push(lot);
  }
  state.selectedLotId = lot.id;
  saveState();
  closeLotDrawer();
  renderProviderView();
}

function updateLotComputedSummary() {
  const target = document.getElementById('lotComputedSummary');
  if (!target) return;
  const levels = Math.max(1, Number(document.getElementById('levels')?.value) || 1);
  const total = Math.max(1, Number(document.getElementById('capacity')?.value) || 1);
  const special = ['reservedSpots', 'handicapSpots', 'evSpots', 'staffSpots', 'visitorSpots']
    .reduce((sum, id) => sum + (Number(document.getElementById(id)?.value) || 0), 0);
  const counts = parseSpotCounts(String(document.getElementById('spotCounts')?.value || ''), levels, total);
  target.innerHTML = `
    <div><span>Computed levels</span><strong>${levels}</strong></div>
    <div><span>Avg spaces / level</span><strong>${Math.round(total / levels).toLocaleString()}</strong></div>
    <div><span>Special inventory</span><strong>${special.toLocaleString()}</strong></div>
    <div><span>Spot count model</span><strong>${escapeHtml(counts.join(' / '))}</strong></div>
  `;
}

function deleteSelectedLot() {
  const lotId = document.getElementById('lotId').value;
  const property = getSelectedProperty();
  if (!lotId || !property) return;
  const lot = property.facilities.find((item) => item.id === lotId);
  if (!lot) return;
  const confirmed = window.confirm(`Delete ${lot.name}?`);
  if (!confirmed) return;
  property.facilities = property.facilities.filter((item) => item.id !== lotId);
  state.selectedLotId = property.facilities[0]?.id || null;
  saveState();
  closeLotDrawer();
  renderProviderView();
}

function parseSpotCounts(raw, levels, totalCapacity) {
  const parsed = raw.split(',').map((value) => Number(value.trim())).filter((value) => Number.isFinite(value) && value > 0);
  if (parsed.length === levels) return parsed;
  const base = Math.floor(totalCapacity / levels);
  const counts = Array.from({ length: levels }, () => base);
  counts[levels - 1] += totalCapacity - base * levels;
  return counts;
}

function parseCameras(raw, levels, spotCounts) {
  if (!raw) {
    return Array.from({ length: Math.min(levels, 3) }, (_, index) => ({
      id: `CAM-L${index + 1}-A`,
      level: index + 1,
      zone: 'A',
      status: 'online',
      spacesDetected: spotCounts[index] || spotCounts[0] || 0,
      confidence: 92
    }));
  }

  return raw.split('\n').filter(Boolean).map((line, index) => {
    const parts = line.split(',').map((part) => part.trim());
    const levelMatch = line.match(/Level\s+(\d+)/i);
    const zoneMatch = line.match(/Zone\s+([A-Za-z0-9 -]+)/i);
    const level = Math.max(1, Math.min(levels, Number(levelMatch?.[1]) || index + 1));
    return {
      id: parts[0] || `CAM-${Date.now()}-${index}`,
      level,
      zone: (zoneMatch?.[1] || parts[2] || 'A').replace(/online|calibrating/gi, '').trim() || 'A',
      status: /calibrating/i.test(line) ? 'calibrating' : 'online',
      spacesDetected: spotCounts[level - 1] || spotCounts[0] || 0,
      confidence: /calibrating/i.test(line) ? 84 : 93
    };
  });
}

function uniqueZones(cameras) {
  const zones = Array.from(new Set(cameras.map((camera) => camera.zone).filter(Boolean)));
  return zones.length ? zones : ['A'];
}
