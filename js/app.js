(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "businessValuationScenarios";

  const inputs = {
    businessName: $("businessName"),
    annualRevenue: $("annualRevenue"),
    netIncome: $("netIncome"),
    ebitda: $("ebitda"),
    totalAssets: $("totalAssets"),
    totalLiabilities: $("totalLiabilities"),
    growthRate: $("growthRate"),
    discountRate: $("discountRate"),
    terminalGrowth: $("terminalGrowth"),
    projectionYears: $("projectionYears"),
    ebitdaMultiple: $("ebitdaMultiple"),
    weightDcf: $("weightDcf"),
    weightMultiple: $("weightMultiple"),
    weightAsset: $("weightAsset"),
  };

  const scenarioNameInput = $("scenarioName");
  const scenarioSelect = $("scenarioSelect");

  const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  const dateFormatter = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  });

  function num(field, fallback = 0) {
    const raw = inputs[field].value.trim();
    if (raw === "") return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
  }

  function pct(weight) {
    return `${Math.round(weight * 100)}%`;
  }

  function normalizeWeights(wDcf, wMultiple, wAsset) {
    const raw = [wDcf, wMultiple, wAsset].map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
    const sum = raw.reduce((a, b) => a + b, 0);
    if (sum <= 0) return [1 / 3, 1 / 3, 1 / 3];
    return raw.map((w) => w / sum);
  }

  function calculateDCF({ ebitda, netIncome, growthRate, discountRate, terminalGrowth, years }) {
    const baseCashFlow = ebitda > 0 ? ebitda : netIncome;
    const g = growthRate / 100;
    const r = discountRate / 100;
    const tg = terminalGrowth / 100;

    if (r <= tg) {
      throw new Error("Discount rate must be greater than the terminal growth rate.");
    }

    const rows = [];
    let pvSum = 0;
    let lastCashFlow = baseCashFlow;

    for (let year = 1; year <= years; year++) {
      lastCashFlow = baseCashFlow * Math.pow(1 + g, year);
      const pv = lastCashFlow / Math.pow(1 + r, year);
      pvSum += pv;
      rows.push({ year, cashFlow: lastCashFlow, pv });
    }

    const terminalValue = (lastCashFlow * (1 + tg)) / (r - tg);
    const pvTerminalValue = terminalValue / Math.pow(1 + r, years);

    const totalValue = pvSum + pvTerminalValue;

    return { totalValue, rows, terminalValue, pvTerminalValue };
  }

  function calculateMarketMultiple({ ebitda, multiple }) {
    return ebitda * multiple;
  }

  function calculateAssetBased({ totalAssets, totalLiabilities }) {
    return totalAssets - totalLiabilities;
  }

  function renderChart(results) {
    const chart = $("chart");
    chart.innerHTML = "";
    const max = Math.max(...results.map((r) => r.value), 1);

    results.forEach((r) => {
      const row = document.createElement("div");
      row.className = "chart-row";

      const label = document.createElement("span");
      label.textContent = `${r.label} (${pct(r.weight)})`;

      const track = document.createElement("div");
      track.className = "chart-bar-track";
      const fill = document.createElement("div");
      fill.className = "chart-bar-fill";
      const barPct = Math.max(0, Math.min(100, (r.value / max) * 100));
      fill.style.width = barPct + "%";
      track.appendChild(fill);

      const valueEl = document.createElement("span");
      valueEl.textContent = currency.format(r.value);
      valueEl.style.textAlign = "right";

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(valueEl);
      chart.appendChild(row);
    });
  }

  function renderDcfTable(rows) {
    const tbody = document.querySelector("#dcfTable tbody");
    tbody.innerHTML = "";
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${row.year}</td><td>${currency.format(row.cashFlow)}</td><td>${currency.format(row.pv)}</td>`;
      tbody.appendChild(tr);
    });
  }

  function setError(message) {
    $("errorMsg").textContent = message || "";
  }

  function setScenarioMsg(message) {
    $("scenarioMsg").textContent = message || "";
  }

  function calculate() {
    setError("");

    const values = {
      annualRevenue: num("annualRevenue"),
      netIncome: num("netIncome"),
      ebitda: num("ebitda"),
      totalAssets: num("totalAssets"),
      totalLiabilities: num("totalLiabilities"),
      growthRate: num("growthRate"),
      discountRate: num("discountRate"),
      terminalGrowth: num("terminalGrowth"),
      years: num("projectionYears", 5),
      multiple: num("ebitdaMultiple"),
      weightDcf: num("weightDcf", 1),
      weightMultiple: num("weightMultiple", 1),
      weightAsset: num("weightAsset", 1),
    };

    for (const [key, val] of Object.entries(values)) {
      if (Number.isNaN(val)) {
        setError(`Please enter a valid number for "${key}".`);
        return;
      }
    }

    if (values.ebitda <= 0 && values.netIncome <= 0) {
      setError("Please enter either EBITDA or Net Income (greater than zero) to run a valuation.");
      return;
    }

    if (values.discountRate <= 0) {
      setError("Discount rate must be greater than zero.");
      return;
    }

    if (values.years <= 0) {
      setError("Projection period must be at least 1 year.");
      return;
    }

    let dcfResult;
    try {
      dcfResult = calculateDCF({
        ebitda: values.ebitda,
        netIncome: values.netIncome,
        growthRate: values.growthRate,
        discountRate: values.discountRate,
        terminalGrowth: values.terminalGrowth,
        years: values.years,
      });
    } catch (err) {
      setError(err.message);
      return;
    }

    const multipleBase = values.ebitda > 0 ? values.ebitda : values.netIncome;
    const marketValue = calculateMarketMultiple({ ebitda: multipleBase, multiple: values.multiple });
    const assetValue = calculateAssetBased(values);
    const dcfValue = dcfResult.totalValue;

    const weights = normalizeWeights(values.weightDcf, values.weightMultiple, values.weightAsset);
    const weightedAverage = dcfValue * weights[0] + marketValue * weights[1] + assetValue * weights[2];

    const weightsEntered = ["weightDcf", "weightMultiple", "weightAsset"].some(
      (id) => inputs[id].value.trim() !== ""
    );

    $("val-dcf").textContent = currency.format(dcfValue);
    $("val-multiple").textContent = currency.format(marketValue);
    $("val-asset").textContent = currency.format(assetValue);
    $("val-average").textContent = currency.format(weightedAverage);

    if (weightsEntered) {
      $("averageHeading").textContent = "Weighted Average Estimated Value";
      $("averageDesc").textContent =
        `Weighted using DCF ${pct(weights[0])}, Market Multiple ${pct(weights[1])}, ` +
        `Asset-Based ${pct(weights[2])}. Adjust the weights in "Valuation Weighting" to fit this business.`;
    } else {
      $("averageHeading").textContent = "Average Estimated Value";
      $("averageDesc").textContent =
        "Equal-weighted average of the three methods above. Set custom weights under " +
        '"Valuation Weighting" to emphasize the method most appropriate for this business.';
    }

    const name = inputs.businessName.value.trim();
    $("resultsHeading").textContent = name ? `Valuation Results — ${name}` : "Valuation Results";
    $("printSubheading").textContent = `Report generated ${dateFormatter.format(new Date())}`;

    renderChart([
      { label: "DCF", value: dcfValue, weight: weights[0] },
      { label: "Market Multiple", value: marketValue, weight: weights[1] },
      { label: "Asset-Based", value: assetValue, weight: weights[2] },
    ]);

    renderDcfTable(dcfResult.rows);

    $("resultsPanel").hidden = false;
    $("resultsPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function reset() {
    Object.values(inputs).forEach((el) => (el.value = ""));
    setError("");
    $("resultsPanel").hidden = true;
  }

  // --- Saved scenarios (persisted in localStorage) ---

  function getScenarios() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      return [];
    }
  }

  function persistScenarios(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (err) {
      setScenarioMsg("Could not save — browser storage is unavailable.");
    }
  }

  function renderScenarioOptions(selectedId) {
    const scenarios = getScenarios().slice().sort((a, b) => a.name.localeCompare(b.name));
    scenarioSelect.innerHTML = "";

    if (scenarios.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "-- No scenarios saved --";
      scenarioSelect.appendChild(opt);
      scenarioSelect.disabled = true;
      return;
    }

    scenarioSelect.disabled = false;
    scenarios.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      scenarioSelect.appendChild(opt);
    });

    if (selectedId) scenarioSelect.value = selectedId;
  }

  function saveScenario() {
    const name = scenarioNameInput.value.trim();
    if (!name) {
      setScenarioMsg("Enter a name to save this scenario.");
      return;
    }

    const data = {};
    Object.keys(inputs).forEach((key) => {
      data[key] = inputs[key].value;
    });

    const scenarios = getScenarios();
    const existingIndex = scenarios.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
    const record = {
      id: existingIndex >= 0 ? scenarios[existingIndex].id : `scn_${Date.now()}`,
      name,
      savedAt: new Date().toISOString(),
      data,
    };

    if (existingIndex >= 0) {
      scenarios[existingIndex] = record;
    } else {
      scenarios.push(record);
    }

    persistScenarios(scenarios);
    renderScenarioOptions(record.id);
    scenarioNameInput.value = "";
    setScenarioMsg(`Saved "${name}".`);
  }

  function loadScenario() {
    const id = scenarioSelect.value;
    if (!id) {
      setScenarioMsg("Select a scenario to load.");
      return;
    }

    const record = getScenarios().find((s) => s.id === id);
    if (!record) {
      setScenarioMsg("That scenario could not be found.");
      return;
    }

    Object.keys(inputs).forEach((key) => {
      if (record.data[key] !== undefined) inputs[key].value = record.data[key];
    });

    setError("");
    setScenarioMsg(`Loaded "${record.name}".`);
  }

  function deleteScenario() {
    const id = scenarioSelect.value;
    if (!id) {
      setScenarioMsg("Select a scenario to delete.");
      return;
    }

    const scenarios = getScenarios();
    const record = scenarios.find((s) => s.id === id);
    persistScenarios(scenarios.filter((s) => s.id !== id));
    renderScenarioOptions();
    setScenarioMsg(record ? `Deleted "${record.name}".` : "Scenario deleted.");
  }

  // --- PDF export (browser print-to-PDF) ---

  let detailsWasOpen = false;
  const breakdownEl = document.querySelector(".breakdown");

  window.addEventListener("beforeprint", () => {
    if (breakdownEl) {
      detailsWasOpen = breakdownEl.open;
      breakdownEl.open = true;
    }
  });

  window.addEventListener("afterprint", () => {
    if (breakdownEl) breakdownEl.open = detailsWasOpen;
  });

  function exportPdf() {
    window.print();
  }

  // --- Wiring ---

  $("calculateBtn").addEventListener("click", calculate);
  $("resetBtn").addEventListener("click", reset);
  $("saveScenarioBtn").addEventListener("click", saveScenario);
  $("loadScenarioBtn").addEventListener("click", loadScenario);
  $("deleteScenarioBtn").addEventListener("click", deleteScenario);
  $("exportPdfBtn").addEventListener("click", exportPdf);

  document.querySelectorAll(".input-panel input[type='number'], .input-panel input[type='text']:not(#scenarioName)").forEach((el) => {
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        calculate();
      }
    });
  });

  scenarioNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveScenario();
    }
  });

  renderScenarioOptions();
})();
