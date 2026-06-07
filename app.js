/* ══════════════════════════════════════════════════════════════
   CONTINUOUS PROBABILITY MODELING — app.js
   C8: Simulation Mode  |  C9: Data Modeling Mode
   ══════════════════════════════════════════════════════════════ */

'use strict';

/* ─── Register Chart.js Annotation Plugin ─────────────────────── */
if (window.Chart && window.ChartAnnotation) {
  Chart.register(ChartAnnotation);
}

/* ════════════════════════════════════════════════════════════════
   § 1 — TAB NAVIGATION
   ════════════════════════════════════════════════════════════════ */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.tab-content').forEach(s => {
      s.classList.remove('active');
      s.classList.add('hidden');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    const target = document.getElementById('tab-' + btn.dataset.tab);
    target.classList.add('active');
    target.classList.remove('hidden');
  });
});

/* ════════════════════════════════════════════════════════════════
   § 2 — MATHEMATICAL UTILITIES
   ════════════════════════════════════════════════════════════════ */

/** Trapezoid numerical integration on array {xs, ys} */
function trapz(xs, ys) {
  let area = 0;
  for (let i = 1; i < xs.length; i++) {
    area += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1]);
  }
  return area;
}

/** Linspace: n equally spaced points in [a, b] */
function linspace(a, b, n = 400) {
  const arr = [];
  const step = (b - a) / (n - 1);
  for (let i = 0; i < n; i++) arr.push(a + i * step);
  return arr;
}

/** Normal PDF */
function normalPDF(x, mu, sigma) {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

/** Numerical CDF by trapezoidal rule on a pre-evaluated PDF grid */
function numericalCDF(xs, ys, target) {
  // area from xs[0] to target
  let area = 0;
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] > target) {
      // interpolate final slice
      const frac = (target - xs[i - 1]) / (xs[i] - xs[i - 1]);
      const yInterp = ys[i - 1] + frac * (ys[i] - ys[i - 1]);
      area += 0.5 * (ys[i - 1] + yInterp) * (target - xs[i - 1]);
      break;
    }
    area += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1]);
  }
  return Math.min(Math.max(area, 0), 1);
}

/** Compute P depending on type using prebuilt xs/ys grid */
function calcProb(type, a, b, xs, ys) {
  const totalArea = trapz(xs, ys);
  if (totalArea < 1e-12) return 0;

  const cdfA = numericalCDF(xs, ys, a) / totalArea;
  if (type === 'below')   return cdfA;
  if (type === 'above')   return 1 - cdfA;
  if (type === 'between') {
    const cdfB = numericalCDF(xs, ys, b) / totalArea;
    return Math.max(0, cdfB - cdfA);
  }
  return 0;
}

/** Format a probability result as a clean string */
function fmtProb(p) {
  const clamped = Math.min(Math.max(p, 0), 1);
  return clamped.toFixed(4);
}

/** Round to n significant figures */
function sig(v, n = 4) {
  if (!isFinite(v) || v === 0) return v;
  return parseFloat(v.toPrecision(n));
}

/* ════════════════════════════════════════════════════════════════
   § 3 — PDF GENERATORS  (return {xs, ys})
   ════════════════════════════════════════════════════════════════ */

function pdfUniform(a, b) {
  if (b <= a) return null;
  const h = 1 / (b - a);
  const eps = (b - a) * 0.0001;
  const xs = [a - eps, a, a, b, b, b + eps];
  const ys = [0, 0, h, h, 0, 0];
  return { xs, ys };
}

function pdfTriangular(a, c, b) {
  if (b <= a || c < a || c > b) return null;
  const N = 300;
  const xs = linspace(a, b, N);
  const ys = xs.map(x => {
    if (x <= c) return 2 * (x - a) / ((b - a) * (c - a + 1e-12));
    return 2 * (b - x) / ((b - a) * (b - c + 1e-12));
  });
  // cap boundary
  const eps = (b - a) * 0.0001;
  return {
    xs: [a - eps, ...xs, b + eps],
    ys: [0, ...ys, 0]
  };
}

function pdfLinear(a, b, direction) {
  if (b <= a) return null;
  const N = 300;
  const xs = linspace(a, b, N);
  const L = b - a;
  const ys = xs.map(x => {
    if (direction === 'increasing') return 2 * (x - a) / (L * L);
    return 2 * (b - x) / (L * L);
  });
  const eps = L * 0.0001;
  return {
    xs: [a - eps, ...xs, b + eps],
    ys: [0, ...ys, 0]
  };
}

