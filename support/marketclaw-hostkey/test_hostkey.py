"""Runs the delivered MarketClaw-HostKey.cmd bytes under real Windows cmd.exe.

Synthetic keys and hosts only, isolated USERPROFILE and TEMP, no network.
`--self-check` runs the platform-independent parts (byte identity, static
rules, independent fingerprint helper) and can be used on any OS.
"""
import base64, hashlib, io, os, re, shutil, subprocess, sys, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
CMD = os.path.join(HERE, "MarketClaw-HostKey.cmd")
ZIP = os.path.join(HERE, "MarketClaw-HostKey.zip")
HOST = "123.60.14.103"
NOTE = "office-note: reviewed copy, kept for reference; see handover (2026)."
HEADER = [
    "MarketClaw SSH host key fingerprints - public information, no password or private key",
    "Host: 123.60.14.103 port 22",
    "Source: known_hosts already saved by this Windows account. No network was used.",
]
checks = []


def check(name, ok, detail=""):
    checks.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (" :: " + detail if detail and not ok else ""), flush=True)


def fingerprint(pub_line):
    """SHA256 fingerprint computed without ssh-keygen: independent of the tool under test."""
    blob = base64.b64decode(pub_line.split()[1])
    return "SHA256:" + base64.b64encode(hashlib.sha256(blob).digest()).decode().rstrip("=")


def static_checks():
    raw = open(CMD, "rb").read()
    text = raw.decode("utf-8")
    with zipfile.ZipFile(ZIP) as z:
        names = z.namelist()
        inner = z.read(names[0]) if names else b""
    print("cmd sha256", hashlib.sha256(raw).hexdigest(), "zip sha256", hashlib.sha256(open(ZIP, "rb").read()).hexdigest())
    check("zip holds exactly one file named MarketClaw-HostKey.cmd", names == ["MarketClaw-HostKey.cmd"])
    check("zip member is byte-identical to the source .cmd", inner == raw)
    check("cmd uses CRLF only and has no BOM", not raw.startswith(b"\xef\xbb\xbf") and not re.search(rb"(?<!\r)\n", raw))
    code = "\r\n".join(l for l in text.split("\r\n") if not l.lstrip().lower().startswith(("rem ", "echo")))
    banned = ["ssh.exe", "scp", "curl", "powershell", "pwsh", "ping", "nslookup", "keyscan", "clip", "reg ", "net ",
              "id_rsa", "id_ed", "authorized", "setx", "runas", "bitsadmin", "certutil", "wmic", "http", "-R ", "-H ",
              "EnableDelayedExpansion", "!"]
    check("no network, key, clipboard, policy or delayed-expansion commands", not [b for b in banned if b in code],
          str([b for b in banned if b in code]))
    check("ssh-keygen is only called with -l -F -f", re.findall(r'"%KG%" (\S+ \S+) "[^"]+" (\S+)', code) == [("-l -F", "-f"), ("-l -F", "-f")])
    labels = set(re.findall(r"^:(\w+)", text, re.M))
    targets = set(re.findall(r"(?:goto|call) :(\w+)", text)) - {"eof"}
    check("labels are ASCII and every jump target exists", targets <= labels and all(l.isascii() for l in labels))
    gated = [l for l in text.split("\r\n") if "MARKETCLAW_HOSTKEY_TEST" in l and not l.lower().startswith("rem")]
    check("test mode only gates Explorer and the key press",
          len(gated) == 3 and all(l.startswith("if not defined MARKETCLAW_HOSTKEY_TEST ") for l in gated)
          and sorted(l.split("MARKETCLAW_HOSTKEY_TEST ")[1].split()[0] for l in gated) == ["echo", "pause", "start"])
    check("normal double-click selects the result in Explorer", 'explorer.exe" /select,"%OUT%"' in text)
    check("call only receives the three whitelisted tokens", re.findall(r"call :(\w+) (.*?)[)\r]", text) ==
          [("mark", '"%%g"'), ("key", '"%%b" "%%c"'), ("pick", "%%i")])
    ext = [l for l in text.split("\r\n") if re.search(r"\\(find|findstr|fc)\.exe\"", l)]
    bad = [l for l in ext if re.search(r"%(W|HERE|OUT|KH|TEMP|USERPROFILE)%", l.split("<")[0])]
    check("find, findstr and fc never get a user path as an argument", len(ext) == 8 and not bad
          and '"%SYS%\\fc.exe" /b "%WN%.txt" "%WN%.old" >nul 2>&1' in ext, ascii(bad))
    coded = [l for l in text.split("\r\n") if "[code " in l]
    check("the failure code line shows numbers only", coded == ['if not "%RC%"=="0" echo  [code %RC%: lines %TOTAL%, accepted %GOOD%, keys %N%, skipped %SKIP%]'])
    loop = [l for l in text.split("\r\n") if l.startswith("for /f") and "%W%.ok" in l]
    check("the only file parsed token by token is the whitelist output", len(loop) == 1 and "tokens=1-7" in loop[0]
          and not re.search(r'for /f[^\r]*"%W%\.(out|raw|all)"', text))
    check("unrecognised output stops before parsing", text.index('goto :weird') < text.index(loop[0]) if loop else False)
    return raw


