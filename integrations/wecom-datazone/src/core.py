import json
import time


MAX_SYNC_BATCH = 200
MAX_CURRENT_MESSAGES = 30
SUPPORTED_MESSAGE_TYPES = {1, 6, 21}
ANALYSIS_LIMITS = {
    "intent_label": 40,
    "judgment": 160,
    "recommended_reply": 150,
    "next_action": 160,
    "risk": 160,
}


class ContractError(ValueError):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def require_text(value, code, maximum=128):
    if not isinstance(value, str):
        raise ContractError(code)
    value = value.strip()
    if not value or len(value.encode("utf-8")) > maximum:
        raise ContractError(code)
    return value


def parse_application_input(raw):
    try:
        parsed = json.loads(raw)
    except (TypeError, ValueError):
        raise ContractError("INVALID_JSON")
    value = parsed.get("input") if isinstance(parsed, dict) else None
    if not isinstance(value, dict):
        raise ContractError("INVALID_INPUT")
    action = require_text(value.get("action"), "INVALID_ACTION", 64)
    return action, value


def is_exact_single_conversation(message, member_userid, external_userid):
    if not isinstance(message, dict) or message.get("chatid"):
        return False
    sender = message.get("sender")
    receivers = message.get("receiver_list")
    if not isinstance(sender, dict) or not isinstance(receivers, list):
        return False
    parties = [(sender.get("type"), sender.get("id"))]
    parties.extend((item.get("type"), item.get("id")) for item in receivers if isinstance(item, dict))
    employee_ids = {item_id for item_type, item_id in parties if item_type == 1 and isinstance(item_id, str)}
    external_ids = {item_id for item_type, item_id in parties if item_type == 2 and isinstance(item_id, str)}
    return sender.get("type") == 2 and sender.get("id") == external_userid and employee_ids == {member_userid} and external_ids == {external_userid}


def prepare_current_messages(sync_response, member_userid, external_userid):
    if not isinstance(sync_response, dict) or sync_response.get("errcode") != 0:
        raise ContractError("CHATDATA_SYNC_FAILED")
    raw_messages = sync_response.get("msg_list")
    if not isinstance(raw_messages, list):
        raw_messages = []
    selected = []
    for message in raw_messages:
        if not is_exact_single_conversation(message, member_userid, external_userid):
            continue
        if message.get("msgtype") not in SUPPORTED_MESSAGE_TYPES:
            continue
        encrypt_info = message.get("service_encrypt_info")
        if not isinstance(encrypt_info, dict):
            continue
        msgid = message.get("msgid")
        encrypted_key = encrypt_info.get("encrypted_secret_key")
        public_key_ver = encrypt_info.get("public_key_ver")
        if not isinstance(msgid, str) or not msgid or not isinstance(encrypted_key, str) or not encrypted_key:
            continue
        selected.append({
            "msgid": msgid,
            "send_time": int(message.get("send_time") or 0),
            "msgtype": int(message.get("msgtype") or 0),
            "sender_type": int((message.get("sender") or {}).get("type") or 0),
            "encrypted_secret_key": encrypted_key,
            "public_key_ver": int(public_key_ver or 0),
        })
    selected.sort(key=lambda item: (item["send_time"], item["msgid"]))
    selected = selected[-MAX_CURRENT_MESSAGES:]
    return {
        "status": "KEYS_REQUIRED" if selected else "NO_CURRENT_CONVERSATION_MESSAGES",
        "message_count": len(selected),
        "messages": selected,
        "has_more": bool(sync_response.get("has_more")),
        "scope": "EXACT_SINGLE_CONVERSATION",
    }


def build_model_request(value):
    model_ability_id = require_text(value.get("model_ability_id"), "INVALID_MODEL_ABILITY_ID", 128)
    messages = value.get("messages")
    if not isinstance(messages, list) or not 1 <= len(messages) <= MAX_CURRENT_MESSAGES:
        raise ContractError("INVALID_MESSAGE_KEYS")
    normalized = []
    seen = set()
    for item in messages:
        if not isinstance(item, dict):
            raise ContractError("INVALID_MESSAGE_KEYS")
        msgid = require_text(item.get("msgid"), "INVALID_MESSAGE_KEYS", 256)
        secret_key = require_text(item.get("secret_key"), "INVALID_MESSAGE_KEYS", 2048)
        if msgid in seen:
            continue
        seen.add(msgid)
        normalized.append({"msgid": msgid, "encrypt_info": {"secret_key": secret_key}})
    request = {
        "ability_id": model_ability_id,
        "msg_list": normalized,
        "need_think_result": False,
    }
    retrieved = value.get("retrieved_knowledge_list", [])
    if not isinstance(retrieved, list) or len(retrieved) > 30:
        raise ContractError("INVALID_RETRIEVED_KNOWLEDGE")
    normalized_knowledge = []
    for item in retrieved:
        if not isinstance(item, dict):
            raise ContractError("INVALID_RETRIEVED_KNOWLEDGE")
        normalized_knowledge.append({
            "fragment": require_text(item.get("fragment"), "INVALID_RETRIEVED_KNOWLEDGE", 16000),
            "ref_id": require_text(item.get("ref_id"), "INVALID_RETRIEVED_KNOWLEDGE", 256),
        })
    if normalized_knowledge:
        request["retrieved_knowledge_list"] = normalized_knowledge
    model_id = value.get("model_id")
    if model_id is not None:
        request["model_id"] = require_text(model_id, "INVALID_MODEL_ID", 128)
    kb_id = value.get("knowledge_base_id")
    if kb_id is not None:
        request["kb_id"] = require_text(kb_id, "INVALID_KNOWLEDGE_BASE_ID", 128)
    return request


def validate_analysis_result(model_response):
    if not isinstance(model_response, dict) or model_response.get("errcode") != 0:
        raise ContractError("MODEL_RESULT_FAILED")
    status = model_response.get("status")
    if status == 0:
        return {"status": "ANALYSIS_PENDING"}
    if status != 1:
        raise ContractError("MODEL_RESULT_FAILED")
    response_data = model_response.get("response_data")
    try:
        analysis = json.loads(response_data) if isinstance(response_data, str) else response_data
    except ValueError:
        raise ContractError("INVALID_MODEL_OUTPUT")
    if not isinstance(analysis, dict) or set(analysis.keys()) != set(ANALYSIS_LIMITS.keys()):
        raise ContractError("INVALID_MODEL_OUTPUT")
    safe = {}
    for key, maximum in ANALYSIS_LIMITS.items():
        safe[key] = require_text(analysis.get(key), "INVALID_MODEL_OUTPUT", maximum * 4)
        if len(safe[key]) > maximum:
            raise ContractError("INVALID_MODEL_OUTPUT")
        if key == "recommended_reply" and len(safe[key]) < 30:
            raise ContractError("INVALID_MODEL_OUTPUT")
    return {"status": "ANALYSIS_READY", "analysis": safe}


def parse_conversation_event(raw):
    try:
        event = json.loads(raw)
    except (TypeError, ValueError):
        raise ContractError("INVALID_EVENT")
    if not isinstance(event, dict) or event.get("event_type") != "conversation_new_message":
        raise ContractError("UNSUPPORTED_EVENT")
    detail = event.get("conversation_new_message")
    if not isinstance(detail, dict):
        raise ContractError("INVALID_EVENT")
    token = require_text(detail.get("token"), "INVALID_EVENT", 128)
    timestamp = int(event.get("timestamp") or time.time())
    return {"event_type": "conversation_new_message", "timestamp": timestamp, "token": token}
