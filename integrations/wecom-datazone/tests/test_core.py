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
            "sender": {"type": 2, "id": external},
            "receiver_list": [{"type": 1, "id": employee}],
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

    def test_prepare_rejects_employee_outbound_and_keeps_consecutive_customer_messages(self):
        inbound_one = self.message("inbound-1", "member-a", "external-a", 1)
        inbound_two = self.message("inbound-2", "member-a", "external-a", 2)
        outbound = self.message("outbound", "member-a", "external-a", 3)
        outbound["sender"] = {"type": 1, "id": "member-a"}
        outbound["receiver_list"] = [{"type": 2, "id": "external-a"}]
        result = prepare_current_messages({"errcode": 0, "msg_list": [inbound_one, outbound, inbound_two]}, "member-a", "external-a")
        self.assertEqual([item["msgid"] for item in result["messages"]], ["inbound-1", "inbound-2"])

    def test_model_request_is_bounded_and_disables_thinking_output(self):
        request = build_model_request({
            "model_ability_id": "ability-a",
            "messages": [{"msgid": "message-a", "secret_key": "secret-a"}],
            "retrieved_knowledge_list": [{"fragment": "approved tenant context", "ref_id": "context-a"}],
        })
        self.assertEqual(request["ability_id"], "ability-a")
        self.assertFalse(request["need_think_result"])
        self.assertEqual(len(request["msg_list"]), 1)
        self.assertEqual(request["retrieved_knowledge_list"][0]["ref_id"], "context-a")

    def test_analysis_contract_rejects_raw_or_extra_fields(self):
        valid = {
            "intent_label": "需求确认",
            "judgment": "客户希望明确方案范围。",
            "recommended_reply": "理解您的关注，我们先把需求范围和判断标准逐项确认清楚，再一起约定最合适的下一步安排。",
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