def keygen_path():
    root = os.environ.get("SystemRoot", r"C:\Windows")
    return os.path.join(root, "System32", "OpenSSH", "ssh-keygen.exe") if os.name == "nt" else shutil.which("ssh-keygen")


def make_keys(d):
    kg, keys = keygen_path(), {}
    for who in ("target", "other"):
        for t in ("ed25519", "ecdsa", "rsa"):
            p = os.path.join(d, "k_%s_%s" % (who, t))
            subprocess.run([kg, "-q", "-t", t, "-N", "", "-C", "synthetic", "-f", p], check=True, timeout=120)
            keys[who, t] = " ".join(open(p + ".pub").read().split()[:2])
            os.remove(p)  # the synthetic private half is not needed
    return keys


def known_hosts(keys, case):
    if case == "target":
        return [
            "other.example.invalid " + keys["other", "ed25519"],
            HOST + " " + keys["target", "ed25519"],
            "10.0.0.5,second.example.invalid " + keys["other", "rsa"],
            HOST + " " + keys["target", "ecdsa"] + " " + NOTE,
            "[%s]:22 %s" % (HOST, keys["target", "rsa"]),
            "[%s]:2222 %s" % (HOST, keys["other", "ecdsa"]),
            HOST + "0 " + keys["other", "ed25519"],
            "@revoked %s %s" % (HOST, keys["other", "rsa"]),
        ]
    return ["other.example.invalid " + keys["other", "ed25519"], "10.0.0.5 " + keys["other", "rsa"], "# " + NOTE]


def run_tool(tool, profile, tmp, cwd):
    env = dict(os.environ, USERPROFILE=profile, TEMP=tmp, TMP=tmp, MARKETCLAW_HOSTKEY_TEST="1")
    r = subprocess.run([os.environ.get("ComSpec", "cmd.exe"), "/d", "/c", tool], env=env, cwd=cwd,
                       capture_output=True, timeout=90, stdin=subprocess.DEVNULL)
    out = r.stdout.decode("utf-8", "replace") + r.stderr.decode("utf-8", "replace")
    code = re.findall(r"\[code [^\]\r\n]*\]", out)
    print("ran", ascii(os.path.basename(os.path.dirname(tool))), "rc", r.returncode, "stage", code[0] if code else "-", flush=True)
    return r.returncode, out


def shape(line):
    """A line with every fingerprint and key blob removed, ASCII-escaped: safe to log."""
    line = re.sub(rb"SHA256:[A-Za-z0-9+/]{43}", b"SHA256:<fp>", line)
    return ascii(re.sub(rb"AAAA[A-Za-z0-9+/=]{20,}", b"<key>", line).decode("utf-8", "replace"))[:110]


