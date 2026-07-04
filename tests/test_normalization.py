import unittest

from keltech_importer.normalization import (
    normalize_funding,
    normalize_status,
    normalize_unit_id,
)


class NormalizationTests(unittest.TestCase):
    def test_normalizes_stray_punctuation_between_tower_and_flat(self):
        self.assertEqual(normalize_unit_id("K2.-1203A"), "K2-1203A")
        self.assertEqual(normalize_unit_id(" k2 . - 1203a "), "K2-1203A")

    def test_preserves_normal_unit_ids(self):
        self.assertEqual(normalize_unit_id("K1-102"), "K1-102")
        self.assertEqual(normalize_unit_id("K3-1204A"), "K3-1204A")

    def test_status_and_funding_buckets_keep_raw_values_outside_normalizer(self):
        self.assertEqual(normalize_status("RERA Legal"), "Legal/RERA/DRT")
        self.assertEqual(normalize_status("Under Cancellation"), "Cancellation/Surrender")
        self.assertEqual(normalize_status("Gulla Ji Booking"), "Special/Manual Review")
        self.assertEqual(normalize_funding("HDFC Bank Ltd."), "Home Loan / Bank")
        self.assertEqual(normalize_funding("Sealf Funding"), "Self Funding")


if __name__ == "__main__":
    unittest.main()
