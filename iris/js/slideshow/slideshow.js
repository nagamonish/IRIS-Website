// IRIS product slideshow, theme toggle, and launch-to-platform hash entry.
const P7_PATH = 'M 50 95 L 50 60 L 93 60 L 93 20';
const P3_PATH = 'M 50 95 L 50 60 L 22 60 L 22 20';
const scenes = Array.from(document.querySelectorAll('.scene'));
const stage = document.querySelector('.stage');
const sideNav = document.getElementById('sideNav');
const nextSceneButton = document.getElementById('nextScene');
const demoProgressTitle = document.getElementById('demoProgressTitle');
const demoProgressFill = document.getElementById('demoProgressFill');
const sceneLabels = {
  a: 'Intro',
  a2: 'IRIS',
  b: 'Destination',
  c: 'Nearby lots',
  d: 'Driver one',
  e: 'Driver two',
  f: 'Dashboard',
  g: 'Close',
};
const sceneTitles = {
  a: 'Brand',
  a2: 'IRIS AI',
  b: 'Location',
  c: 'Availability',
  d: 'Assignment',
  e: 'Reroute',
  f: 'Operator',
  g: 'Launch',
};
const arrowHiddenSceneIndices = new Set([1]);

let currentSceneIndex = 0;
let activeTimeouts = [];
let activeIntervals = [];
let transitionLock = false;
let wheelLock = false;

function rememberTimeout(callback, delay) {
  const id = window.setTimeout(callback, delay);
  activeTimeouts.push(id);
  return id;
}

function rememberInterval(callback, delay) {
  const id = window.setInterval(callback, delay);
  activeIntervals.push(id);
  return id;
}

function clearSceneTimers() {
  activeTimeouts.forEach(window.clearTimeout);
  activeIntervals.forEach(window.clearInterval);
  activeTimeouts = [];
  activeIntervals = [];
}

function buildBars() {
  const chart = document.getElementById('barsChart');
  if (!chart || chart.childElementCount) return;

  const heights = [15, 22, 38, 52, 61, 68, 74, 82, 78, 65, 58, 72, 88, 92, 85, 76, 68];
  heights.forEach((height) => {
    const bar = document.createElement('div');
    bar.className = 'bar';

    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.setProperty('--h', `${height}%`);

    bar.appendChild(fill);
    chart.appendChild(bar);
  });
}

function buildNavigation() {
  if (!sideNav) return [];

  return scenes.map((scene, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nav-dot';
    button.setAttribute('aria-label', `Go to ${sceneLabels[scene.dataset.scene] || `section ${index + 1}`}`);
    button.addEventListener('click', () => goToScene(index));
    sideNav.appendChild(button);
    return button;
  });
}

const navButtons = buildNavigation();

function updateNavigationState() {
  navButtons.forEach((button, index) => {
    button.classList.toggle('active', index === currentSceneIndex);
    button.setAttribute('aria-current', index === currentSceneIndex ? 'true' : 'false');
  });

  const sceneKey = scenes[currentSceneIndex]?.dataset.scene;
  if (demoProgressTitle) demoProgressTitle.textContent = sceneTitles[sceneKey] || sceneLabels[sceneKey] || 'Demo';
  if (demoProgressFill) {
    const progress = scenes.length <= 1 ? 100 : ((currentSceneIndex + 1) / scenes.length) * 100;
    demoProgressFill.style.setProperty('--demo-progress', `${progress}%`);
  }

  if (nextSceneButton) {
    const shouldHideArrow = currentSceneIndex === scenes.length - 1 || arrowHiddenSceneIndices.has(currentSceneIndex);
    nextSceneButton.classList.toggle('hidden', shouldHideArrow);
  }
}