def diagnose(raw, kh, tmp):
    """Synthetic data only: replays the tool's own filter stages with the same system programs and reports counts."""
    sys32 = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32")
    text = raw.decode("utf-8")
    line = [l for l in text.split("\r\n") if 'findstr.exe" /r /c:"^#' in l][0]
    pats = [p.replace("%H1%", r"123\.60\.14\.103").replace("%H2%", r"\[123\.60\.14\.103\]:22") for p in re.findall(r'/c:"([^"]*)"', line)]
    out = b"".join(subprocess.run([keygen_path(), "-l", "-F", q, "-f", kh], capture_output=True, timeout=60).stdout
                   for q in (HOST, "[%s]:22" % HOST))
    files = f_out, f_raw, f_all = tuple(os.path.join(tmp, "diag." + x) for x in ("out", "raw", "all"))
    try:
        _replay(sys32, pats, out, f_out, f_raw, f_all)
    finally:  # never leave files where the leftover check looks
        for f in files:
            if os.path.exists(f):
                os.remove(f)


def _replay(sys32, pats, out, f_out, f_raw, f_all):
    open(f_out, "wb").write(out)
    with open(f_out, "rb") as i, open(f_raw, "wb") as o:
        r1 = subprocess.run([os.path.join(sys32, "find.exe"), "/v", ""], stdin=i, stdout=o, timeout=60).returncode
    with open(f_raw, "rb") as i, open(f_all, "wb") as o:
        r2 = subprocess.run([os.path.join(sys32, "findstr.exe"), "/r", "/c:."], stdin=i, stdout=o, timeout=60).returncode
    ends = lambda b: "crlf=%d lf_only=%d" % (b.count(b"\r\n"), len(re.findall(rb"(?<!\r)\n", b)))
    d_raw, d_all = open(f_raw, "rb").read(), open(f_all, "rb").read()
    print("diag stage1 ssh-keygen bytes", len(out), ends(out))
    print("diag stage2 find /v rc", r1, "bytes", len(d_raw), ends(d_raw))
    print("diag stage3 non-empty rc", r2, "lines", len(d_all.splitlines()))
    fs = os.path.join(sys32, "findstr.exe")
    union = subprocess.run([fs, "/r"] + ["/c:" + p for p in pats], input=d_all, capture_output=True, timeout=60)
    accepted = union.stdout.splitlines()
    print("diag stage4 whitelist rc", union.returncode, "accepted", len(accepted), "of", len(d_all.splitlines()))
    for n, p in enumerate(pats):
        one = subprocess.run([fs, "/r", "/c:" + p], input=d_all, capture_output=True, timeout=60)
        print("diag pattern %d matches %d rc %d :: %s" % (n, len(one.stdout.splitlines()), one.returncode, ascii(p)))
    for l in d_all.splitlines():
        print("diag line", "accepted" if l in accepted else "REJECTED", shape(l))


def result_files(d):
    return sorted(f for f in os.listdir(d) if f.startswith("MarketClaw-SSH"))


