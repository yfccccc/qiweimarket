import json
import unittest

from core import (
    ContractError,
    build_model_request,
    parse_conversation_event,
    prepare_current_messages,
    validate_analysis_result,
)


class DataZoneCoreTests(unittest.TestCase):
    def message(self, msgid, employee, external, send_time=1, msgtype=1, chatid=None):
        value = {
            "msgid": msgid,
            "sender": {"type": 1, "id": employee},
            "receiver_list": [{"type": 2, "id": external}],
            "send_time": send_time,
            "msgtype": msgtype,
            "service_encrypt_info": {"encrypted_secret_key": "encrypted-" + msgid, "public_key_ver": 1},
        }
        if chatid:
            value["chatid"] = chatid
        return value

    def test_prepare_keeps_only_exact_single_current_conversation(self):
        response = {
            "errcode": 0,
            "has_more": 1,
            "msg_list": [
                self.message("wanted", "member-a", "external-a", 3),
                self.message("other-customer", "member-a", "external-b", 4),
                self.message("other-member", "member-b", "external-a", 5),
                self.message("group", "member-a", "external-a", 6, chatid="room-a"),
                self.message("unsupported", "member-a", "external-a", 7, msgtype=2),
            ],
        }
        result = prepare_current_messages(response, "member-a", "external-a")
        self.assertEqual(result["status"], "KEYS_REQUIRED")
        self.assertEqual(result["message_count"], 1)
        self.assertEqual(result["messages"][0]["msgid"], "wanted")
        self.assertNotIn("content", json.dumps(result))
        self.assertTrue(result["has_more"])

    def test_model_request_is_bounded_and_disables_thinking_output(self):
        request = build_model_request({
            "model_ability_id": "ability-a",
            "messages": [{"msgid": "message-a", "secret_key": "secret-a"}],
        })
        self.assertEqual(request["ability_id"], "ability-a")
        self.assertFalse(request["need_think_result"])
        self.assertEqual(len(request["msg_list"]), 1)

    def test_analysis_contract_rejects_raw_or_extra_fields(self):
        valid = {
            "intent_label": "需求确认",
            "judgment": "客户希望明确方案范围。",
            "recommended_reply": "我们先确认范围，再安排下一步。",
            "next_action": "约定方案核对时间。",
            "risk": "需求边界仍需确认。",
        }
        result = validate_analysis_result({"errcode": 0, "status": 1, "response_data": json.dumps(valid)})
        self.assertEqual(result["status"], "ANALYSIS_READY")
        invalid = dict(valid)
        invalid["raw_chat"] = "forbidden"
        with self.assertRaises(ContractError):
            validate_analysis_result({"errcode": 0, "status": 1, "response_data": json.dumps(invalid)})

    def test_only_conversation_event_is_accepted(self):
        event = parse_conversation_event(json.dumps({
            "event_type": "conversation_new_message",
            "timestamp": 123,
            "conversation_new_message": {"token": "short-lived-token"},
        }))
        self.assertEqual(event["timestamp"], 123)
        with self.assertRaises(ContractError):
            parse_conversation_event(json.dumps({"event_type": "other"}))


if __name__ == "__main__":
    unittest.main()