function resetAll() {
  document.querySelectorAll('.on').forEach((element) => element.classList.remove('on'));

  const d1 = document.getElementById('driver1');
  const d2 = document.getElementById('driver2');
  if (d1) {
    d1.style.top = '95%';
    d1.style.left = '50%';
  }
  if (d2) {
    d2.style.top = '95%';
    d2.style.left = '50%';
  }

  const routeMain1 = document.getElementById('routeMain1');
  const routeMain2 = document.getElementById('routeMain2');
  const routeHalo2 = document.getElementById('routeHalo2');
  const routeFlow2 = document.getElementById('routeFlow2');
  const routeArrow2 = document.getElementById('routeArrow2');
  const routeArrowFill = document.getElementById('routeArrowFill');

  if (routeMain1) routeMain1.classList.remove('green');
  if (routeMain2) {
    routeMain2.setAttribute('d', P7_PATH);
    routeMain2.classList.remove('green');
  }
  if (routeHalo2) routeHalo2.setAttribute('d', P7_PATH);
  if (routeFlow2) routeFlow2.setAttribute('d', P7_PATH);
  if (routeArrow2) {
    routeArrow2.style.top = '20%';
    routeArrow2.style.left = '93%';
  }
  if (routeArrowFill) routeArrowFill.setAttribute('fill', 'var(--accent)');

  const sp3b = document.getElementById('sp3b');
  const sp7b = document.getElementById('sp7b');
  if (sp3b) {
    sp3b.className = 'lot-spot open';
    sp3b.textContent = 'P3';
    sp3b.style.borderColor = '';
    sp3b.style.color = '';
    sp3b.style.background = '';
  }
  if (sp7b) {
    sp7b.className = 'lot-spot target';
    sp7b.textContent = 'P7';
  }

  const hud2Text = document.getElementById('hud2Text');
  if (hud2Text) {
    hud2Text.innerHTML = '<div class="dist">Head to <span style="color: var(--accent);">P7</span></div><div class="instr">Row 1 · 60 ft ahead on right</div>';
  }

  const spotLabel = document.getElementById('spotLabel');
  const spotSub = document.getElementById('spotSub');
  const spotDist = document.getElementById('spotDist');
  if (spotLabel) {
    spotLabel.style.color = 'var(--accent)';
    spotLabel.textContent = 'Spot P7';
  }
  if (spotSub) spotSub.textContent = 'Level 2 · Heading in';
  if (spotDist) {
    spotDist.style.color = 'var(--accent)';
    spotDist.textContent = '60 ft';
  }

  const rev = document.getElementById('rev');
  const occ = document.getElementById('occ');
  const cars = document.getElementById('cars');
  if (rev) rev.textContent = '8,200';
  if (occ) occ.textContent = '72';
  if (cars) cars.textContent = '1,800';
}

function setupA2() {
  rememberTimeout(() => document.querySelector('[data-scene="a2"] .engine-eyebrow')?.classList.add('on'), 200);
  rememberTimeout(() => document.querySelector('[data-scene="a2"] .engine-name')?.classList.add('on'), 520);
  rememberTimeout(() => document.querySelector('[data-scene="a2"] .engine-expand')?.classList.add('on'), 980);
  rememberTimeout(() => document.querySelector('[data-scene="a2"] .engine-desc')?.classList.add('on'), 1360);
  rememberTimeout(() => document.getElementById('p1')?.classList.add('on'), 1880);
  rememberTimeout(() => document.getElementById('p2')?.classList.add('on'), 2120);
  rememberTimeout(() => document.getElementById('p3')?.classList.add('on'), 2360);
}

function setupB() {
  rememberTimeout(() => document.getElementById('typedAddr')?.classList.add('on'), 500);
  rememberTimeout(() => document.getElementById('locCard')?.classList.add('on'), 2500);
  rememberTimeout(() => document.getElementById('occFill')?.classList.add('on'), 3100);
}

function setupC() {
  const cards = document.querySelectorAll('#nearbyList .nearby-card');
  cards.forEach((card, index) => {
    rememberTimeout(() => card.classList.add('on'), 260 + index * 180);
  });
}