def windows_checks(raw):
    root = tempfile.mkdtemp(prefix="mc hostkey 测试!dir ")
    try:
        keys_dir = os.path.join(root, "keys"); os.mkdir(keys_dir)
        keys = make_keys(keys_dir)
        want = ["ED25519 " + fingerprint(keys["target", "ed25519"]), "ECDSA " + fingerprint(keys["target", "ecdsa"]),
                "RSA " + fingerprint(keys["target", "rsa"])]
        foreign = [fingerprint(keys["other", t]) for t in ("ed25519", "ecdsa", "rsa")]
        tmp = os.path.join(root, "temp 临时!"); os.mkdir(tmp)
        cwd = os.path.join(root, "cwd"); os.mkdir(cwd)

        def setup(name, lines, hashed=False):
            profile = os.path.join(root, "profile " + name + " 用户!")
            tool_dir = os.path.join(root, "tool " + name + " 工具!")
            os.makedirs(os.path.join(profile, ".ssh")); os.mkdir(tool_dir)
            if lines is not None:
                kh = os.path.join(profile, ".ssh", "known_hosts")
                open(kh, "w", newline="\n").write("".join(l + "\n" for l in lines))
                if hashed:
                    subprocess.run([keygen_path(), "-H", "-f", kh], check=True, capture_output=True, timeout=60)
                    os.remove(kh + ".old")
                    body = open(kh).read()
                    check(name + ": target entries really are hashed", body.count("|1|") >= 6 and
                          not re.search(r"^(\[?%s\]?(:22)? )" % re.escape(HOST), body, re.M))
            tool = os.path.join(tool_dir, "MarketClaw-HostKey.cmd")
            open(tool, "wb").write(raw)
            return profile, tool_dir, tool

        def expect_ok(name, tool_dir, rc, out, target="MarketClaw-SSH.txt"):
            check(name + ": exit code 0", rc == 0, "rc=%s\n%s" % (rc, out))
            path = os.path.join(tool_dir, target)
            data = open(path, "rb").read() if os.path.exists(path) else b""
            lines = data.decode("ascii", "replace").replace("\r\n", "\n").rstrip("\n").split("\n")
            check(name + ": result file is ASCII with the fixed header", data.isascii() and lines[:3] == HEADER, repr(lines[:4]))
            check(name + ": counts line reports 3 keys and 1 revoked", lines[3:5] == ["Saved keys found: 3   Revoked or CA entries not listed: 1", ""], repr(lines[3:5]))
            check(name + ": exactly the three target fingerprints, each once", sorted(lines[5:]) == sorted(want), repr(lines[5:]))
            everything = data.decode("ascii", "replace") + out
            leaks = [w for w in foreign + ["invalid", "10.0.0.5", "2222", "|1|", "AAAA", "office-note", "handover", "synthetic",
                                           os.environ.get("USERNAME", "\0")] if w in everything]
            check(name + ": no other host, key material, comment text or user name in file or console", not leaks, str(leaks))
            check(name + ": console shows the Chinese success line", "成功" in out and "MarketClaw-SSH" not in out.replace("MarketClaw-SSH.txt", ""))

        def expect_none(name, tool_dir, rc, out):
            check(name + ": stage line reports the failure code", "[code 2: " in out)
            check(name + ": exit code 2 and no result file", rc == 2 and result_files(tool_dir) == [], "rc=%s files=%s\n%s" % (rc, result_files(tool_dir), out))
            check(name + ": readable guidance, live scan rejected", "没有成功" in out and "官方控制台" in out and "NOT accepted" in out)

        # format probe: what this Windows ssh-keygen prints for a plain synthetic entry (helps diagnosis)
        p, d, t = setup("probe", known_hosts(keys, "target"))
        probe = subprocess.run([keygen_path(), "-l", "-F", HOST, "-f", os.path.join(p, ".ssh", "known_hosts")], capture_output=True, timeout=60)
        print("probe rc", probe.returncode, "ends", repr(probe.stdout[-3:]), "lines", [re.sub(rb"SHA256:\S+", b"SHA256:<fp>", l)[:90] for l in probe.stdout.splitlines()])

        try:
            diagnose(raw, os.path.join(p, ".ssh", "known_hosts"), tmp)
        except Exception as e:  # diagnostics must never hide the real assertions
            print("diag failed", ascii(repr(e)))

        p, d, t = setup("plain", known_hosts(keys, "target"))
        expect_ok("plain multi-host", d, *run_tool(t, p, tmp, cwd))

        p, d, t = setup("hashed", known_hosts(keys, "target"), hashed=True)
        rc, out = run_tool(t, p, tmp, cwd)
        expect_ok("hashed multi-host", d, rc, out)
        before = open(os.path.join(d, "MarketClaw-SSH.txt"), "rb").read()
        rc, out = run_tool(t, p, tmp, cwd)
        check("same result twice: no second file, original unchanged", rc == 0 and result_files(d) == ["MarketClaw-SSH.txt"]
              and open(os.path.join(d, "MarketClaw-SSH.txt"), "rb").read() == before, str(result_files(d)))

        p, d, t = setup("existing", known_hosts(keys, "target"))
        mine = b"an older, different file that must survive\r\n"
        open(os.path.join(d, "MarketClaw-SSH.txt"), "wb").write(mine)
        rc, out = run_tool(t, p, tmp, cwd)
        check("different existing file is not overwritten", open(os.path.join(d, "MarketClaw-SSH.txt"), "rb").read() == mine
              and result_files(d) == ["MarketClaw-SSH-2.txt", "MarketClaw-SSH.txt"], str(result_files(d)))
        expect_ok("different existing file -> numbered copy", d, rc, out, "MarketClaw-SSH-2.txt")

        p, d, t = setup("norecord", known_hosts(keys, "none"))
        expect_none("no record for the host", d, *run_tool(t, p, tmp, cwd))
        p, d, t = setup("empty", [])
        expect_none("empty known_hosts", d, *run_tool(t, p, tmp, cwd))
        p, d, t = setup("missing", None)
        expect_none("known_hosts missing", d, *run_tool(t, p, tmp, cwd))
        p, d, t = setup("revokedonly", ["@revoked %s %s" % (HOST, keys["other", "rsa"])])
        expect_none("only a revoked entry", d, *run_tool(t, p, tmp, cwd))

        p, d, t = setup("zip", known_hosts(keys, "target"), hashed=True)
        os.remove(t)
        with zipfile.ZipFile(ZIP) as z:
            z.extractall(d)
        check("unzipped tool is byte-identical to the source", open(t, "rb").read() == raw)
        expect_ok("unzipped tool", d, *run_tool(t, p, tmp, cwd))

        extra = sorted({f for b, _, fs in os.walk(root) for f in fs} - {"known_hosts", "MarketClaw-HostKey.cmd",
                        "MarketClaw-SSH.txt", "MarketClaw-SSH-2.txt"} - {f for f in os.listdir(keys_dir)})
        check("the tool created no file other than its result files", not extra, str(extra))
        left = [f for f in os.listdir(tmp) if f.startswith(("mc-hostkey-", "diag."))]
        check("no temporary files left behind by the tool or the diagnostics", not left, ascii(left))
        check("no known_hosts was modified by the tool", all(not f.endswith(".old") for b, _, fs in os.walk(root) for f in fs))
    finally:
        shutil.rmtree(root, ignore_errors=True)