function pdfPiecewise(x0, x1, x2, x3, x4, h1raw, h2raw, h3raw, h4raw) {
  const pts = [x0, x1, x2, x3, x4];
  // validate strictly increasing
  for (let i = 1; i < pts.length; i++) {
    if (pts[i] <= pts[i - 1]) return null;
  }
  const hs = [h1raw, h2raw, h3raw, h4raw];
  const widths = [x1 - x0, x2 - x1, x3 - x2, x4 - x3];
  const rawArea = hs.reduce((s, h, i) => s + h * widths[i], 0);
  if (rawArea < 1e-12) return null;
  const normH = hs.map(h => h / rawArea);

  const xs = [], ys = [];
  const eps = (x4 - x0) * 0.0001;
  xs.push(x0 - eps); ys.push(0);
  for (let i = 0; i < 4; i++) {
    xs.push(pts[i]);     ys.push(normH[i]);
    xs.push(pts[i + 1]); ys.push(normH[i]);
  }
  xs.push(x4 + eps); ys.push(0);
  return { xs, ys, normH, widths };
}

function pdfNormal(mu, sigma) {
  if (sigma <= 0) return null;
  const lo = mu - 5 * sigma;
  const hi = mu + 5 * sigma;
  const xs = linspace(lo, hi, 500);
  const ys = xs.map(x => normalPDF(x, mu, sigma));
  return { xs, ys };
}

/* ════════════════════════════════════════════════════════════════
   § 4 — CHART.JS HELPERS
   ════════════════════════════════════════════════════════════════ */

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300 },
  plugins: {
    legend: {
      labels: { color: '#8b96a9', font: { family: 'DM Mono', size: 11 }, boxWidth: 20 }
    },
    tooltip: {
      backgroundColor: '#1c2333',
      titleColor: '#e8edf5',
      bodyColor: '#8b96a9',
      borderColor: '#2d3748',
      borderWidth: 1,
      titleFont: { family: 'DM Mono' },
      bodyFont: { family: 'DM Mono', size: 11 }
    }
  },
  scales: {
    x: {
      ticks: { color: '#5a6474', font: { family: 'DM Mono', size: 10 } },
      grid: { color: '#1e2637' },
      title: { display: true, color: '#5a6474', font: { family: 'DM Mono', size: 10 } }
    },
    y: {
      ticks: { color: '#5a6474', font: { family: 'DM Mono', size: 10 } },
      grid: { color: '#1e2637' },
      title: { display: true, text: 'f(x)', color: '#5a6474', font: { family: 'DM Mono', size: 10 } },
      beginAtZero: true
    }
  }
};

function destroyChart(chartRef) {
  if (chartRef && chartRef.chart) {
    chartRef.chart.destroy();
    chartRef.chart = null;
  }
}

/* Build shading dataset between two x-values on a PDF grid */
function buildShadeDataset(xs, ys, lo, hi, color) {
  const pts = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (x >= lo && x <= hi) {
      pts.push({ x, y: ys[i] });
    }
  }
  if (pts.length < 2) return null;
  return {
    label: 'Probability',
    data: pts,
    parsing: false,
    fill: 'origin',
    backgroundColor: color,
    borderColor: 'transparent',
    pointRadius: 0,
    tension: 0
  };
}

/* ════════════════════════════════════════════════════════════════
   § 5 — SIMULATION MODE (C8)
   ════════════════════════════════════════════════════════════════ */

const simState = {
  currentDist: 'uniform',
  chart: null
};

/* ─── Distribution selector buttons ──────────────────────────── */
document.querySelectorAll('.dist-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.dist-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    simState.currentDist = btn.dataset.dist;

    document.querySelectorAll('.dist-params').forEach(p => p.classList.add('hidden'));
    document.getElementById('params-' + simState.currentDist).classList.remove('hidden');

    const names = {
      uniform: 'Uniform Distribution',
      triangular: 'Triangular Distribution',
      linear: 'Linear Distribution',
      piecewise: 'Piecewise Distribution',
      normal: 'Normal Distribution'
    };
    document.getElementById('sim-dist-name').textContent = names[simState.currentDist];
    updateSim();
  });
});

