(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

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
  };

  const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  function num(field, fallback = 0) {
    const raw = inputs[field].value.trim();
    if (raw === "") return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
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
      label.textContent = r.label;

      const track = document.createElement("div");
      track.className = "chart-bar-track";
      const fill = document.createElement("div");
      fill.className = "chart-bar-fill";
      const pct = Math.max(0, Math.min(100, (r.value / max) * 100));
      fill.style.width = pct + "%";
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
    const average = (dcfValue + marketValue + assetValue) / 3;

    $("val-dcf").textContent = currency.format(dcfValue);
    $("val-multiple").textContent = currency.format(marketValue);
    $("val-asset").textContent = currency.format(assetValue);
    $("val-average").textContent = currency.format(average);

    const name = inputs.businessName.value.trim();
    $("resultsHeading").textContent = name ? `Valuation Results — ${name}` : "Valuation Results";

    renderChart([
      { label: "DCF", value: dcfValue },
      { label: "Market Multiple", value: marketValue },
      { label: "Asset-Based", value: assetValue },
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

  $("calculateBtn").addEventListener("click", calculate);
  $("resetBtn").addEventListener("click", reset);

  document.querySelectorAll(".input-panel input").forEach((el) => {
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        calculate();
      }
    });
  });
})();
