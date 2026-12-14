# Guided phase-estimation teaching

The guided interface connects the existing calculation workspace to a four-step
ideal single-qubit phase lesson. It does not replace the research calculation
controls with fixed experiments.

## Setup

Use Python 3.10+ and a working QuanEstimation installation with its compatible
Julia runtime. The teaching API uses Pydantic 2 models.

```sh
python -m pip install -r requirements-teaching.txt
cd src
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

QuanEstimation's Julia setup may require additional installation steps; follow
the QuanEstimation documentation. No Python environment, Julia distribution,
package depot, personal learning notes or experiment exports are bundled here.

## Routes and lesson scope

| Route | Content |
| --- | --- |
| `/` | Principles and simulation entrances |
| `/?mode=principles` | Four-case overview |
| `/?mode=case1` or `/?mode=teaching` | Original four-step single-qubit interaction |
| `/?mode=mz` | Mach-Zehnder case outline |
| `/?mode=nv` | NV single-spin case outline |
| `/?mode=real-nv` | Experimental NV case outline |
| `/research` | Existing complete six-module calculation workspace |

The four steps are preparation/encoding, measurement choice, repeated
measurement, and information/precision. The teaching parameter is phase in
radians; controls display degrees. The research single-qubit calculation
estimates angular frequency, related to phase by theta = omega * t only with
the corresponding dynamics and assumptions.

The teaching model calls QuanEstimation's QFIM/CFIM. Zero-probability boundary
points are distinguished from regular local Cramer-Rao bounds. Hidden practice
phases stay server-side until submission. Practice records are process-local,
limited to 256 records, expire after one hour and are cleared on restart.

The MZ and NV pages are navigation and learning outlines. No dedicated MZ/NV
solver, actual NV data, student accounts, grading database or desktop package
is included. Existing research output and calculation controls remain accessible.

The research single-qubit plot also carries the current omega, damping and
terminal-time settings. Its zero-damping fixed-X CFI uses the analytic
continuous-limit t-squared value to avoid numerical spikes at zero probability.

## Checks

From the repository root with the Python/Julia dependencies configured:

```sh
PYTHONPATH=src python -m unittest discover -s tests -v
```

On PowerShell, set `$env:PYTHONPATH = 'src'` before the unittest command.

For browser checks, install Playwright separately, start the application and run:

```sh
npm install --no-save playwright
npx playwright install chromium
node tests/check_browser.cjs
node tests/check_case_navigation.cjs
```

`QE_TEST_URL` selects a running server (default `http://127.0.0.1:8001`).
`QE_BROWSER_PATH` selects an existing Chromium/Chrome executable if needed;
otherwise Playwright uses its installed browser. `PLAYWRIGHT_MODULE` can select
an existing Playwright installation. Screenshots and reports go to the ignored
`verification` directory.