/* ─── Probability type selector ───────────────────────────────── */
document.querySelectorAll('input[name="prob-type"]').forEach(r => {
  r.addEventListener('change', () => {
    const isBetween = document.querySelector('input[name="prob-type"]:checked').value === 'between';
    document.getElementById('prob-b-label').classList.toggle('hidden', !isBetween);
    updateSim();
  });
});

/* ─── Attach all sim input listeners ─────────────────────────── */
const simInputIds = [
  'u-a','u-b',
  't-a','t-c','t-b',
  'l-a','l-b','l-dir',
  'pw-x0','pw-x1','pw-x2','pw-x3','pw-x4',
  'pw-h1','pw-h2','pw-h3','pw-h4',
  'n-mu','n-sigma',
  'prob-a','prob-b'
];
simInputIds.forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updateSim);
});

/* ─── Build PDF grid from current dist ───────────────────────── */
function buildSimPDF() {
  const d = simState.currentDist;
  if (d === 'uniform') {
    const a = +document.getElementById('u-a').value;
    const b = +document.getElementById('u-b').value;
    return pdfUniform(a, b);
  }
  if (d === 'triangular') {
    const a = +document.getElementById('t-a').value;
    const c = +document.getElementById('t-c').value;
    const b = +document.getElementById('t-b').value;
    return pdfTriangular(a, c, b);
  }
  if (d === 'linear') {
    const a = +document.getElementById('l-a').value;
    const b = +document.getElementById('l-b').value;
    const dir = document.getElementById('l-dir').value;
    return pdfLinear(a, b, dir);
  }
  if (d === 'piecewise') {
    const x0 = +document.getElementById('pw-x0').value;
    const x1 = +document.getElementById('pw-x1').value;
    const x2 = +document.getElementById('pw-x2').value;
    const x3 = +document.getElementById('pw-x3').value;
    const x4 = +document.getElementById('pw-x4').value;
    const h1 = +document.getElementById('pw-h1').value;
    const h2 = +document.getElementById('pw-h2').value;
    const h3 = +document.getElementById('pw-h3').value;
    const h4 = +document.getElementById('pw-h4').value;
    const res = pdfPiecewise(x0, x1, x2, x3, x4, h1, h2, h3, h4);
    // Update normalised heights display
    if (res) {
      const box = document.getElementById('pw-normalised');
      box.innerHTML = res.normH.map((h, i) =>
        `h<sub>${i+1}</sub> = ${h.toFixed(4)}`
      ).join(' &nbsp;|&nbsp; ');
    }
    return res;
  }
  if (d === 'normal') {
    const mu    = +document.getElementById('n-mu').value;
    const sigma = +document.getElementById('n-sigma').value;
    return pdfNormal(mu, sigma);
  }
  return null;
}

/* ─── Main sim update function ────────────────────────────────── */
function updateSim() {
  const pdf = buildSimPDF();
  if (!pdf) {
    document.getElementById('prob-value').textContent = '—';
    return;
  }

  const { xs, ys } = pdf;
  const type = document.querySelector('input[name="prob-type"]:checked').value;
  const rawA  = +document.getElementById('prob-a').value;
  const rawB  = +document.getElementById('prob-b').value;

  // Clamp bounds
  const xMin = xs[0], xMax = xs[xs.length - 1];
  const a = Math.max(xMin, Math.min(xMax, rawA));
  const b = Math.max(xMin, Math.min(xMax, rawB));

  // Probability label
  let expr = '';
  if (type === 'below')   expr = `P(X < ${rawA})`;
  if (type === 'above')   expr = `P(X > ${rawA})`;
  if (type === 'between') expr = `P(${rawA} < X < ${rawB})`;
  document.getElementById('prob-expression').textContent = expr;

  // Compute probability
  const prob = calcProb(type, a, b, xs, ys);
  document.getElementById('prob-value').textContent = fmtProb(prob);

  // Determine shade range
  let shadeL, shadeR;
  if (type === 'below')   { shadeL = xMin; shadeR = a; }
  if (type === 'above')   { shadeL = a;    shadeR = xMax; }
  if (type === 'between') { shadeL = Math.min(a, b); shadeR = Math.max(a, b); }

  // Build datasets
  const pdfData = xs.map((x, i) => ({ x, y: ys[i] }));
  const datasets = [
    {
      label: 'PDF f(x)',
      data: pdfData,
      parsing: false,
      fill: false,
      borderColor: '#f0b429',
      borderWidth: 2.5,
      pointRadius: 0,
      tension: 0
    }
  ];

  const shade = buildShadeDataset(xs, ys, shadeL, shadeR, 'rgba(240,180,41,.28)');
  if (shade) datasets.unshift(shade);

  // Descriptions
  const descriptions = {
    uniform:    'The Uniform distribution assigns equal probability to every value in [a, b]. Its PDF is a horizontal rectangle with height 1/(b−a). Total area = 1.',
    triangular: 'The Triangular distribution rises linearly from a to the mode c, then falls to b. It is useful when only min, mode, and max are known.',
    linear:     'A linear PDF increases or decreases monotonically on [a, b]. The slope is chosen so the total area under the curve equals 1.',
    piecewise:  'A Piecewise PDF is constant on each sub-interval. Raw heights are normalised automatically so the total area is exactly 1.',
    normal:     'The Normal (Gaussian) distribution is symmetric around the mean μ. σ controls the spread; ~68% of probability lies within one σ of μ.'
  };
  document.getElementById('dist-description').textContent =
    descriptions[simState.currentDist] || '';

  // Render chart
  renderSimChart(xs, datasets);
}

