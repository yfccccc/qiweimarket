#!/usr/bin/env bash
set -Eeuo pipefail

profile=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
case_root=/opt/marketclaw/execution-packages/kernel-noexec-$$
package_root=$case_root/marketclaw-final-package
state_root=/run/marketclaw-rc13-kernel-noexec-$$
bad_state=/run/marketclaw-rc13-kernel-exec-$$
bad_exec=/opt/marketclaw/execution-packages/kernel-bad-noexec-$$
wrong_uid=65534
wrong_gid=65534
mounted_run=false
mounted_bad_exec=false

cleanup() {
  $mounted_run && sudo umount /run >/dev/null 2>&1 || true
  $mounted_bad_exec && sudo umount "$bad_exec" >/dev/null 2>&1 || true
  sudo rm -rf -- "$case_root" "$state_root" "$bad_state" "$bad_exec"
}
trap cleanup EXIT

command -v sudo >/dev/null 2>&1 || { echo 'kernelNoexecTest=LIMITATION sudo-unavailable'; exit 1; }
sudo -n true >/dev/null 2>&1 || { echo 'kernelNoexecTest=LIMITATION passwordless-sudo-unavailable'; exit 1; }
sudo install -d -m 0755 -o root -g root /opt/marketclaw /opt/marketclaw/execution-packages
sudo install -d -m 0755 -o root -g root "$case_root" "$package_root/deployment/shared-host/scripts" "$package_root/deployment/shared-host/tools" "$package_root/deployment/shared-host/sql" "$case_root/bin"
sudo mount -t tmpfs -o noexec,nodev,nosuid,size=8m tmpfs /run
mounted_run=true
sudo install -d -m 0700 -o root -g root "$state_root" "$bad_state"
sudo chown root:root "$state_root"
sudo chmod 0700 "$state_root"

sudo cp "$profile/scripts/execution-root-contract.sh" "$profile/scripts/execute-package-entry.sh" "$profile/scripts/cleanup-window-state.sh" "$profile/scripts/database-capacity-observable.sh" "$profile/scripts/sealed-readonly-query.sh" "$package_root/deployment/shared-host/scripts/"
sudo cp "$profile/sql/database-capacity-readonly.sql" "$package_root/deployment/shared-host/sql/"
sudo touch "$package_root/deployment/shared-host/tools/verify-final-package.js" "$package_root/deployment/shared-host/tools/verify-final-package-manifest.js" "$case_root/package.tar.gz" "$case_root/SHA256SUMS.properties"
sudo chmod 0755 "$package_root/deployment/shared-host/scripts/"*.sh
sudo chmod 0644 "$package_root/deployment/shared-host/tools/verify-final-package.js" "$package_root/deployment/shared-host/tools/verify-final-package-manifest.js" "$package_root/deployment/shared-host/sql/database-capacity-readonly.sql" "$case_root/package.tar.gz" "$case_root/SHA256SUMS.properties"

printf '#!/bin/sh\nexit 0\n' | sudo tee "$case_root/bin/node" >/dev/null
printf '#!/bin/sh\ncat >/dev/null\nprintf "17\\n"\n' | sudo tee "$case_root/bin/docker" >/dev/null
sudo chmod 0755 "$case_root/bin/node" "$case_root/bin/docker"

base_env=(MARKETCLAW_PACKAGE_EXEC_ROOT="$case_root" MARKETCLAW_WINDOW_STATE_ROOT="$state_root" MARKETCLAW_PACKAGE_ARCHIVE="$case_root/package.tar.gz" MARKETCLAW_PACKAGE_MANIFEST="$case_root/SHA256SUMS.properties" MARKETCLAW_EXPECTED_WRAPPER_COMMIT=1111111111111111111111111111111111111111 MARKETCLAW_EXPECTED_APPLICATION_COMMIT=2222222222222222222222222222222222222222 MARKETCLAW_EXPECTED_IMAGE_DIGEST=sha256:$(printf '3%.0s' {1..64}) PATH="$case_root/bin:$PATH")