function setupD() {
  const driver = document.getElementById('driver1');
  const hud = document.getElementById('hud1');
  const card = document.getElementById('spotCard1');
  const routeMain = document.getElementById('routeMain1');
  const routeFlow = document.getElementById('routeFlow1');
  const routeArrow = document.getElementById('routeArrow1');

  rememberTimeout(() => hud?.classList.add('on'), 260);
  rememberTimeout(() => card?.classList.add('on'), 420);
  rememberTimeout(() => driver?.classList.add('on'), 720);
  rememberTimeout(() => routeMain?.classList.add('on'), 900);
  rememberTimeout(() => {
    routeFlow?.classList.add('on');
    routeArrow?.classList.add('on');
  }, 2600);

  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '60%';
      driver.style.left = '50%';
    }
  }, 1800);
  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '60%';
      driver.style.left = '93%';
    }
  }, 3600);
  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '35%';
      driver.style.left = '93%';
    }
  }, 5200);
  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '20%';
      driver.style.left = '93%';
    }
  }, 6600);
}

function setupE() {
  const driver = document.getElementById('driver2');
  const hud = document.getElementById('hud2');
  const card = document.getElementById('spotCard2');
  const banner = document.getElementById('rerouteBanner');
  const sp7b = document.getElementById('sp7b');
  const sp3b = document.getElementById('sp3b');
  const hud2Text = document.getElementById('hud2Text');
  const spotLabel = document.getElementById('spotLabel');
  const spotSub = document.getElementById('spotSub');
  const spotDist = document.getElementById('spotDist');
  const routeMain = document.getElementById('routeMain2');
  const routeHalo = document.getElementById('routeHalo2');
  const routeFlow = document.getElementById('routeFlow2');
  const routeArrow = document.getElementById('routeArrow2');
  const routeArrowFill = document.getElementById('routeArrowFill');

  if (routeMain) routeMain.setAttribute('d', P7_PATH);
  if (routeHalo) routeHalo.setAttribute('d', P7_PATH);
  if (routeFlow) routeFlow.setAttribute('d', P7_PATH);

  rememberTimeout(() => hud?.classList.add('on'), 260);
  rememberTimeout(() => card?.classList.add('on'), 420);
  rememberTimeout(() => driver?.classList.add('on'), 720);
  rememberTimeout(() => routeMain?.classList.add('on'), 900);
  rememberTimeout(() => {
    routeFlow?.classList.add('on');
    routeArrow?.classList.add('on');
  }, 2300);

  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '60%';
      driver.style.left = '50%';
    }
  }, 1800);
  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '60%';
      driver.style.left = '75%';
    }
  }, 3400);

  rememberTimeout(() => {
    if (sp7b) {
      sp7b.className = 'lot-spot taken';
      sp7b.textContent = 'P7';
    }
    banner?.classList.add('on');
    routeMain?.classList.remove('on');
    routeFlow?.classList.remove('on');
    routeArrow?.classList.remove('on');
  }, 4300);

  rememberTimeout(() => {
    if (sp3b) {
      sp3b.className = 'lot-spot target';
      sp3b.textContent = 'P3';
      sp3b.style.borderColor = 'var(--status-open)';
      sp3b.style.color = 'var(--status-open)';
      sp3b.style.background = 'var(--status-open-surface)';
    }
    if (hud2Text) {
      hud2Text.innerHTML = '<div class="dist">Head to <span style="color: var(--status-open);">P3</span></div><div class="instr">Row 1 · 45 ft ahead on left</div>';
    }
    if (spotLabel) {
      spotLabel.textContent = 'Spot P3';
      spotLabel.style.color = 'var(--status-open)';
    }
    if (spotSub) spotSub.textContent = 'Rerouted · Still closest open';
    if (spotDist) {
      spotDist.textContent = '45 ft';
      spotDist.style.color = 'var(--status-open)';
    }

    if (routeMain) {
      routeMain.setAttribute('d', P3_PATH);
      routeMain.classList.add('green');
    }
    if (routeHalo) routeHalo.setAttribute('d', P3_PATH);
    if (routeFlow) routeFlow.setAttribute('d', P3_PATH);
    if (routeArrow) {
      routeArrow.style.top = '20%';
      routeArrow.style.left = '22%';
    }
    if (routeArrowFill) routeArrowFill.setAttribute('fill', 'var(--status-open)');
  }, 5600);

  rememberTimeout(() => routeMain?.classList.add('on'), 5820);
  rememberTimeout(() => {
    routeFlow?.classList.add('on');
    routeArrow?.classList.add('on');
  }, 7200);
  rememberTimeout(() => banner?.classList.remove('on'), 6500);

  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '60%';
      driver.style.left = '50%';
    }
  }, 6800);
  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '60%';
      driver.style.left = '22%';
    }
  }, 8200);
  rememberTimeout(() => {
    if (driver) {
      driver.style.top = '20%';
      driver.style.left = '22%';
    }
  }, 9600);
}