function renderSimChart(xs, datasets) {
  const ctx = document.getElementById('sim-chart').getContext('2d');
  const xMin = xs[0], xMax = xs[xs.length - 1];

  if (simState.chart) simState.chart.destroy();

  simState.chart = new Chart(ctx, {
    type: 'line',
    data: { datasets },
    options: {
      ...CHART_DEFAULTS,
      scales: {
        ...CHART_DEFAULTS.scales,
        x: {
          ...CHART_DEFAULTS.scales.x,
          type: 'linear',
          min: xMin,
          max: xMax,
          title: { display: true, text: 'x', color: '#5a6474', font: { family: 'DM Mono', size: 10 } }
        }
      }
    }
  });
}

/* ════════════════════════════════════════════════════════════════
   § 6 — DATA MODELING MODE (C9)
   ════════════════════════════════════════════════════════════════ */

const modState = {
  data: [],
  chart: null,
  fittedXs: [],
  fittedYs: [],
  fittedDist: null,
  fittedParams: {}
};

/* ─── Upload zone ─────────────────────────────────────────────── */
const uploadZone = document.getElementById('upload-zone');
const fileInput  = document.getElementById('file-input');

uploadZone.addEventListener('click', () => fileInput.click());
uploadZone.addEventListener('dragover',  e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) handleFile(fileInput.files[0]);
});

/* ─── Paste data loader ───────────────────────────────────────── */
document.getElementById('btn-load-paste').addEventListener('click', () => {
  const raw = document.getElementById('paste-data').value;
  const nums = raw.split(/[\s,;]+/).map(s => parseFloat(s)).filter(v => isFinite(v));
  if (nums.length < 2) {
    alert('Please enter at least 2 numeric values.');
    return;
  }
  loadData(nums, 'Pasted data');
});

/* ─── File handler ────────────────────────────────────────────── */
function handleFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const reader = new FileReader();
    reader.onload = e => {
      const nums = parseCSV(e.target.result);
      if (nums.length < 2) { alert('No numeric data found in file.'); return; }
      loadData(nums, file.name);
    };
    reader.readAsText(file);
  } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    // Use SheetJS to read xlsx - load from CDN if not available
    if (typeof XLSX === 'undefined') {
      loadSheetJS(() => readXLSX(file));
    } else {
      readXLSX(file);
    }
  } else {
    alert('Supported formats: .csv, .txt, .xlsx, .xls');
  }
}

function loadSheetJS(callback) {
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  script.onload = callback;
  script.onerror = () => alert('Could not load XLSX library. Please use a CSV file.');
  document.head.appendChild(script);
}

