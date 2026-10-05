#!/usr/bin/env python3
import hashlib
import http.server
import json
import os
import socketserver
import time

from core import (
    ContractError,
    MAX_SYNC_BATCH,
    build_model_request,
    parse_application_input,
    parse_conversation_event,
    prepare_current_messages,
    require_text,
    validate_analysis_result,
)
from wwspecapisdk import (
    ChatDataSDK,
    WWToSpecHTTPReqDecoder,
    WWToSpecHTTPRspConstructor,
    WWToSpecRetryNotifyException,
    spec_gen_notify_id,
    spec_log_error,
    spec_log_info,
    spec_make_internal_error_rsp_data,
)


PORT = 8080
CALL_TYPE_APPLICATION = 1
CALL_TYPE_WECOM = 2
EVENT_DIR = "/mnt/data/marketclaw-events"
EVENT_TTL_SECONDS = 600


def safe_event_path(notify_id):
    digest = hashlib.sha256(notify_id.encode("utf-8")).hexdigest()
    return os.path.join(EVENT_DIR, digest + ".json")


def clean_expired_events(now=None):
    now = int(now or time.time())
    try:
        names = os.listdir(EVENT_DIR)
    except OSError:
        return
    for name in names:
        path = os.path.join(EVENT_DIR, name)
        try:
            if now - int(os.path.getmtime(path)) > EVENT_TTL_SECONDS:
                os.remove(path)
        except OSError:
            pass


def store_event(notify_id, event):
    os.makedirs(EVENT_DIR, mode=0o700, exist_ok=True)
    clean_expired_events()
    path = safe_event_path(notify_id)
    temporary = path + ".tmp"
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(event, handle, ensure_ascii=True, separators=(",", ":"))
    os.chmod(temporary, 0o600)
    os.replace(temporary, path)


def consume_event(notify_id):
    path = safe_event_path(notify_id)
    try:
        with open(path, "r", encoding="utf-8") as handle:
            event = json.load(handle)
    except (OSError, ValueError):
        raise ContractError("EVENT_TOKEN_NOT_FOUND_OR_EXPIRED")
    if int(time.time()) - int(event.get("timestamp") or 0) > EVENT_TTL_SECONDS:
        try:
            os.remove(path)
        except OSError:
            pass
        raise ContractError("EVENT_TOKEN_NOT_FOUND_OR_EXPIRED")
    return path, event


def public_result(value):
    return json.dumps({"output": value}, ensure_ascii=False, separators=(",", ":"))


class RequestHandler(http.server.BaseHTTPRequestHandler):
    server_version = "MarketClawDataZone/1"

    def log_message(self, _format, *_args):
        return

    def do_GET(self):
        if self.path != "/health":
            self.send_error(404)
            return
        body = b'{"status":"ok","service":"marketclaw-datazone-program"}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_zone_response(self, data):
        response = WWToSpecHTTPRspConstructor(data)
        body = response.get_encoded_body().encode("utf-8")
        self.send_response(200)
        for key, value in response.get_normal_header().items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_retry_response(self, status):
        response = WWToSpecHTTPRspConstructor("")
        body = response.get_encoded_body().encode("utf-8")
        self.send_response(200)
        for key, value in response.get_retry_notify_header(status).items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def sdk(self, decoder):
        sdk = ChatDataSDK(
            decoder.get_corpid(),
            decoder.get_agentid(),
            decoder.get_ability_id(),
            decoder.get_job_info(),
        )
        sdk.set_req_id(decoder.get_req_id())
        return sdk

    def prepare_current_conversation(self, decoder, value):
        member_userid = require_text(value.get("member_userid"), "INVALID_MEMBER_USERID", 128)
        external_userid = require_text(value.get("external_userid"), "INVALID_EXTERNAL_USERID", 128)
        notify_id = require_text(decoder.get_notify_id(), "MISSING_NOTIFY_ID", 256)
        event_path, event = consume_event(notify_id)
        request = {"token": event["token"], "limit": MAX_SYNC_BATCH, "mode": 0}
        response = json.loads(self.sdk(decoder).sync_msg(json.dumps(request, separators=(",", ":"))))
        result = prepare_current_messages(response, member_userid, external_userid)
        if result["message_count"]:
            try:
                os.remove(event_path)
            except OSError:
                pass
        spec_log_info("marketclaw prepare_current_conversation result_count=%s" % result["message_count"])
        return result

    def start_analysis(self, decoder, value):
        request = build_model_request(value)
        response = json.loads(self.sdk(decoder).create_ww_model_task(json.dumps(request, separators=(",", ":"))))
        if response.get("errcode") != 0 or not isinstance(response.get("jobid"), str):
            raise ContractError("MODEL_START_FAILED")
        spec_log_info("marketclaw start_analysis accepted")
        return {"status": "ANALYSIS_STARTED", "jobid": response["jobid"]}

    def get_analysis(self, decoder, value):
        jobid = require_text(value.get("jobid"), "INVALID_JOB_ID", 256)
        response = json.loads(self.sdk(decoder).get_ww_model_result(json.dumps({"jobid": jobid}, separators=(",", ":"))))
        result = validate_analysis_result(response)
        spec_log_info("marketclaw get_analysis status=%s" % result["status"])
        return result

    def application_call(self, decoder):
        action, value = parse_application_input(decoder.get_data())
        if action == "prepare_current_conversation":
            result = self.prepare_current_conversation(decoder, value)
        elif action == "start_analysis":
            result = self.start_analysis(decoder, value)
        elif action == "get_analysis":
            result = self.get_analysis(decoder, value)
        else:
            raise ContractError("UNSUPPORTED_ACTION")
        self.send_zone_response(public_result(result))

    def wecom_call(self, decoder):
        event = parse_conversation_event(decoder.get_data())
        notify_id = spec_gen_notify_id()
        if not notify_id:
            raise ContractError("NOTIFY_ID_GENERATION_FAILED")
        store_event(notify_id, event)
        sdk = self.sdk(decoder)
        response = json.loads(sdk.spec_notify_app(json.dumps({"notify_id": notify_id}, separators=(",", ":"))))
        if response.get("errcode") != 0:
            try:
                os.remove(safe_event_path(notify_id))
            except OSError:
                pass
            raise ContractError("APP_NOTIFICATION_FAILED")
        spec_log_info("marketclaw conversation event queued")
        self.send_zone_response("")

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 1024 * 1024:
            self.send_error(400)
            return
        encrypted_body = self.rfile.read(length).decode("utf-8")
        try:
            decoder = WWToSpecHTTPReqDecoder(list(self.headers.items()), encrypted_body)
            call_type = decoder.get_call_type()
            if call_type == CALL_TYPE_APPLICATION:
                self.application_call(decoder)
            elif call_type == CALL_TYPE_WECOM:
                self.wecom_call(decoder)
            else:
                raise ContractError("UNSUPPORTED_CALL_TYPE")
        except WWToSpecRetryNotifyException as error:
            spec_log_error("marketclaw retryable zone notification")
            self.send_retry_response(error.GetStatus())
        except ContractError as error:
            spec_log_error("marketclaw contract error code=%s" % error.code)
            self.send_zone_response(public_result({"status": "ERROR", "error_code": error.code}))
        except Exception:
            spec_log_error("marketclaw internal error")
            self.send_zone_response(spec_make_internal_error_rsp_data("INTERNAL_ERROR"))


class ReusableThreadingServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64


def main():
    os.makedirs(EVENT_DIR, mode=0o700, exist_ok=True)
    spec_log_info("marketclaw datazone program starting port=8080")
    with ReusableThreadingServer(("0.0.0.0", PORT), RequestHandler) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
