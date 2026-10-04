"""Small stdlib-only A5 exercise; defaults to learner, never silently falls back."""
import argparse
import importlib.util
from pathlib import Path
import unittest

parser = argparse.ArgumentParser()
parser.add_argument("--implementation", choices=("learner", "reference"), default="learner")
args = parser.parse_args()
folder = "solution" if args.implementation == "reference" else "starter"
spec = importlib.util.spec_from_file_location("exercise_metrics", Path(__file__).parent / folder / "metrics.py")
metrics = importlib.util.module_from_spec(spec)
spec.loader.exec_module(metrics)


class MetricsTests(unittest.TestCase):
    def test_recall_deduplicates_and_limits(self):
        self.assertEqual(metrics.recall_at_k(["a", "a", "b"], ["x", "a", "a", "b"], 3), 0.5)

    def test_no_truth_is_not_a_zero_recall(self):
        self.assertIsNone(metrics.recall_at_k([], ["a"]))

    def test_unknown_cost_is_not_zero(self):
        self.assertEqual(metrics.cost_summary([{"costMicros": 12, "costStatus": "settled"},
                                               {"costMicros": None, "costStatus": "unknown"}]),
                         {"knownCostMicros": 12, "unknownCalls": 1, "totalCostMicros": None})

    def test_known_cost_total(self):
        self.assertEqual(metrics.cost_summary([{"costMicros": 12}, {"costMicros": 0}])["totalCostMicros"], 12)

    def test_bool_not_integer(self):
        with self.assertRaises(ValueError):
            metrics.cost_summary([{"costMicros": True}])
        with self.assertRaises(ValueError):
            metrics.recall_at_k(["a"], ["a"], True)


if __name__ == "__main__":
    unittest.main(argv=[__file__])