function readXLSX(file) {
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const ws = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
      const nums = extractNumericFromRows(rows);
      if (nums.length < 2) { alert('No numeric data found in the XLSX file.'); return; }
      loadData(nums, file.name);
    } catch (err) {
      alert('Error reading XLSX file: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ─── CSV parser — robust, handles headers, multi-column ─────── */
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const rows = lines.map(l => l.split(/[,\t;]/));
  return extractNumericFromRows(rows);
}

function extractNumericFromRows(rows) {
  if (rows.length === 0) return [];
  // Find columns that are mostly numeric
  const numCols = rows[0].length;
  const colScores = Array(numCols).fill(0);
  const startRow = 1; // skip header row 0

  for (let r = startRow; r < Math.min(rows.length, startRow + 20); r++) {
    for (let c = 0; c < numCols; c++) {
      const v = parseFloat((rows[r][c] || '').toString().trim());
      if (isFinite(v)) colScores[c]++;
    }
  }

  // Use column with most numeric values
  const bestCol = colScores.indexOf(Math.max(...colScores));

  const nums = [];
  for (let r = 0; r < rows.length; r++) {
    const cell = (rows[r][bestCol] || '').toString().trim();
    const v = parseFloat(cell);
    if (isFinite(v)) nums.push(v);
  }
  return nums;
}

/* ─── Load data into state ────────────────────────────────────── */
function loadData(nums, sourceName) {
  modState.data = nums;

  // Summary stats
  const n     = nums.length;
  const mn    = Math.min(...nums);
  const mx    = Math.max(...nums);
  const mean  = nums.reduce((s, v) => s + v, 0) / n;
  const variance = nums.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  const std   = Math.sqrt(variance);
  const sorted = [...nums].sort((a, b) => a - b);
  const median = n % 2 === 0
    ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2
    : sorted[Math.floor(n / 2)];

  // Display
  document.getElementById('data-summary').classList.remove('hidden');
  document.getElementById('data-summary-content').innerHTML = `
    <div class="stat-row"><span>Source</span><span class="stat-val">${sourceName}</span></div>
    <div class="stat-row"><span>n</span><span class="stat-val">${n}</span></div>
    <div class="stat-row"><span>Min</span><span class="stat-val">${mn.toFixed(3)}</span></div>
    <div class="stat-row"><span>Max</span><span class="stat-val">${mx.toFixed(3)}</span></div>
    <div class="stat-row"><span>Mean</span><span class="stat-val">${mean.toFixed(3)}</span></div>
    <div class="stat-row"><span>Median</span><span class="stat-val">${median.toFixed(3)}</span></div>
    <div class="stat-row"><span>Std Dev</span><span class="stat-val">${std.toFixed(3)}</span></div>
  `;

  // Set default probability bounds
  document.getElementById('fit-prob-a').value = mean.toFixed(2);
  document.getElementById('fit-prob-b').value = (mean + std).toFixed(2);

  // Draw histogram only
  drawHistogram(nums);
  document.getElementById('mod-chart-title').textContent = `Histogram — ${sourceName}`;
  document.getElementById('fit-interpretation').classList.add('hidden');
  document.getElementById('fit-params').classList.add('hidden');
  document.getElementById('fit-prob-section').classList.add('hidden');
}

/* ─── Histogram builder ───────────────────────────────────────── */
function buildHistogram(data, nBins) {
  const mn = Math.min(...data);
  const mx = Math.max(...data);
  const range = mx - mn;
  if (range < 1e-10) return null;
  const binWidth = range / nBins;
  const counts = Array(nBins).fill(0);
  data.forEach(v => {
    let bin = Math.floor((v - mn) / binWidth);
    if (bin >= nBins) bin = nBins - 1;
    counts[bin]++;
  });
  const n = data.length;
  // density: count / (n * binWidth)
  const densities = counts.map(c => c / (n * binWidth));
  const centers   = Array.from({ length: nBins }, (_, i) => mn + (i + 0.5) * binWidth);
  const edges     = Array.from({ length: nBins }, (_, i) => mn + i * binWidth);
  return { counts, densities, centers, edges, binWidth, mn, mx, n };
}

function optimalBins(n) {
  return Math.max(5, Math.min(20, Math.ceil(Math.sqrt(n))));
}

function drawHistogram(data) {
  const nBins = optimalBins(data.length);
  const hist = buildHistogram(data, nBins);
  if (!hist) return;

  const ctx = document.getElementById('mod-chart').getContext('2d');
  if (modState.chart) modState.chart.destroy();

  const labels = hist.centers.map(c => c.toFixed(2));
  modState.chart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Empirical density',
        data: hist.densities,
        backgroundColor: 'rgba(56,189,248,.55)',
        borderColor: 'rgba(56,189,248,.9)',
        borderWidth: 1,
        barPercentage: 1,
        categoryPercentage: 1
      }]
    },
    options: {
      ...CHART_DEFAULTS,
      scales: {
        ...CHART_DEFAULTS.scales,
        x: {
          ...CHART_DEFAULTS.scales.x,
          title: { display: true, text: 'x', color: '#5a6474', font: { family: 'DM Mono', size: 10 } }
        }
      }
    }
  });
}

