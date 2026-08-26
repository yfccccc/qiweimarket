# MarketClaw RC7 shared-host runbook

## Scope and release identity

This runbook applies only to `SHARED_HOST_NGINX_COMPAT` for `market.zhengmu.cn`. RC7 must preserve the RC6 application behavior and nine Prisma migrations. The application tag, commit, SBOM, provenance, and immutable image digest must resolve to one approved release identity.

No operation may change DNS, another vhost, a shared Nginx global setting, another process, another database, or application source on the server. The root dedicated-host Compose and Caddy configuration remain the standard migration destination.

## Pre-maintenance gates

1. Confirm the GitHub Release Gate passed and record the RC7 tag, commit, and immutable image digest.
2. Confirm free root-disk space is at least 35 GB and use is at most 70%.
3. Confirm CES Agent reports the root mount point. Huawei documents `disk_free` in GB and `disk_usedPercent` in percent, both with a one-minute raw collection period for Agent 2.4.1 or later. In **CES > Alarms > Alarm Rules > Create Alarm Rule**, choose alarm type **Metric**, cloud product **Elastic Cloud Server - Cloud Server**, resource level **Sub-dimension**, dimension **Cloud Server - Mount Point**, scope **Specified resources**, and select this ECS root mount point. Create two custom policies:
   - `disk_free`: raw value below 25 GB for three consecutive one-minute periods, severity Important;
   - `disk_usedPercent`: raw value greater than or equal to 80% for three consecutive one-minute periods, severity Important.

   Enable notifications to the approved contact group and record both rule IDs, the root-mount dimension, contact group, and a test-notification result in the private operations record, never in Git. Huawei's official references are [Agent metrics](https://support.huaweicloud.com/ces_faq/ces_faq_2513.html), [all-mount-point disk alarms](https://support.huaweicloud.com/bestpractice-ces/ces_14_0024.html), and [alarm-rule creation](https://support.huaweicloud.com/usermanual-ces/zh-cn_topic_0084572213.html). Do not create a paid service.
4. Confirm `127.0.0.1:3210` is unused and RC5 remains healthy at `127.0.0.1:3202`.
5. Run snapshot in dry-run mode, then create and checksum-verify the real snapshot. Copy database backups off the system disk and enforce the approved retention period.
6. Render the reviewed target-vhost certificate path placeholders without changing certificate material. Verify both RC7 and RC5 upstream templates and the exact rollback command.

## Blue/green sequence

Run shared-host deploy with the immutable RC7 image. It starts an independent Compose project and does not switch the public upstream. Verify `http://127.0.0.1:3210` for health, build-info, commit, tag, image digest, nine migrations, authentication success and rejection, ADMIN/SALES boundaries, session, logout, tenant isolation, and RC7-only restart recovery.

Only after explicit cutover approval may the active MarketClaw upstream file be replaced by the reviewed RC7 template. Back up the exact target files, run `nginx -t`, perform a controlled reload, and verify the public domain. No application source file may be edited on the server.

## Rollback

Rollback replaces only the active MarketClaw upstream with the reviewed RC5 template, runs `nginx -t`, reloads, and validates RC5. It does not stop or delete RC7, its PostgreSQL database, volumes, or logs. Preserve the failure evidence and use data restore only under separate explicit replacement approval.
