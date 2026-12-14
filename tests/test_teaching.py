"""Physics and practice-data checks. Run from the project with run_checks.bat."""

import unittest
import numpy as np

from teaching_model import ExperimentStore, evaluate, outcome_probability, quantum_state


class TeachingPhysicsTests(unittest.TestCase):
    def test_state_is_physical_and_derivative_matches_finite_difference(self):
        for alpha in [0, 30, 90, 150, 180]:
            _, rho, drho = quantum_state(47, alpha)
            self.assertAlmostEqual(np.trace(rho).real, 1)
            self.assertGreaterEqual(np.linalg.eigvalsh(rho).min(), -1e-12)
            h = 1e-5
            derivative = (quantum_state(47 + np.rad2deg(h), alpha)[1] -
                          quantum_state(47 - np.rad2deg(h), alpha)[1]) / (2 * h)
            np.testing.assert_allclose(drho, derivative, atol=1e-9)

    def test_library_fisher_information_matches_independent_analytic_benchmark(self):
        for alpha in [0, 30, 90, 150, 180]:
            for phase in [17, 45, 83, 223]:
                a, t = np.deg2rad([alpha, phase])
                result = evaluate(phase, alpha, "X", 100)
                self.assertAlmostEqual(result["qfi"], np.sin(a) ** 2, places=9)
                for basis, r, dp in [("X", np.sin(a)*np.cos(t), -np.sin(a)*np.sin(t)/2),
                                     ("Y", np.sin(a)*np.sin(t), np.sin(a)*np.cos(t)/2),
                                     ("Z", np.cos(a), 0)]:
                    p = (1+r)/2
                    m = result["measurements"][basis]
                    self.assertAlmostEqual(m["probabilities"][0], p, places=10)
                    expected = dp*dp/(p*(1-p)) if 1e-10 < p < 1-1e-10 else 0
                    self.assertAlmostEqual(m["cfi"], expected, places=8)
                    self.assertLessEqual(m["cfi"], result["qfi"] + 1e-9)

    def test_zero_probability_is_distinguished_from_regular_crb(self):
        m = evaluate(0, 90)["measurements"]["X"]
        self.assertEqual(m["status"], "zero_probability_boundary")
        self.assertIsNone(m["cfi"])
        self.assertEqual(m["cfi_limit"], 1)
        self.assertIsNone(m["standard_deviation_bound_rad"])
        near = evaluate(0, 89.999)["measurements"]["X"]
        self.assertEqual(near["status"], "near_zero_probability")
        self.assertIsNone(near["cfi_limit"])
        self.assertEqual(evaluate(45)["measurements"]["Z"]["cfi"], 0)

    def test_shot_number_scaling_and_periodicity(self):
        a = evaluate(45, 90, "X", 100)["measurements"]["X"]
        b = evaluate(45, 90, "X", 400)["measurements"]["X"]
        self.assertAlmostEqual(a["standard_deviation_bound_rad"], .1)
        self.assertAlmostEqual(b["standard_deviation_bound_rad"], .05)
        for basis in ["X", "Y", "Z"]:
            self.assertAlmostEqual(outcome_probability(0, 90, basis), outcome_probability(360, 90, basis))

    def test_sampling_deterministic_endpoints_and_hidden_phase(self):
        store = ExperimentStore()
        self.assertEqual(store.sample("Y", 100, phase_deg=90)["plus"], 100)
        self.assertEqual(store.sample("Y", 100, phase_deg=270)["plus"], 0)
        experiment = store.create()
        self.assertNotIn("phase_deg", experiment)
        sample = store.sample("X", 100, token=experiment["token"])
        self.assertNotIn("phase_deg", sample)
        self.assertNotIn("theoretical_probability", sample)
        self.assertEqual(sample["plus"] + sample["minus"], 100)
        store.sample("X", 10, token=experiment["token"])
        totals = store.records[experiment["token"]]["counts"]["X"]
        self.assertEqual(sum(totals), 110)
        store.records[experiment["token"]]["phase_deg"] = 359
        self.assertAlmostEqual(store.reveal(experiment["token"], 1)["circular_error_deg"], 2)

    def test_expired_session_requires_new_experiment(self):
        store = ExperimentStore(lifetime=1)
        token = store.create()["token"]
        store.records[token]["created"] -= 2
        with self.assertRaises(KeyError):
            store.sample("X", 10, token=token)


if __name__ == "__main__":
    unittest.main()