/* ─── Piecewise bins toggle ───────────────────────────────────── */
document.querySelectorAll('input[name="fit-dist"]').forEach(r => {
  r.addEventListener('change', () => {
    const isPW = r.value === 'piecewise-uniform';
    document.getElementById('piecewise-bins-control').classList.toggle('hidden', !isPW);
  });
});

/* ─── Fit button ──────────────────────────────────────────────── */
document.getElementById('btn-fit').addEventListener('click', fitDistribution);

function fitDistribution() {
  const data = modState.data;
  if (data.length < 2) { alert('Load data first.'); return; }

  const distType = document.querySelector('input[name="fit-dist"]:checked').value;
  let result;

  if (distType === 'uniform')          result = fitUniform(data);
  if (distType === 'triangular')       result = fitTriangular(data);
  if (distType === 'linear')           result = fitLinear(data);
  if (distType === 'piecewise-uniform')result = fitPiecewiseUniform(data);
  if (distType === 'normal')           result = fitNormal(data);

  if (!result) { alert('Could not fit this distribution to the data.'); return; }

  modState.fittedXs    = result.xs;
  modState.fittedYs    = result.ys;
  modState.fittedDist  = distType;
  modState.fittedParams = result.params;

  // Display params
  document.getElementById('fit-params').classList.remove('hidden');
  document.getElementById('fit-params-content').innerHTML =
    Object.entries(result.params).map(([k, v]) =>
      `<div class="param-row"><span>${k}</span><span class="param-val">${typeof v === 'number' ? v.toFixed(4) : v}</span></div>`
    ).join('');

  // Draw histogram + fitted PDF
  drawHistogramWithFit(data, result.xs, result.ys);

  const distNames = {
    uniform: 'Uniform', triangular: 'Triangular', linear: 'Linear',
    'piecewise-uniform': 'Piecewise Uniform', normal: 'Normal'
  };
  document.getElementById('mod-chart-title').textContent =
    `${distNames[distType]} fit — ${data.length} observations`;

  // Interpretation
  showInterpretation(data, result, distType);

  // Probability section
  document.getElementById('fit-prob-section').classList.remove('hidden');
}

/* ─── Parameter estimation functions ─────────────────────────── */

function fitNormal(data) {
  const n    = data.length;
  const mean = data.reduce((s, v) => s + v, 0) / n;
  const variance = data.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  const std  = Math.sqrt(variance);
  const pdf  = pdfNormal(mean, std);
  if (!pdf) return null;
  return {
    xs: pdf.xs, ys: pdf.ys,
    params: { 'μ (mean)': mean, 'σ (std dev)': std, 'σ²  (variance)': variance }
  };
}

function fitUniform(data) {
  const a = Math.min(...data);
  const b = Math.max(...data);
  const pdf = pdfUniform(a, b);
  if (!pdf) return null;
  return {
    xs: pdf.xs, ys: pdf.ys,
    params: { 'a (lower)': a, 'b (upper)': b, 'h = 1/(b−a)': 1 / (b - a) }
  };
}

function fitTriangular(data) {
  const a = Math.min(...data);
  const b = Math.max(...data);
  // Mode: sample mode via kernel or simply the midrange of the densest bin
  const nBins = optimalBins(data.length);
  const hist = buildHistogram(data, nBins);
  const maxBin = hist.densities.indexOf(Math.max(...hist.densities));
  const c = hist.centers[maxBin];
  const cClamped = Math.max(a + 1e-6, Math.min(b - 1e-6, c));
  const pdf = pdfTriangular(a, cClamped, b);
  if (!pdf) return null;
  return {
    xs: pdf.xs, ys: pdf.ys,
    params: { 'a (lower)': a, 'c (mode)': cClamped, 'b (upper)': b }
  };
}

function fitLinear(data) {
  const a = Math.min(...data);
  const b = Math.max(...data);
  // Determine direction from skewness
  const n    = data.length;
  const mean = data.reduce((s, v) => s + v, 0) / n;
  const mid  = (a + b) / 2;
  const dir  = mean >= mid ? 'increasing' : 'decreasing';
  const pdf  = pdfLinear(a, b, dir);
  if (!pdf) return null;
  return {
    xs: pdf.xs, ys: pdf.ys,
    params: { 'a (lower)': a, 'b (upper)': b, 'direction': dir, 'slope k = 2/(b−a)²': sig(2 / ((b - a) ** 2)) }
  };
}

