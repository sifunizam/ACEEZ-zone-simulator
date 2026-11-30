/* ACEEZ pilot simulation engine.
   Month-by-month stochastic model of the 18-month pilot described in the
   TPT600 proposal (Sections 3, 4 and 7). Pure functions, no DOM. */
(function (root) {
  'use strict';

  // ---------- random numbers ----------
  function rng(seed) {
    let a = seed >>> 0;
    const next = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.normal = function (m, s) {
      let u = 0, v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    next.binom = function (n, p) {
      p = clamp(p, 0, 1); let k = 0;
      for (let i = 0; i < n; i++) if (next() < p) k++;
      return k;
    };
    next.poisson = function (lam) {
      if (lam <= 0) return 0;
      if (lam > 40) return Math.max(0, Math.round(next.normal(lam, Math.sqrt(lam))));
      const L = Math.exp(-lam); let k = 0, p = 1;
      do { k++; p *= next(); } while (p > L);
      return k - 1;
    };
    return next;
  }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  // ---------- parameters ----------
  // src: R = from the proposal report, A = modelling assumption, D = external data
  const PARAMS = [
    // group, key, label, min, max, step, unit, src, note
    ['Zone & partnership', 'radiusKm', 'Zone radius', 3, 30, 1, 'km', 'R', 'Section 3.2: 10 km around the airport'],
    ['Zone & partnership', 'commitment', 'Partner commitment (MAHB, agencies)', 0.2, 1, 0.05, '%', 'A', 'Drives MoU timing, lot-splitting follow-through and supplier fairs'],
    ['Zone & partnership', 'outreach', 'Community outreach intensity', 0.4, 2, 0.1, 'x', 'A', 'Multiplier on how fast residents and SMEs register'],
    ['Training', 'enrolTarget', 'Training seats offered', 40, 1500, 10, 'people', 'R', 'Objective 2: 200 enrolled by Month 12'],
    ['Training', 'cohortSize', 'Cohort size', 10, 150, 5, 'people', 'A', 'Trainees per fast-track intake'],
    ['Training', 'cohortWeeks', 'Course length', 6, 16, 1, 'weeks', 'R', 'Section 4.2: 8 to 12 weeks'],
    ['Training', 'trainStart', 'First cohort starts', 2, 10, 1, 'month', 'R', 'Objective 2: from Month 4'],
    ['Training', 'certRate', 'Expected certification rate', 0.4, 0.95, 0.01, '%', 'A', 'Share of trainees who pass industry certification'],
    ['Training', 'fundingCover', 'Seats funded (HRD Corp, MySTEP)', 0.3, 1, 0.05, '%', 'A', 'Section 4.2 funding route; unfunded seats are not filled'],
    ['Jobs', 'placeRate', 'Placement within 6 months', 0.2, 0.9, 0.01, '%', 'A', 'Under normal airport hiring demand'],
    ['Jobs', 'automation', 'Automation pressure on entry roles', 0, 0.6, 0.05, '%', 'A', 'Risk register: fewer roles to place into'],
    ['Jobs', 'wage', 'Average monthly wage of placed residents', 1700, 5000, 100, 'RM', 'A', 'Ground handling, cargo, facilities roles'],
    ['Procurement', 'poolM', 'Qualifying contracts (< RM500k) in pilot', 5, 400, 1, 'RM m', 'A', 'Value of service and supply contracts let during Months 6 to 18'],
    ['Procurement', 'lotSplit', 'Share of packages split into SME-sized lots', 0.1, 1, 0.05, '%', 'A', 'Mechanism 1(c), OECD (2024)'],
    ['Procurement', 'tenderReady', 'SMEs completing tender-readiness module', 0.2, 1, 0.05, '%', 'A', 'Mechanism 1(b)'],
    ['Procurement', 'winRate', 'Win rate per bid', 0.05, 0.6, 0.01, '%', 'A', 'Chance a zone SME wins a lot it bids for'],
    ['Procurement', 'avgContract', 'Average contract value', 20000, 500000, 5000, 'RM', 'A', 'Must stay under the RM500k ceiling'],
    ['Procurement', 'jointBid', 'Joint bidding with incumbents', 0, 1, 1, 'toggle', 'R', 'Mechanism 1(d)'],
    ['Value capture', 'opexPerPax', 'Airport operating spend per passenger', 5, 80, 1, 'RM', 'A', 'Used to size spending that can stay local'],
    ['Value capture', 'baseRetention', 'Spend retained locally today', 0.05, 0.5, 0.01, '%', 'A', 'Baseline before ACEEZ'],
    ['Value capture', 'retentionUplift', 'Extra retention from supplier mapping', 0, 0.3, 0.01, '%', 'A', 'Mechanism 3 at full maturity'],
    ['External risks', 'delayMonths', 'Expansion timeline slip', 0, 12, 1, 'months', 'A', 'Risk register: capital-works contracts arrive later'],
    ['External risks', 'volatility', 'Uncertainty (randomness)', 0, 2, 0.1, 'x', 'A', '0 = same result every run'],
    ['Targets', 'tResidents', 'Residents registered by Month 6', 50, 3000, 10, 'people', 'R', 'Objective 1'],
    ['Targets', 'tSMEs', 'SMEs registered by Month 6', 20, 1000, 5, 'SMEs', 'R', 'Objective 1'],
    ['Targets', 'tMou', 'MoU signed by', 2, 12, 1, 'month', 'R', 'Objective 1 / Gate 1'],
    ['Targets', 'tCert', 'Certification target', 0.4, 0.95, 0.01, '%', 'R', 'Objective 2 / Gate 2: 70%'],
    ['Targets', 'tPlace', 'Placement target (of completers)', 0.2, 0.9, 0.01, '%', 'R', 'Objective 2 / Gate 2: 50%'],
    ['Targets', 'tSmeShare', 'SME share of contract value', 0.02, 0.4, 0.01, '%', 'R', 'Objective 3: 10%'],
  ].map(function (r) { return { group: r[0], key: r[1], label: r[2], min: r[3], max: r[4], step: r[5], unit: r[6], src: r[7], note: r[8] }; });

  const REPORT_DEFAULTS = {
    radiusKm: 10, commitment: 0.75, outreach: 1.0,
    enrolTarget: 200, cohortSize: 25, cohortWeeks: 10, trainStart: 4, certRate: 0.75, fundingCover: 0.9,
    placeRate: 0.58, automation: 0.1, wage: 2600,
    poolM: 45, lotSplit: 0.6, tenderReady: 0.65, winRate: 0.22, avgContract: 120000, jointBid: 1,
    opexPerPax: 30, baseRetention: 0.18, retentionUplift: 0.1,
    delayMonths: 0, volatility: 1.0,
    tResidents: 300, tSMEs: 100, tMou: 6, tCert: 0.70, tPlace: 0.50, tSmeShare: 0.10,
    paxM: 8.6, horizon: 18,
  };

  // Scale defaults for another site by its passenger volume (Penang = 1).
  function defaultsFor(paxM, isPenang) {
    const p = Object.assign({}, REPORT_DEFAULTS);
    if (isPenang) return p;
    const s = clamp(Math.pow(Math.max(paxM, 0.3) / REPORT_DEFAULTS.paxM, 0.6), 0.3, 4);
    const r10 = function (x) { return Math.max(10, Math.round(x / 10) * 10); };
    p.paxM = paxM;
    p.enrolTarget = r10(200 * s);
    p.tResidents = r10(300 * s);
    p.tSMEs = Math.max(20, Math.round(100 * s / 5) * 5);
    p.poolM = Math.max(5, Math.round(45 * s));
    p.cohortSize = clamp(Math.round(25 * s / 5) * 5, 10, 150);
    return p;
  }

  const PRESETS = {
    pessimistic: { commitment: 0.45, outreach: 0.7, certRate: 0.62, fundingCover: 0.7, placeRate: 0.42, automation: 0.3, lotSplit: 0.35, tenderReady: 0.45, winRate: 0.15, jointBid: 0, delayMonths: 6, retentionUplift: 0.04 },
    baseline: {},
    optimistic: { commitment: 0.95, outreach: 1.4, certRate: 0.85, fundingCover: 1.0, placeRate: 0.7, automation: 0.05, lotSplit: 0.8, tenderReady: 0.85, winRate: 0.3, jointBid: 1, delayMonths: 0, retentionUplift: 0.16 },
  };

  // ---------- one run ----------
  function run(P, seed, opts) {
    opts = opts || {};
    const R = rng(seed || 1);
    const vol = P.volatility;
    const H = P.horizon || 18;
    const N = function (m, s) { return vol === 0 ? m : R.normal(m, s * vol); };
    const U = function () { return vol === 0 ? 0.5 : 0.5 + (R() - 0.5) * Math.min(1, vol); };
    const events = [];
    const ev = function (t, type, o) { o = o || {}; o.t = t; o.type = type; events.push(o); };

    // MoU timing: committed partners sign sooner.
    const mouMean = 2.5 + 6 * (1 - P.commitment) + 0.15 * P.delayMonths;
    const mou = clamp(Math.round(N(mouMean, 1.2)), 2, H);
    // radius changes the size of the catchment
    const rf = clamp(Math.pow(P.radiusKm / 10, 1.1), 0.2, 3.5);
    const commuteF = clamp(1 - 0.012 * (P.radiusKm - 10), 0.75, 1.08);

    const resPot = P.tResidents * 1.3 * P.outreach * rf;
    const smePot = P.tSMEs * 1.3 * P.outreach * Math.sqrt(rf);
    const residents = []; // {reg, cohort, enrol, cert, certOk, placed}
    const smes = [];      // {reg, ready, won, value}
    const cohorts = [];
    const months = [];
    const courseM = Math.max(1, Math.round(P.cohortWeeks / 4.33));
    const trainStart = Math.max(P.trainStart, mou);
    const procStart = Math.max(6, mou + 1);
    const demand = clamp((1 - P.automation) * (1 - 0.035 * P.delayMonths) * (0.8 + 0.25 * P.commitment) * commuteF, 0.05, 1.4);
    const hPlace = 1 - Math.pow(1 - clamp(P.placeRate * demand, 0, 0.98), 1 / 6);
    const opexMonthly = (P.paxM || 8.6) * 1e6 * P.opexPerPax / 12;
    const poolMonthly = P.poolM * 1e6 / 13; // Months 6..18
    const joint = P.jointBid ? 1.4 : 1;
    let smeValue = 0, totalValue = 0, income = 0, retainedExtra = 0, contractsWon = 0, contractsLet = 0;
    let retention = P.baseRetention;
    const qualCertRate = clamp(N(P.certRate, 0.05), 0.05, 0.99);

    for (let t = 1; t <= H; t++) {
      // registrations (exponential approach to potential)
      const tau = 3 / Math.max(0.3, P.outreach);
      const expRes = resPot * (1 - Math.exp(-t / tau));
      const newRes = Math.max(0, Math.round(N(expRes - residents.length, Math.sqrt(Math.max(1, expRes - residents.length)))));
      for (let i = 0; i < newRes; i++) { residents.push({ id: residents.length, reg: t - 1 + R(), cohort: -1, cert: -1, certOk: false, placed: -1 }); ev(residents[residents.length - 1].reg, 'res_reg', { id: residents.length - 1 }); }
      const expSme = smePot * (1 - Math.exp(-t / (tau * 1.15)));
      const newSme = Math.max(0, Math.round(N(expSme - smes.length, Math.sqrt(Math.max(1, expSme - smes.length)))));
      for (let i = 0; i < newSme; i++) { const s = { id: smes.length, reg: t - 1 + R(), ready: -1, won: 0, value: 0 }; smes.push(s); ev(s.reg, 'sme_reg', { id: s.id }); }

      if (t === mou) ev(t - 0.5, 'mou', { text: 'MoU signed by MAHB, TVET partner, SME agency and local authority' });

      // tender-readiness module from MoU onward
      if (t >= mou) {
        smes.forEach(function (s) {
          if (s.ready < 0 && s.reg < t && R() < P.tenderReady * 0.33) { s.ready = t - 1 + R(); ev(s.ready, 'sme_ready', { id: s.id }); }
        });
      }

      // training cohorts
      if (t >= trainStart) {
        const enrolled = residents.filter(function (r) { return r.cohort >= 0; }).length;
        const pool = residents.filter(function (r) { return r.cohort < 0 && r.reg < t; });
        const want = Math.min(P.cohortSize, P.enrolTarget - enrolled, Math.floor(pool.length * 0.75));
        const fill = Math.floor(want * clamp(P.fundingCover + (vol ? R.normal(0, 0.04 * vol) : 0), 0, 1));
        if (fill > 0) {
          const c = { id: cohorts.length, start: t, end: t + courseM, n: fill };
          cohorts.push(c);
          for (let i = 0; i < fill; i++) pool[i].cohort = c.id, pool[i].enrol = t - 1 + R() * 0.3;
          ev(t - 0.8, 'cohort', { id: c.id, n: fill, text: 'Cohort ' + (c.id + 1) + ' starts: ' + fill + ' trainees' });
        }
      }
      // certification at cohort end
      cohorts.forEach(function (c) {
        if (c.end === t) {
          const p = clamp(N(qualCertRate, 0.06), 0.05, 0.99);
          const members = residents.filter(function (r) { return r.cohort === c.id; });
          let ok = 0;
          members.forEach(function (r) { r.cert = t - 1 + R() * 0.4; r.certOk = R() < p; if (r.certOk) { ok++; ev(r.cert, 'certified', { id: r.id }); } else ev(r.cert, 'not_certified', { id: r.id }); });
          c.certified = ok;
          ev(t - 0.6, 'cohort_done', { id: c.id, n: members.length, ok: ok, text: 'Cohort ' + (c.id + 1) + ' completes: ' + ok + '/' + members.length + ' certified' });
        }
      });
      // placement
      residents.forEach(function (r) {
        if (r.certOk && r.placed < 0 && r.cert < t - 0.5 && t - r.cert <= 9) {
          if (R() < hPlace) { r.placed = Math.max(r.cert + 0.2, t - 1 + R()); ev(r.placed, 'placed', { id: r.id }); }
        }
      });
      const placedNow = residents.filter(function (r) { return r.placed >= 0 && r.placed < t; }).length;
      income += placedNow * P.wage;

      // procurement: 40% operational contracts (unaffected), 60% expansion-linked (delayed)
      if (t >= procStart) {
        let val = poolMonthly * 0.4;
        if (t >= procStart + P.delayMonths) val += poolMonthly * 0.6;
        const nLet = R.poisson(val / P.avgContract) || 0;
        contractsLet += nLet;
        const ready = smes.filter(function (s) { return s.ready >= 0 && s.ready < t; });
        const bidP = ready.length / (ready.length + 35);
        const winP = clamp(P.winRate * joint * (0.7 + 0.4 * P.commitment), 0, 0.95);
        for (let k = 0; k < nLet; k++) {
          const v = clamp(N(P.avgContract, P.avgContract * 0.35), 15000, 499000);
          totalValue += v;
          if (R() < P.lotSplit && ready.length && R() < bidP && R() < winP) {
            const s = ready[Math.floor(R() * ready.length)];
            s.won++; s.value += v; smeValue += v; contractsWon++;
            ev(t - 1 + R(), 'award', { id: s.id, value: v });
          }
        }
      }
      if (t === 9 || t === 15) ev(t - 0.5, 'fair', { text: 'Supplier fair on MAHB showcase platform' });
      if (P.delayMonths > 0 && t === procStart) ev(t - 0.4, 'delay', { text: 'Expansion works slip ' + P.delayMonths + ' months: capex lots postponed' });

      // value capture matures after supplier mapping (M7) and first fair (M9)
      const mature = clamp((t - 6) / 10, 0, 1);
      retention = clamp(P.baseRetention + P.retentionUplift * P.commitment * mature * (0.6 + 0.8 * U()) + 0.25 * (totalValue ? smeValue / totalValue : 0) * mature, 0, 0.95);
      retainedExtra += Math.max(0, retention - P.baseRetention) * opexMonthly;

      // ---- monthly snapshot ----
      const enrolled = residents.filter(function (r) { return r.cohort >= 0; }).length;
      const inTraining = residents.filter(function (r) { return r.cohort >= 0 && r.cert < 0; }).length + residents.filter(function (r) { return r.cert >= t - 1 && r.cert < 0; }).length;
      const done = residents.filter(function (r) { return r.cert >= 0 && r.cert < t; });
      const certified = done.filter(function (r) { return r.certOk; }).length;
      const matured = done.filter(function (r) { return r.certOk && r.cert <= t - 6; });
      const maturedPlaced = matured.filter(function (r) { return r.placed >= 0 && r.placed - r.cert <= 6; }).length;
      const placed = residents.filter(function (r) { return r.placed >= 0 && r.placed < t; }).length;
      months.push({
        t: t, residents: residents.filter(function (r) { return r.reg < t; }).length,
        smes: smes.filter(function (s) { return s.reg < t; }).length,
        smesReady: smes.filter(function (s) { return s.ready >= 0 && s.ready < t; }).length,
        mou: t >= mou, enrolled: enrolled, inTraining: Math.max(0, enrolled - done.length), completed: done.length,
        certified: certified, certRate: done.length ? certified / done.length : null,
        placed: placed,
        placeRate6: matured.length ? maturedPlaced / matured.length : (certified ? placed / certified : null),
        smeValue: smeValue, totalValue: totalValue, smeShare: totalValue ? smeValue / totalValue : 0,
        contractsWon: contractsWon, contractsLet: contractsLet,
        retention: retention, retainedExtra: retainedExtra, income: income,
        localValue: income + smeValue + retainedExtra,
      });
    }
    events.sort(function (a, b) { return a.t - b.t; });

    // ---------- gates & score ----------
    const m6 = months[Math.min(5, months.length - 1)], m12 = months[Math.min(11, months.length - 1)], mH = months[months.length - 1];
    function grade(ratio) { return ratio >= 1 ? 'pass' : ratio >= 0.85 ? 'risk' : 'fail'; }
    const g1parts = [mou <= P.tMou ? 1 : P.tMou / mou, m6.residents / P.tResidents, m6.smes / P.tSMEs];
    const g1 = grade(Math.min.apply(null, g1parts));
    // Gate 2 (Month 12): few graduates have had a full 6 months by then, so the
    // placement check uses completers certified at least 3 months earlier and
    // a pro-rata threshold (60% of the 6-month target).
    const cr12 = m12.certRate == null ? 0 : m12.certRate;
    const early = residents.filter(function (r) { return r.certOk && r.cert <= 12 - 3; });
    const pr12 = early.length ? early.filter(function (r) { return r.placed >= 0 && r.placed < 12; }).length / early.length : 0;
    const g2 = grade(Math.min(cr12 / P.tCert, pr12 / (P.tPlace * 0.6)));
    const tCertN = Math.round(P.enrolTarget * P.tCert), tPlaceN = Math.round(tCertN * P.tPlace);
    const comp = {
      o1: Math.min(1, Math.min.apply(null, g1parts)),
      o2: Math.min(1, (Math.min(1, mH.enrolled / P.enrolTarget) + Math.min(1, mH.certified / tCertN) + Math.min(1, mH.placed / tPlaceN)) / 3),
      o3: Math.min(1, mH.smeShare / P.tSmeShare),
      o4: Math.min(1, (mH.retention - P.baseRetention) / Math.max(0.01, P.retentionUplift * 0.6 || 0.01)),
    };
    const ratios = {
      o1: Math.min.apply(null, g1parts),
      o2: (mH.enrolled / P.enrolTarget + mH.certified / tCertN + mH.placed / tPlaceN) / 3,
      o3: mH.smeShare / P.tSmeShare,
      o4: (mH.retention - P.baseRetention) / Math.max(0.01, P.retentionUplift * 0.6 || 0.01),
    };
    const cap = function (x) { return clamp(x, 0, 1.5); };
    const index = Math.round(100 * (0.2 * cap(ratios.o1) + 0.35 * cap(ratios.o2) + 0.3 * cap(ratios.o3) + 0.15 * cap(ratios.o4)));
    const score = Math.round(100 * (0.2 * comp.o1 + 0.35 * comp.o2 + 0.3 * comp.o3 + 0.15 * comp.o4));
    const g3 = score >= 85 && g1 !== 'fail' && g2 !== 'fail' ? 'pass' : score >= 60 ? 'risk' : 'fail';
    const verdict = g3 === 'pass' ? 'SCALE UP' : g3 === 'risk' ? 'REDESIGN' : 'STOP';
    return {
      P: P, seed: seed, months: months, events: events, residents: residents, smes: smes, cohorts: cohorts,
      mou: mou, gates: { g1: g1, g2: g2, g3: g3 }, gateData: { cr12: cr12, pr12: pr12, early: early.length }, comp: comp, ratios: ratios, index: index, score: score, verdict: verdict,
      targets: { certN: tCertN, placeN: tPlaceN },
    };
  }

  // ---------- many runs ----------
  function quantile(arr, q) { const a = arr.slice().sort(function (x, y) { return x - y; }); const i = (a.length - 1) * q; const lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); }
  function monteCarlo(P, n, seed0) {
    const runs = [];
    for (let i = 0; i < n; i++) runs.push(run(P, (seed0 || 1000) + i * 7919));
    const H = runs[0].months.length;
    const fan = {};
    ['placed', 'certified', 'smeShare', 'smeValue', 'retention', 'localValue'].forEach(function (k) {
      fan[k] = [];
      for (let t = 0; t < H; t++) {
        const xs = runs.map(function (r) { return r.months[t][k]; });
        fan[k].push({ t: t + 1, p10: quantile(xs, 0.1), p50: quantile(xs, 0.5), p90: quantile(xs, 0.9) });
      }
    });
    const cnt = function (f) { return runs.filter(f).length / n; };
    return {
      n: n, runs: runs, fan: fan,
      pG1: cnt(function (r) { return r.gates.g1 === 'pass'; }),
      pG2: cnt(function (r) { return r.gates.g2 === 'pass'; }),
      pScale: cnt(function (r) { return r.verdict === 'SCALE UP'; }),
      pRedesign: cnt(function (r) { return r.verdict === 'REDESIGN'; }),
      pStop: cnt(function (r) { return r.verdict === 'STOP'; }),
      scores: runs.map(function (r) { return r.score; }),
      placedFinal: runs.map(function (r) { return r.months[H - 1].placed; }),
      shareFinal: runs.map(function (r) { return r.months[H - 1].smeShare; }),
      meanScore: runs.reduce(function (a, r) { return a + r.score; }, 0) / n,
      meanIndex: runs.reduce(function (a, r) { return a + r.index; }, 0) / n,
      meanPlaced: runs.reduce(function (a, r) { return a + r.months[H - 1].placed; }, 0) / n,
      meanShare: runs.reduce(function (a, r) { return a + r.months[H - 1].smeShare; }, 0) / n,
    };
  }

  // One-at-a-time sensitivity: each driver at its low and high bound.
  const SENS_KEYS = ['commitment', 'outreach', 'certRate', 'fundingCover', 'placeRate', 'automation', 'lotSplit', 'tenderReady', 'winRate', 'delayMonths', 'retentionUplift', 'radiusKm'];
  function sensitivity(P, n) {
    n = n || 60;
    const base = monteCarlo(P, n, 4242).meanIndex;
    return SENS_KEYS.map(function (k) {
      const d = PARAMS.find(function (x) { return x.key === k; });
      const span = (d.max - d.min) * 0.25;
      const lo = Object.assign({}, P); lo[k] = clamp(P[k] - span, d.min, d.max);
      const hi = Object.assign({}, P); hi[k] = clamp(P[k] + span, d.min, d.max);
      const mLo = monteCarlo(lo, n, 4242), mHi = monteCarlo(hi, n, 4242); const sLo = mLo.meanIndex, sHi = mHi.meanIndex;
      return { key: k, label: d.label, lo: lo[k], hi: hi[k], sLo: sLo, sHi: sHi, placedLo: mLo.meanPlaced, placedHi: mHi.meanPlaced, shareLo: mLo.meanShare, shareHi: mHi.meanShare, swing: Math.abs(sHi - sLo), base: base };
    }).sort(function (a, b) { return b.swing - a.swing; });
  }

  const api = { rng: rng, run: run, monteCarlo: monteCarlo, sensitivity: sensitivity, PARAMS: PARAMS, REPORT_DEFAULTS: REPORT_DEFAULTS, PRESETS: PRESETS, defaultsFor: defaultsFor, quantile: quantile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ACEEZSim = api;
})(this);
