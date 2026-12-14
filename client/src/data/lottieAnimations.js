function makeChartRiseLottie() {
  const bars = [
    { x: 26, h: 34, color: [0.93, 0.28, 0.6], delay: 0 },
    { x: 48, h: 52, color: [0.39, 0.4, 0.95], delay: 6 },
    { x: 70, h: 64, color: [0.93, 0.28, 0.6], delay: 12 },
    { x: 92, h: 46, color: [0.39, 0.4, 0.95], delay: 18 },
  ];

  const barLayers = bars.map((bar, idx) => ({
    ddd: 0,
    ind: idx + 2,
    ty: 4,
    nm: `Bar${idx + 1}`,
    sr: 1,
    ks: {
      o: { a: 0, k: 100 },
      r: { a: 0, k: 0 },
      p: { a: 0, k: [bar.x, 90, 0] },
      a: { a: 0, k: [0, 0, 0] },
      s: {
        a: 1,
        k: [
          { t: 0, s: [100, 25, 100] },
          { t: 18 + bar.delay, s: [100, 112, 100] },
          { t: 32 + bar.delay, s: [100, 96, 100] },
          { t: 54, s: [100, 100, 100] },
          { t: 60, s: [100, 25, 100] },
        ],
      },
    },
    shapes: [
      {
        ty: "rc",
        d: 1,
        p: { a: 0, k: [0, -bar.h / 2] },
        s: { a: 0, k: [14, bar.h] },
        r: { a: 0, k: 7 },
        nm: "Rect",
      },
      {
        ty: "fl",
        c: { a: 0, k: [...bar.color, 1] },
        o: { a: 0, k: 100 },
        nm: "Fill",
      },
    ],
    ip: 0,
    op: 60,
    st: 0,
  }));

  const baseLayer = {
    ddd: 0,
    ind: 1,
    ty: 4,
    nm: "Base",
    sr: 1,
    ks: {
      o: { a: 0, k: 100 },
      r: { a: 0, k: 0 },
      p: { a: 0, k: [60, 96, 0] },
      a: { a: 0, k: [0, 0, 0] },
      s: { a: 0, k: [100, 100, 100] },
    },
    shapes: [
      { ty: "rc", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [94, 8] }, r: { a: 0, k: 4 }, nm: "BaseLine" },
      { ty: "fl", c: { a: 0, k: [0.85, 0.9, 0.99, 1] }, o: { a: 0, k: 100 }, nm: "Fill" },
    ],
    ip: 0,
    op: 60,
    st: 0,
  };

  return { v: "5.7.4", fr: 30, ip: 0, op: 60, w: 120, h: 120, nm: "ChartRise", ddd: 0, assets: [], layers: [baseLayer, ...barLayers] };
}

function makePulseLottie(colorRgb, size = 120) {
  return {
    v: "5.7.4",
    fr: 30,
    ip: 0,
    op: 60,
    w: size,
    h: size,
    nm: "Pulse",
    ddd: 0,
    assets: [],
    layers: [
      {
        ddd: 0,
        ind: 1,
        ty: 4,
        nm: "Ring",
        sr: 1,
        ks: {
          o: { a: 1, k: [{ t: 0, s: [80] }, { t: 60, s: [0] }] },
          r: { a: 0, k: 0 },
          p: { a: 0, k: [size / 2, size / 2, 0] },
          a: { a: 0, k: [0, 0, 0] },
          s: { a: 1, k: [{ t: 0, s: [40, 40, 100] }, { t: 60, s: [110, 110, 100] }] },
        },
        shapes: [
          { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [size * 0.7, size * 0.7] }, nm: "Ellipse" },
          { ty: "st", c: { a: 0, k: [...colorRgb, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 6 }, nm: "Stroke" },
        ],
        ip: 0,
        op: 60,
        st: 0,
      },
      {
        ddd: 0,
        ind: 2,
        ty: 4,
        nm: "Core",
        sr: 1,
        ks: {
          o: { a: 0, k: 100 },
          r: { a: 0, k: 0 },
          p: { a: 0, k: [size / 2, size / 2, 0] },
          a: { a: 0, k: [0, 0, 0] },
          s: { a: 1, k: [{ t: 0, s: [90, 90, 100] }, { t: 30, s: [106, 106, 100] }, { t: 60, s: [90, 90, 100] }] },
        },
        shapes: [
          { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [size * 0.36, size * 0.36] }, nm: "Dot" },
          { ty: "fl", c: { a: 0, k: [...colorRgb, 1] }, o: { a: 0, k: 100 }, nm: "Fill" },
        ],
        ip: 0,
        op: 60,
        st: 0,
      },
    ],
  };
}

export const lottieAnimations = {
  hero: () => makePulseLottie([0.39, 0.4, 0.95], 120),
  spinner: () => makePulseLottie([0.05, 0.65, 0.91], 80),
  success: () => makePulseLottie([0.06, 0.72, 0.51], 100),
  empty: () => makePulseLottie([0.58, 0.64, 0.72], 100),
  qrScan: () => makePulseLottie([0.39, 0.4, 0.95], 120),
  barcodeScan: () => makePulseLottie([0.06, 0.72, 0.51], 100),
  warningPulse: () => makePulseLottie([0.96, 0.25, 0.37], 90),
  chartRise: () => makeChartRiseLottie(),
};