function fitPiecewiseUniform(data) {
  const nBins = +document.getElementById('pw-bins').value || 5;
  const mn = Math.min(...data);
  const mx = Math.max(...data);
  const hist = buildHistogram(data, nBins);
  if (!hist) return null;

  // Build step-function xs/ys
  const xs = [], ys = [];
  const eps = (mx - mn) * 0.0001;
  xs.push(mn - eps); ys.push(0);
  for (let i = 0; i < nBins; i++) {
    const x0 = mn + i * hist.binWidth;
    const x1 = x0 + hist.binWidth;
    xs.push(x0); ys.push(hist.densities[i]);
    xs.push(x1); ys.push(hist.densities[i]);
  }
  xs.push(mx + eps); ys.push(0);

  const params = {};
  hist.densities.forEach((h, i) => {
    const x0 = (mn + i * hist.binWidth).toFixed(2);
    const x1 = (mn + (i + 1) * hist.binWidth).toFixed(2);
    params[`h${i+1} [${x0}, ${x1}]`] = h;
  });

  return { xs, ys, params };
}

/* ─── Draw histogram + fitted PDF on same chart ──────────────── */
function drawHistogramWithFit(data, fxs, fys) {
  const nBins = optimalBins(data.length);
  const hist  = buildHistogram(data, nBins);
  if (!hist) return;

  const ctx = document.getElementById('mod-chart').getContext('2d');
  if (modState.chart) modState.chart.destroy();

  const labels = hist.centers.map(c => c.toFixed(2));

  // Fitted PDF as line — sample at histogram bin centers from the PDF grid
  const fitLine = hist.centers.map(cx => {
    // Interpolate from fxs/fys
    if (cx <= fxs[0]) return fys[0];
    if (cx >= fxs[fxs.length - 1]) return fys[fys.length - 1];
    for (let i = 1; i < fxs.length; i++) {
      if (fxs[i] >= cx) {
        const t = (cx - fxs[i - 1]) / (fxs[i] - fxs[i - 1]);
        return fys[i - 1] + t * (fys[i] - fys[i - 1]);
      }
    }
    return 0;
  });

  modState.chart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Empirical density',
          type: 'bar',
          data: hist.densities,
          backgroundColor: 'rgba(56,189,248,.45)',
          borderColor: 'rgba(56,189,248,.8)',
          borderWidth: 1,
          barPercentage: 1,
          categoryPercentage: 1,
          order: 2
        },
        {
          label: 'Fitted PDF',
          type: 'line',
          data: fitLine,
          borderColor: '#4ade80',
          borderWidth: 2.5,
          pointRadius: 3,
          pointBackgroundColor: '#4ade80',
          fill: false,
          tension: 0.3,
          order: 1
        }
      ]
    },
    options: {
      ...CHART_DEFAULTS,
      scales: {
        ...CHART_DEFAULTS.scales,
        x: {
          ...CHART_DEFAULTS.scales.x,
          title: { display: true, text: 'x', color: '#5a6474', font: { family: 'DM Mono', size: 10 } }
        }
      }
    }
  });
}

