"""Synthetic evaluator regression tests; not independent validation."""
import unittest
from validate_browser_speed import evaluate
BUILD="a"*40
def dataset():
    refs={}; preds={}
    for i in range(30):
        key=f"s{i}"
        refs[key]={"participant":f"p{i%10}","provenance":"synthetic","kind":"measured-goal",
                   "reference_method":"independent_side_camera","reference_independent":True,"real_time":True,
                   "distance_m":20,"elapsed_s":.8,"distance_uncertainty_m":.01,"time_uncertainty_s":.02}
        preds[key]={"build":BUILD,"displayed_speed_kmh":90}
    for i in range(5):
        refs[f"c{i}"]={"participant":"p0","provenance":"synthetic","kind":"abstain"}
        preds[f"c{i}"]={"build":BUILD,"displayed_speed_kmh":None}
    return refs,preds
class TestBrowserSpeed(unittest.TestCase):
    def test_fixture_cannot_validate(self):
        r,p=dataset();v=evaluate(r,p,set(),BUILD)
        self.assertEqual(v["mae_kmh"],0);self.assertEqual(v["coverage"],1)
        self.assertEqual(v["status"],"not-validated");self.assertFalse(v["prediction_eligible"])
    def test_missing_and_false_speed(self):
        r,p=dataset()
        for i in range(7): del p[f"s{i}"]
        p["c0"]["displayed_speed_kmh"]=100
        v=evaluate(r,p,set(),BUILD)
        self.assertFalse(v["gates"]["coverage"]);self.assertEqual(v["failed_controls"],1)
    def test_leakage_and_mismatched_measurement(self):
        r,p=dataset()
        with self.assertRaises(ValueError): evaluate(r,p,{"p0"},BUILD)
        r["s0"]["reference_method"]="radar_peak"
        with self.assertRaises(ValueError): evaluate(r,p,set(),BUILD)
    def test_bias_and_precision(self):
        r,p=dataset()
        p["s0"]["displayed_speed_kmh"]=45
        self.assertAlmostEqual(evaluate(r,p,set(),BUILD)["mae_kmh"],1.5)
        r["s0"]["time_uncertainty_s"]=.1
        self.assertFalse(evaluate(r,p,set(),BUILD)["gates"]["reference_precision"])
    def test_mixed_build(self):
        r,p=dataset();p["s1"]["build"]="b"*40
        with self.assertRaises(ValueError): evaluate(r,p,set(),BUILD)
if __name__=="__main__": unittest.main()