sudo env "${base_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" verify >/dev/null
sudo install -d -m 0700 -o root -g root "$state_root/evidence"
sudo env "${base_env[@]}" MARKETCLAW_CAPACITY_EVIDENCE_DIR="$state_root/evidence" MARKETCLAW_SHARED_DATABASE_CONTAINER=synthetic-postgres "$package_root/deployment/shared-host/scripts/execute-package-entry.sh" deployment/shared-host/scripts/database-capacity-observable.sh > /tmp/marketclaw-kernel-result-$$
grep -Fq 'availableOrdinaryConnections=17 requiredConnections=13' /tmp/marketclaw-kernel-result-$$
sudo rm -f -- /tmp/marketclaw-kernel-result-$$

printf '#!/bin/sh\nexit 0\n' | sudo tee "$state_root/must-not-execute.sh" >/dev/null
sudo chmod 0700 "$state_root/must-not-execute.sh"
if sudo "$state_root/must-not-execute.sh" >/dev/null 2>&1; then echo 'kernelNoexecTest=FAIL state-executable-ran'; exit 1; fi
sudo rm -f -- "$state_root/must-not-execute.sh"

expect_failure() { local label=$1; shift; if "$@" >/dev/null 2>&1; then echo "kernelNoexecTest=FAIL expected-failure:$label"; exit 1; fi; }
sudo chmod 0777 "$case_root"
expect_failure writable sudo env "${base_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" check
sudo chmod 0755 "$case_root"
sudo chown "$wrong_uid:$wrong_gid" "$case_root"
expect_failure owner sudo env "${base_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" check
sudo chown root:root "$case_root"

sudo ln -s "$case_root" "${case_root}-link"
link_env=("${base_env[@]/MARKETCLAW_PACKAGE_EXEC_ROOT=$case_root/MARKETCLAW_PACKAGE_EXEC_ROOT=${case_root}-link}")
expect_failure symlink sudo env "${link_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" check
sudo rm -f -- "${case_root}-link"
traversal_env=("${base_env[@]/MARKETCLAW_PACKAGE_EXEC_ROOT=$case_root/MARKETCLAW_PACKAGE_EXEC_ROOT=$case_root/../kernel-noexec-$$}")
expect_failure traversal sudo env "${traversal_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" check

state_exec_env=("${base_env[@]/MARKETCLAW_WINDOW_STATE_ROOT=$state_root/MARKETCLAW_WINDOW_STATE_ROOT=$bad_state}")
expect_failure state-exec sudo env "${state_exec_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" check

sudo install -d -m 0755 -o root -g root "$bad_exec"
sudo mount -t tmpfs -o noexec,nodev,nosuid,size=8m tmpfs "$bad_exec"
mounted_bad_exec=true
sudo install -d -m 0755 -o root -g root "$bad_exec/marketclaw-final-package/deployment/shared-host/tools"
sudo touch "$bad_exec/package.tar.gz" "$bad_exec/SHA256SUMS.properties" "$bad_exec/marketclaw-final-package/deployment/shared-host/tools/verify-final-package.js" "$bad_exec/marketclaw-final-package/deployment/shared-host/tools/verify-final-package-manifest.js"
bad_exec_env=("${base_env[@]/MARKETCLAW_PACKAGE_EXEC_ROOT=$case_root/MARKETCLAW_PACKAGE_EXEC_ROOT=$bad_exec}")
bad_exec_env=("${bad_exec_env[@]/MARKETCLAW_PACKAGE_ARCHIVE=$case_root\/package.tar.gz/MARKETCLAW_PACKAGE_ARCHIVE=$bad_exec\/package.tar.gz}")
bad_exec_env=("${bad_exec_env[@]/MARKETCLAW_PACKAGE_MANIFEST=$case_root\/SHA256SUMS.properties/MARKETCLAW_PACKAGE_MANIFEST=$bad_exec\/SHA256SUMS.properties}")
expect_failure exec-noexec sudo env "${bad_exec_env[@]}" "$package_root/deployment/shared-host/scripts/execution-root-contract.sh" check

sudo touch "$state_root/only-this-window" "$bad_state/other-window-sentinel"
sudo env "${base_env[@]}" "$package_root/deployment/shared-host/scripts/execute-package-entry.sh" deployment/shared-host/scripts/cleanup-window-state.sh >/dev/null
test ! -e "$state_root"
sudo test -e "$bad_state/other-window-sentinel"
echo 'kernelNoexecTest=PASS capacityOnNoexecState=true execRootNoexecRejected=true writableRejected=true ownerRejected=true symlinkRejected=true traversalRejected=true stateExecRejected=true cleanupScoped=true'