function setupF() {
  const bars = document.querySelectorAll('#barsChart .bar-fill');
  const items = document.querySelectorAll('#lotsList .lot-item');

  bars.forEach((bar, index) => {
    rememberTimeout(() => bar.classList.add('on'), 220 + index * 45);
  });

  items.forEach((item, index) => {
    rememberTimeout(() => item.classList.add('on'), 360 + index * 120);
  });

  const targets = [
    { id: 'rev', start: 8200, end: 8412, comma: true },
    { id: 'occ', start: 72, end: 76, comma: false },
    { id: 'cars', start: 1800, end: 1847, comma: true },
  ];

  rememberTimeout(() => {
    targets.forEach((target) => {
      const element = document.getElementById(target.id);
      if (!element) return;

      const steps = 24;
      const stepValue = (target.end - target.start) / steps;
      let stepIndex = 0;

      const intervalId = rememberInterval(() => {
        stepIndex += 1;
        const value = Math.round(target.start + stepValue * stepIndex);
        element.textContent = target.comma ? value.toLocaleString() : String(value);

        if (stepIndex >= steps) {
          window.clearInterval(intervalId);
          activeIntervals = activeIntervals.filter((id) => id !== intervalId);
        }
      }, 55);
    });
  }, 900);
}

const sceneSetups = {
  a2: setupA2,
  b: setupB,
  c: setupC,
  d: setupD,
  e: setupE,
  f: setupF,
};

function activateScene(index) {
  scenes.forEach((scene, sceneIndex) => {
    scene.classList.toggle('active', sceneIndex === index);
  });
}

function goToScene(index, { force = false } = {}) {
  const targetIndex = Math.max(0, Math.min(index, scenes.length - 1));
  if (!force && (transitionLock || targetIndex === currentSceneIndex)) return;

  transitionLock = true;
  clearSceneTimers();
  resetAll();

  currentSceneIndex = targetIndex;
  activateScene(targetIndex);
  updateNavigationState();

  const sceneKey = scenes[targetIndex]?.dataset.scene;
  const setup = sceneSetups[sceneKey];
  if (setup) {
    rememberTimeout(setup, 130);
  }

  rememberTimeout(() => {
    transitionLock = false;
  }, 820);
}

function goToNextScene() {
  goToScene(currentSceneIndex + 1);
}

function goToPreviousScene() {
  goToScene(currentSceneIndex - 1);
}

if (nextSceneButton) {
  nextSceneButton.addEventListener('click', goToNextScene);
}

if (stage) {
  stage.addEventListener('click', (event) => {
    if (event.target.closest('.side-nav') || event.target.closest('.floating-next') || event.target.closest('.theme-toggle') || event.target.closest('[data-launch-platform]')) return;
    goToNextScene();
  });
}

document.querySelectorAll('[data-launch-platform]').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    window.location.hash = '#platform';
  });
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === ' ') {
    event.preventDefault();
    goToNextScene();
  }

  if (event.key === 'ArrowUp' || event.key === 'PageUp') {
    event.preventDefault();
    goToPreviousScene();
  }

  if (event.key === 'Home') {
    event.preventDefault();
    goToScene(0);
  }

  if (event.key === 'End') {
    event.preventDefault();
    goToScene(scenes.length - 1);
  }
});

window.addEventListener('wheel', (event) => {
  if (wheelLock || Math.abs(event.deltaY) < 18) return;

  wheelLock = true;
  if (event.deltaY > 0) {
    goToNextScene();
  } else {
    goToPreviousScene();
  }

  window.setTimeout(() => {
    wheelLock = false;
  }, 900);
}, { passive: true });

buildBars();
goToScene(0, { force: true });
