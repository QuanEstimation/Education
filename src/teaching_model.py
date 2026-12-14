"""Ideal single-qubit teaching model; the parameter derivative is with respect to radians.

The research simulation in quantum_estimation.py remains independent and unchanged.
Both paths use the installed QuanEstimation information routines.
"""

from collections import OrderedDict
from functools import lru_cache
from math import isfinite
from secrets import randbelow, token_urlsafe
from threading import RLock
from time import monotonic

import numpy as np


PAULI = {
    "X": np.array([[0, 1], [1, 0]], dtype=complex),
    "Y": np.array([[0, -1j], [1j, 0]], dtype=complex),
    "Z": np.array([[1, 0], [0, -1]], dtype=complex),
}
LABELS = {"X": ["+", "−"], "Y": ["+y", "−y"], "Z": ["0", "1"]}


@lru_cache(maxsize=1)
def information_engine():
    # Importing this package starts its Python/Julia bridge. The launcher supplies
    # the isolated, bundled environment; never install or upgrade dependencies here.
    from quanestimation import CFIM, QFIM

    return CFIM, QFIM


def _validate_angles(phase_deg, alpha_deg):
    if not isfinite(phase_deg) or not isfinite(alpha_deg):
        raise ValueError("角度必须是有限数值。")
    if not 0 <= phase_deg <= 360 or not 0 <= alpha_deg <= 180:
        raise ValueError("相位范围为 0–360°，制备角范围为 0–180°。")


def quantum_state(phase_deg=45.0, alpha_deg=90.0):
    _validate_angles(phase_deg, alpha_deg)
    phase, alpha = np.deg2rad([phase_deg, alpha_deg])
    psi = np.array([np.cos(alpha / 2), np.exp(1j * phase) * np.sin(alpha / 2)])
    dpsi = np.array([0, 1j * psi[1]])
    rho = np.outer(psi, psi.conj())
    drho = np.outer(dpsi, psi.conj()) + np.outer(psi, dpsi.conj())
    return psi, rho, drho


def outcome_probability(phase_deg, alpha_deg, basis):
    _, rho, _ = quantum_state(phase_deg, alpha_deg)
    if basis not in PAULI:
        raise ValueError("测量基底必须为 X、Y 或 Z。")
    projector = (np.eye(2) + PAULI[basis]) / 2
    return float(np.clip(np.trace(rho @ projector).real, 0, 1))


def evaluate(phase_deg=45.0, alpha_deg=90.0, basis="X", trials=100):
    if basis not in PAULI:
        raise ValueError("测量基底必须为 X、Y 或 Z。")
    if not isinstance(trials, int) or not 1 <= trials <= 10000:
        raise ValueError("测量次数必须为 1–10000 的整数。")
    psi, rho, drho = quantum_state(phase_deg, alpha_deg)
    CFIM, QFIM = information_engine()
    qfi = max(0.0, float(QFIM(rho, [drho], LDtype="SLD", eps=1e-12)))
    if qfi < 1e-12:
        qfi = 0.0
    measurements = {}
    for name, pauli in PAULI.items():
        plus = (np.eye(2) + pauli) / 2
        minus = np.eye(2) - plus
        p = float(np.clip(np.trace(rho @ plus).real, 0, 1))
        derivative = float(np.trace(drho @ plus).real)
        if qfi == 0:
            cfi, limit, status = 0.0, None, "no_phase_information"
        elif min(p, 1 - p) < 1e-10 and name != "Z":
            # At a zero-probability point, the ordinary CFI/CRB regularity
            # conditions must not be replaced by an unlabelled 0/0 convention.
            equatorial = abs(alpha_deg - 90) < 1e-10
            phase = np.deg2rad(phase_deg)
            at_extremum = abs(np.sin(phase) if name == "X" else np.cos(phase)) < 1e-10
            cfi, limit = None, (1.0 if equatorial else None)
            status = "zero_probability_boundary" if equatorial and at_extremum else "near_zero_probability"
        else:
            cfi = max(0.0, float(CFIM(rho, [drho], M=[plus, minus], eps=1e-14)))
            if cfi < 1e-12:
                cfi = 0.0
            limit = None
            status = "regular" if cfi > 0 else "zero_local_information"
        crb = 1 / np.sqrt(trials * cfi) if cfi is not None and cfi > 0 else None
        measurements[name] = {
            "labels": LABELS[name], "probabilities": [p, 1 - p],
            "probability_derivatives": [derivative, -derivative],
            "cfi": cfi, "cfi_limit": limit, "status": status,
            "standard_deviation_bound_rad": float(crb) if crb is not None else None,
        }
    bloch = [float(np.trace(rho @ PAULI[name]).real) for name in ["X", "Y", "Z"]]
    return {
        "model": "ideal_single_qubit_phase", "parameter": "phase", "parameter_unit": "rad",
        "engine": "QuanEstimation", "phase_deg": float(phase_deg), "alpha_deg": float(alpha_deg),
        "trials": trials, "basis": basis,
        "amplitudes": [{"real": float(v.real), "imag": float(v.imag)} for v in psi],
        "bloch": bloch, "qfi": qfi, "measurements": measurements,
        "quantum_standard_deviation_bound_rad": float(1 / np.sqrt(trials * qfi)) if qfi > 0 else None,
    }


