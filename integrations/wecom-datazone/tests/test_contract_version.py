"""Offline contract routing; no Tencent or model acceptance claim."""
import unittest
from core import analysis_contract, ContractError, validate_versioned_analysis_result


class ContractVersionTests(unittest.TestCase):
    def test_missing_version_preserves_legacy_and_unknown_rejected(self):
        self.assertEqual(analysis_contract({}), "legacy-v1")
        for value in (None, "", "unknown", 1):
            with self.assertRaisesRegex(ContractError, "PROTOCOL_MISMATCH"):
                analysis_contract({"contract_version": value})

    def test_old_result_only_allowed_for_legacy(self):
        legacy = dict(intent_label="test", judgment="test", recommended_reply="Synthetic legacy reply only for local compatibility validation.", next_action="test", risk="test")
        response = dict(errcode=0, status=1, response_data=legacy)
        self.assertEqual(validate_versioned_analysis_result(response, "legacy-v1")["analysis"], legacy)
        with self.assertRaisesRegex(ContractError, "PROTOCOL_MISMATCH"):
            validate_versioned_analysis_result(response, "three-strategy-v1")
