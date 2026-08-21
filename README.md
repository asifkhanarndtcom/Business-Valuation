# Business Valuation Calculator

A simple, dependency-free web app for estimating the value of a business using three standard valuation methods:

1. **Discounted Cash Flow (DCF)** — projects future cash flows (based on EBITDA or Net Income) at a given growth rate, discounts them to present value using a discount rate (WACC), and adds a discounted terminal value (Gordon Growth Model).
2. **Market / EBITDA Multiple** — applies an industry-comparable EV/EBITDA multiple to the business's EBITDA.
3. **Asset-Based (Net Asset Value)** — Total Assets minus Total Liabilities.

The app also shows a simple average of the three estimates and a bar-chart comparison.

## Running it

No build step or server required — it's plain HTML/CSS/JS.

```bash
open index.html        # macOS
xdg-open index.html    # Linux
```

Or serve it locally:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project structure

```
index.html       Markup and input form
css/styles.css   Styling
js/app.js        Valuation logic and rendering
```

## Disclaimer

This tool produces illustrative estimates for educational purposes and does not constitute financial, tax, or investment advice.
