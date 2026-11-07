# DATA_CALLBACK_RECEIVER_20261107

Date: 2026-11-07 Asia/Shanghai. Author: Codex. Status: LOCAL_VALIDATED_CANDIDATE; production remains v1.4.29.

## Objective and actual evidence

Fix only the real data callback URL verification failure. No installation test, authorization, database change, credential rotation or production configuration change is part of this candidate. Completion still requires Tencent's real URL validation result; local tests cannot supply it.

The owner performed one data URL validation at approximately 12:22 CST. Production logs in the 12:15 onward window contain a GET /api/wecom/events at 12:20:58.977, correlation e95cc33a-2e62-405f-984a-5957f7f02850, phase receiver, INVALID_RECEIVER, HTTP 403, rounded handler elapsed 0 ms. This is the available matching observation, not an invented exact match to the owner's approximate timestamp. The deployed verifier reaches this branch only after signature verification and AES decoding pass. No challenge, plaintext, key or signature was logged or recovered. Proxy HTTP access logging is disabled; Caddy has no access logger and returned no logs for the 12:15–12:25 window. Thus proxy status/timing and Tencent end-to-end elapsed time remain UNKNOWN. Absence of proxy logs is not evidence of non-arrival.

Production selects WECOM_SUITE_ID. WECOM_CORP_ID, WECOM_RECEIVE_ID and WECOM_PROVIDER_CORP_ID are absent. The suite matches the approved application; no credential values were returned. Both routes proxy through the existing MarketClaw active upstream.

Official primary documentation fetched successfully via HTTP on November 7:
- https://developer.work.weixin.qq.com/document/path/90595 — data URL validation uses the provider's CorpID; ordinary data events use the authorized enterprise's identity. The provider is not the Yuanpei customer.
- https://developer.work.weixin.qq.com/document/path/90613 — instruction callbacks use SuiteID.
- https://developer.work.weixin.qq.com/document/path/90930 — verify signature, decrypt echostr, return the exact plaintext within one second, without quotes/BOM/newline. Our handler-only measurement does not prove the one-second external requirement.

Root cause: data GET incorrectly shared the instruction receiver selection. No verified provider CorpID is currently configured; do not guess it or trust a request-selected identity.

## CHANGE_SCOPE / DATABASE_CHANGE

- app/api/wecom/events/route.ts: select data URL verification explicitly in GET only.
- lib/wecom/callback-service-adapter.ts: data URL verification strictly uses server-configured WECOM_CORP_ID, representing the officially confirmed provider CorpID. Missing identity fails closed. No SuiteID/RECEIVE_ID fallback, URL-selected identity or arbitrary receiver acceptance for this path.
- scripts/wecom-callback-protocol-acceptance.js: provider/suite separation, missing configuration, forged query identity, wrong enterprise, unchanged instruction contract, plaintext response and redaction assertions.
- Existing CI scope/dependency checks select an exact ten-file candidate, frozen runtime commit 50895358d63d599f353918564f856e99b77c197b, baseline 8d535fb615d99c6ffdfc0b6ae6ed65c0e0a21791. Historical profiles, default capacity rules and all checks remain intact. Test version v1.4.30-data-callback-test is not an official release/tag approval.
- This record and version index provide traceability. No unrelated refactoring.

DATABASE_CHANGE=NONE. Both POST route bodies and the command route are unchanged (Git-normalized line endings). POST's verifier retains its prior configuration and exact identity behavior. This fix does not claim to solve or change authorized-enterprise event POST identity semantics. No auth mode, state, Cookie, test_pending, notification consumer or tenant boundary change. Existing package/lock and release tooling remain unchanged.

## Actual validation

- Existing protocol assertions PASS; sixteen paired GET diagnostic scenarios PASS; six added adapter identity assertions and four added route identity scenarios PASS.
- Full TypeScript no-emit and production build PASS.
- Six actual HTTP requests to the local production-mode Next server PASS: provider data challenge 200; SuiteID/customer data challenges 403; wrong signature 403; original suite instruction challenge 200; provider identity on instruction route 403. Exact UTF-8 plaintext, unique correlation header and no private values in captured logs verified. Local timings 38/15/12/12/18/12 ms; these are synthetic local challenges, not Tencent acceptance.
- Local server bound only 127.0.0.1:3239, used synthetic credentials and an unreachable synthetic database URL, notification worker disabled, then stopped. No production data used.
- Initial direct Git-blob/disk POST comparison detected Windows line-ending differences. Normalizing CRLF to Git LF confirms no POST source change; no failed check is relabelled as a byte-level match.

Cloud CI/Release Gate and final candidate SHA are recorded when finished, without changing the frozen runtime. Production has not received this fix. The owner was asked once to provide the official provider enterprise name/CorpID, without keys or another validation click. That identity and an explicitly bound new release approval are required before production promotion. Never reuse v1.4.29's consumed capacity receipt. Rollback is the retained approved v1.4.29 application/configuration; no database restore or authorization-state restoration.

## Related Versions / original context read

- 2026-11-06-v1429-deployment-binding: exact artifact/one-use exception cannot authorize a different fix; preserve actual backup and rollback requirements.
- 2026-11-05-wecom-callback-observation: reuse deployed correlation and redaction logging; real evidence now identifies receiver rejection, not signature failure.
- 2026-11-05-v1428-deployment-repair: preserve deployment/auth lifecycle and rollback without restoring business data.
- 2026-10-28-wecom-callback-ack-recovery: preserve durable POST ACK and notification processing; no recovery or old-code consumption here.

UNIQUE_GOAL=腾讯数据回调URL真实校验成功
DEVIATION_VALUE=0
DEVIATION_STATUS=DATA_GET_ONLY
GOAL_PROGRESS=真实403接收方拒绝已定位，最小候选本地验证通过
PROGRESS_DELTA=从未知错误转为有官方协议和真实日志支撑的修复
已完成=定位、最小修复、协议回归、构建和真实本地HTTP验证
BLOCKER=服务商官方CorpID及正式修订发布身份尚待落实；腾讯真实成功未验证
NEXT_SINGLE_ACTION=完成候选云端检查并绑定已核实的服务商身份
