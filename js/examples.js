// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
  const DEMO_CFG = {
    names: ["Спикер 1", "Спикер 2"],
    lim: 180,
    pairs: [
      { t: 300, int: 0, fee: 1, k: true, kt: 480 },
      { t: 600, int: 1, fee: 2, k: true, kt: 480 },
    ],
  };
  const DEMO_SCRIPT = [
    { talk: [300, 0] },
    { talk: [0, 300] },
    { talk: [360, 180] },
    { elapsed: 120, talk: [0, 120] },
    { talk: [600, 120] },
    { talk: [60, 600] },
    { talk: [300, 300] },
    { elapsed: 60, talk: [60, 0] },
  ];
  // ENGINE END


export { DEMO_CFG, DEMO_SCRIPT };