def main():
    for stream in (sys.stdout, sys.stderr):  # python -I ignores PYTHONIOENCODING; the runner console is cp1252
        stream.reconfigure(encoding="utf-8", errors="backslashreplace")
    raw = static_checks()
    sample = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDN0ZXN0LW9ubHktc3ludGhldGljLWtleS1ieXRlcyE="
    check("fingerprint helper has the SHA256:43-char shape", re.fullmatch(r"SHA256:[A-Za-z0-9+/]{43}", fingerprint(sample)) is not None)
    if "--self-check" in sys.argv:
        kg = keygen_path()
        if kg:
            d = tempfile.mkdtemp()
            try:
                keys = make_keys(d)
                for (who, t), pub in keys.items():
                    open(os.path.join(d, "p.pub"), "w").write(pub + "\n")
                    got = subprocess.run([kg, "-l", "-f", os.path.join(d, "p.pub")], capture_output=True, text=True).stdout.split()[1]
                    check("independent fingerprint equals ssh-keygen for %s %s" % (who, t), got == fingerprint(pub))
            finally:
                shutil.rmtree(d, ignore_errors=True)
    elif os.name != "nt":
        print("This test must run on Windows (or use --self-check)."); return 2
    else:
        windows_checks(raw)
    failed = [n for n, ok in checks if not ok]
    print("%d checks, %d failed" % (len(checks), len(failed)))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