/* ─── Goodness-of-fit interpretation ─────────────────────────── */
function showInterpretation(data, result, distType) {
  const n    = data.length;
  const mean = data.reduce((s, v) => s + v, 0) / n;
  const variance = data.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  const std  = Math.sqrt(variance);
  const mn   = Math.min(...data);
  const mx   = Math.max(...data);

  // Rough pseudo-R² via sum-of-squared residuals on density
  const nBins = optimalBins(n);
  const hist  = buildHistogram(data, nBins);
  const { xs: fxs, ys: fys } = result;
  const interpFit = hist.centers.map(cx => {
    if (cx <= fxs[0]) return fys[0];
    if (cx >= fxs[fxs.length - 1]) return fys[fxs.length - 1];
    for (let i = 1; i < fxs.length; i++) {
      if (fxs[i] >= cx) {
        const t = (cx - fxs[i - 1]) / (fxs[i] - fxs[i - 1]);
        return fys[i - 1] + t * (fys[i] - fys[i - 1]);
      }
    }
    return 0;
  });

  const ssTot = hist.densities.reduce((s, d) => {
    const dm = hist.densities.reduce((a, b) => a + b, 0) / nBins;
    return s + (d - dm) ** 2;
  }, 0);
  const ssRes = hist.densities.reduce((s, d, i) => s + (d - interpFit[i]) ** 2, 0);
  const r2 = ssTot < 1e-14 ? 1 : Math.max(0, 1 - ssRes / ssTot);

  const interpretations = {
    uniform: 'A uniform fit assumes equal probability across the entire range. It works well when data shows no visible clustering or skewness. Check if the histogram bars are roughly equal in height.',
    triangular: 'A triangular fit is appropriate when data clusters around a central mode with tails extending to both ends. The peak of the fitted PDF should align with the tallest histogram bar.',
    linear: 'A linear fit implies the probability density either increases or decreases steadily. This is reasonable for data with a clear directional trend across the range.',
    'piecewise-uniform': 'A piecewise uniform fit adapts to local density by assigning a constant height in each bin. It can approximate any histogram shape, but may overfit with many bins.',
    normal: 'A normal fit assumes a symmetric, bell-shaped distribution centred at the mean. It is appropriate when data is roughly symmetric and most values cluster near the centre.'
  };

  let quality;
  if      (r2 > 0.85) quality = '✓ Very good fit — the model closely tracks the empirical histogram.';
  else if (r2 > 0.60) quality = '~ Moderate fit — some deviations present but the model captures the overall shape.';
  else                quality = '✗ Poor fit — the model poorly captures the data shape. Try a different distribution.';

  document.getElementById('fit-interpretation').classList.remove('hidden');
  document.getElementById('fit-interpretation-text').textContent =
    interpretations[distType] + ' ' + quality;

  // Stat cards
  const mu1sig  = calcProb('between', mean - std, mean + std, fxs, fys);
  const mu2sigL = calcProb('below',   mean - 2 * std, 0, fxs, fys);
  const mu2sigR = calcProb('above',   mean + 2 * std, 0, fxs, fys);
  const tails   = mu2sigL + mu2sigR;

  document.getElementById('fit-stats-grid').innerHTML = `
    <div class="stat-card"><div class="sc-label">Pseudo R²</div><div class="sc-val">${r2.toFixed(3)}</div></div>
    <div class="stat-card"><div class="sc-label">n</div><div class="sc-val">${n}</div></div>
    <div class="stat-card"><div class="sc-label">Mean</div><div class="sc-val">${mean.toFixed(3)}</div></div>
    <div class="stat-card"><div class="sc-label">Std Dev</div><div class="sc-val">${std.toFixed(3)}</div></div>
    <div class="stat-card"><div class="sc-label">P(μ±σ)</div><div class="sc-val">${mu1sig.toFixed(4)}</div></div>
    <div class="stat-card"><div class="sc-label">P(tails 2σ)</div><div class="sc-val">${tails.toFixed(4)}</div></div>
  `;
}

/* ─── Fitted-model probability calculator ─────────────────────── */
document.querySelectorAll('input[name="fit-prob-type"]').forEach(r => {
  r.addEventListener('change', () => {
    const isBetween = document.querySelector('input[name="fit-prob-type"]:checked').value === 'between';
    document.getElementById('fit-prob-b-label').classList.toggle('hidden', !isBetween);
  });
});

document.getElementById('btn-calc-fit-prob').addEventListener('click', () => {
  if (!modState.fittedXs.length) { alert('Fit a distribution first.'); return; }
  const type = document.querySelector('input[name="fit-prob-type"]:checked').value;
  const a    = +document.getElementById('fit-prob-a').value;
  const b    = +document.getElementById('fit-prob-b').value;
  const prob = calcProb(type, a, b, modState.fittedXs, modState.fittedYs);

  let expr = '';
  if (type === 'below')   expr = `P(X < ${a})`;
  if (type === 'above')   expr = `P(X > ${a})`;
  if (type === 'between') expr = `P(${a} < X < ${b})`;

  document.getElementById('fit-prob-expression').textContent = expr;
  document.getElementById('fit-prob-value').textContent = fmtProb(prob);
  document.getElementById('fit-prob-result-box').style.display = 'flex';
});

/* ════════════════════════════════════════════════════════════════
   § 7 — INIT
   ════════════════════════════════════════════════════════════════ */
updateSim();