class ExperimentStore:
    """Short-lived practice records; hidden phases are never returned before reveal."""

    def __init__(self, lifetime=3600, capacity=256):
        self.lifetime, self.capacity = lifetime, capacity
        self.records = OrderedDict()
        self.lock = RLock()

    def _cleanup(self):
        now = monotonic()
        expired = [key for key, value in self.records.items() if now - value["created"] > self.lifetime]
        for key in expired:
            del self.records[key]

    def create(self, alpha_deg=90.0):
        _validate_angles(0, alpha_deg)
        with self.lock:
            self._cleanup()
            while len(self.records) >= self.capacity:
                self.records.popitem(last=False)
            token = token_urlsafe(24)
            self.records[token] = {
                "phase_deg": randbelow(360000) / 1000, "alpha_deg": float(alpha_deg),
                "created": monotonic(), "counts": {b: [0, 0] for b in PAULI},
            }
            return {"token": token, "alpha_deg": float(alpha_deg), "hidden": True}

    def _get(self, token):
        self._cleanup()
        if token not in self.records:
            raise KeyError("练习已过期，请点击“新建一轮练习”。")
        return self.records[token]

    def sample(self, basis, count, *, phase_deg=45.0, alpha_deg=90.0, token=None):
        if basis not in PAULI or not isinstance(count, int) or not 1 <= count <= 10000:
            raise ValueError("请检查基底与测量次数。")
        with self.lock:
            record = self._get(token) if token else None
            if record:
                phase_deg, alpha_deg = record["phase_deg"], record["alpha_deg"]
            p = outcome_probability(phase_deg, alpha_deg, basis)
            outcomes = np.random.default_rng().random(count) < p
            plus = int(outcomes.sum())
            result = {"basis": basis, "count": count, "plus": plus, "minus": count - plus,
                      "frequency": plus / count, "last_outcomes": outcomes[-100:].astype(int).tolist()}
            if record:
                record["counts"][basis][0] += plus
                record["counts"][basis][1] += count - plus
                result["totals"] = {name: {"plus": v[0], "minus": v[1]} for name, v in record["counts"].items()}
            else:
                result["theoretical_probability"] = p
            return result

    def reveal(self, token, guess_deg):
        if not isfinite(guess_deg) or not 0 <= guess_deg <= 360:
            raise ValueError("估计值应在 0–360° 之间。")
        with self.lock:
            record = self._get(token)
            phase = record["phase_deg"]
            error = abs((guess_deg - phase + 180) % 360 - 180)
            return {"phase_deg": phase, "guess_deg": guess_deg, "circular_error_deg": error,
                    "alpha_deg": record["alpha_deg"]}


experiments = ExperimentStore()
