# MarketClaw 企业开通 SOP

## PR #102：云端后续真实失败修复，精确范围42项（2026-11-09）

首轮修复HEAD 029a16b68a78f84e23427af55f5f84bee362ad90 的MarketClaw V1 CI（42561650550）9/9成功，Release Gate（42561650439）已成功越过范围检查，但在此前未执行到的综合回复步骤发现2个真实测试失败。错误位于manual-wecom-reply.test.js:70：旧助手假定导航按钮children[0]直接是名称，图标导航把文字放入span后无法找到按钮。其余业务断言没有被掩盖；本地原样复现13项中11通过、2失败。

最小修复仅改测试助手：在aria-label为销售功能的nav内查找包含精确中文名称的按钮，并明确要求唯一匹配，再执行原onClick。保留未知客户不得借用历史身份/保存跟进、当前推荐优先等全部原业务断言。失败的整个综合步骤重跑47/47通过；范围回归39/39通过。白名单新增且仅新增scripts/manual-wecom-reply.test.js，因此最终42条硬编码精确路径；旧v1.4.31的16项Profile、application 0ee1d23bccde8691913a34e7a8e850796184fd4f和baseline 6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4不变。测试候选仍v1.4.32-unified-entry-test。

此前已通过的完整本地共享主机门禁、构建、安全依赖与scope-guard代码未变化，复用有效结果；本次针对真实失败重跑47项、范围39项，并再次验证已提交HEAD的42项真实范围、冻结运行输入及lint。后续两条云端流水线将完整重新执行，不跳过门禁。本轮无业务代码/数据库/权限/生产变更，无合并或部署；DataZone独立BLOCKED。最终CI结果核验后更新本地唯一Master及PR，避免为结果记录反复改变已验证提交。

## PR #102：独立统一入口候选本地完整门禁通过（2026-11-09）

唯一目标为修复两条CI候选范围并完整验证，不重做统一入口功能、不合并、不部署。已核对PR原HEAD与本地/远程分支均为3bcf0b26582ba20a6cdba6fd9a004259d75719af。检查已有注册和远程标签后选定唯一测试版本v1.4.32-unified-entry-test；未创建正式标签。baseline固定6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4，application固定0ee1d23bccde8691913a34e7a8e850796184fd4f，当前HEAD由真实Git提交验证。

CHANGE_SCOPE：精确41路径=原36+2工作流+Profile及测试2项+security-patch-contract.test.js。原预计38漏计Profile及测试；第41项是沿完整门禁调用链发现必须登记的新依赖安全分支。全部逐项硬编码，无目录通配符；旧v1.4.31的16项Profile逐字节不变。新分支锁定已验收application的package.json及baseline/application依赖锁，没有更改依赖。运行/构建输入冻结、祖先和脏工作区检查保留。应用、OAuth、员工绑定、DataZone实现与数据库不变。DATABASE_CHANGE=NONE。

本地实测全部通过：真实已提交HEAD的41文件范围验收；范围回归39/39（包括旧v1.4.31、新版本逐文件缺失、额外/重复文件、错误baseline、运行变化、脏工作区和祖先拒绝）；依赖安全27个变异拒绝及真实PNG/AVIF回环；npm run test:rc8-shared-host -- --scope-version v1.4.32-unified-entry-test完整PASS；npm run test:scope-guard、npm run test:build-info、npm run lint、npm run build -- --webpack、git diff --check均PASS。本地构建身份ba41afb0e30b（本地冻结提交，随后仅补充本记录）；全部运行与门禁代码无后续变化。日志保留在原维护目录docs/acceptance/2026-11-09-unified-entry-ci-*.log及scope/security日志。Windows完整门禁较慢，拓扑、恢复、安全、传输、夹具故障注入、身份与运维dry-run全部实际跑完，无跳过。最终推送HEAD再核对真实范围和记录lint；云端两条完整结果在唯一Master/PR据实补充。

原工作区全部历史修改与原分支/暂存区保留；使用工具创建的临时隔离检出，node_modules仅链接复用，不安装或复制依赖，不启动Docker/WSL/本地数据库。23个已完成scope-guard临时夹具已逐项清理；约200MB构建输出及隔离检出在云端验收后清理。未SSH、未部署、未发布、未改生产或授权。DataZone授权仍独立BLOCKED；企业微信后台一次性添加入口仍留待获准上线后执行。

UNIQUE_GOAL=统一入口独立候选完整CI通过；DEVIATION_VALUE=预计38校正为41条精确路径，原因已逐项披露；DEVIATION_STATUS=仅必要候选及安全测试适配，无业务扩张；GOAL_PROGRESS=本地全部指定检查通过，云端待执行；PROGRESS_DELTA=解除旧版本范围绑定并完成全部本地后续门禁；已完成=Profile、五个必要CI/测试文件适配和完整本地验收；BLOCKER=云端最终结果待核验，DataZone独立BLOCKED；NEXT_SINGLE_ACTION=推送同一PR并核验两条完整CI。

## 统一企微入口 V1：GitHub 已推送，CI 发布范围检查阻塞（2026-11-09）

负责人本轮已明确确认本地验收通过并授权 GitHub 推送。应用提交 0ee1d23bccde8691913a34e7a8e850796184fd4f 已推送至 codex/wecom-unified-entry-v1，草稿 PR https://github.com/yinuocheng123-cloud/qiweimarket/pull/102 。远程比较确认以 main 6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4 为父提交，仅36个本次文件、无历史诊断提交混入。范围为5个运行文件、package.json、6个测试/验收/检查器脚本、版本记录与索引、唯一Master对应段落、18张截图与3份JSON验收结果。历史AGENTS、53个历史未跟踪文件、原工作分支/HEAD/暂存区及Master历史增量均经哈希或Git树校验保持原样。

CI实测：应用提交的 MarketClaw V1 CI（https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42553919803）共9项，build、typecheck、lint、prisma validate、security scan、database tenant isolation、Fast Sales acceptance、Deep contract safety 共8项成功；shared-host release chain失败。MarketClaw V1 Release Gate（https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42553919883）失败。两者均在 test:rc8-shared-host 使用 v1.4.31-deployment-test 时触发同一断言：candidate requires the exact reviewed P0 file set。既有工作流绑定旧发布候选的完整白名单，新统一入口文件不属于旧候选；不是运行代码编译失败，也不是已通过项可替代的发布验收。Release Gate失败后的测试/镜像构建步骤未运行，不能记为通过。

本轮只提交推送，不为消除红灯扩大旧发布白名单、跳过门禁或创建新正式版本。PR保持Draft，未合并、未发布、未部署，生产和企业配置无变化。数据库/权限/员工绑定/OAuth路由/DataZone均未修改；DataZone授权仍为独立BLOCKED，企业微信后台尚需获准上线后一次性添加统一入口。两轮78/78等本地证据仍有效，真实腾讯手机OAuth验收不由合成测试推断。

UNIQUE_GOAL=仅统一入口V1提交推送GitHub并核查CI；DEVIATION_VALUE=0；DEVIATION_STATUS=范围内；GOAL_PROGRESS=提交推送、远程范围和CI结果核查已完成，CI未全绿；PROGRESS_DELTA=本地验收成果已形成独立远程提交及Draft PR，定位旧发布候选范围阻塞；已完成=36文件范围审计、推送、远程SHA核验、全部10项CI任务结果核查、历史工作保护和本记录；BLOCKER=CI_RELEASE_SCOPE_PROFILE_MISMATCH（2失败/8成功），DataZone独立BLOCKED；NEXT_SINGLE_ACTION=在统一入口候选范围内审查并适配CI版本范围后重新验证，未获合并/部署授权。

## 统一企微入口 V1：负责人已确认，进入 GitHub 阶段（2026-11-09）

负责人明确确认本地验收已经通过，并授权本轮只提交、推送 GitHub 和核查 CI。BLOCKED_OWNER_ACCEPTANCE_MISSING 对本次统一入口本地验收已解除；真实腾讯手机 OAuth、企微后台添加入口与 DataZone 状态仍按各自证据记录，不由本次验收推断。

提交范围：统一入口配置、四图标导航、相关回归与浏览器脚本、必要 test 入口和已验收 scope-guard 修复、版本记录、18张合成数据截图及验收结果。使用远程 main 6ffa8784c3cc6c8c6d4f715a99d0d95a4e0191b4 为父提交，专用分支 codex/wecom-unified-entry-v1；历史诊断提交、AGENTS 未提交修改、其他历史证据及 Master 历史增量均不纳入。原工作分支及暂存区保持不动。GitHub 推送与 CI 结果待下节据实补充。

本轮不合并主线、不创建发布、不部署、不修改生产。企业微信后台仍需后续获准上线后一次性添加统一入口；DataZone授权保持独立 BLOCKED。

## 统一企微入口 V1：本地自动验收通过，待负责人确认（2026-11-09）

本轮按负责人新指令改造一个 MarketClaw 统一入口和四个内部功能按钮；仅本地开发、测试与浏览器验收。旧五小时目标保持清除，历史记录全部保留；管理员核验和 DataZone 历史状态不回退。

当前配置只生成一项：名称 MarketClaw，完整地址 https://market.zhengmu.cn/wecom?target=reply 。平台与企业配置页共用一张卡片，显示“统一入口已生成”，一键复制名称和完整 URL，明确企业微信后台只需添加一次，生成配置不代表企微已安装或入口已添加。下文历史四入口配置表仅供追溯，不再作为新企业配置要求。企业微信后台实际添加尚未执行，须在后续获准上线后一次性添加统一入口。

手机工作区沿用 SALES_TABS 和四个现有业务页面；四按钮为智能回复（对话气泡文字）、参谋部（脑回路）、武器库（资料书库）、跟进记录（勾选清单）。内联 SVG 统一24px/1.75线宽，无新增依赖；四列布局、中文标签、选中边框、键盘焦点及待确认数量保留。修复视觉复查发现的桌面悬停蓝底蓝字，只限定导航。统一入口默认 reply，内部继续使用原有 setTab/probe，不重新 OAuth。

CHANGE_SCOPE：五个指定运行文件；package.json 增加原先缺失的 test 入口（78项本次相关回归，不冒充全仓所有验收脚本）；更新已有配置测试及浏览器脚本、新增统一入口专项测试和本地组件浏览器验收。附带必要最小修复：scope-guard 对唯一 Master 复用已有纯文字记录识别，保留配置代码/代理指令及其他禁项拒绝；增加5个正反例，原回归全部保留。未覆盖原有 AGENTS/历史未跟踪证据/既有 Master 内容。

DATABASE_CHANGE=NONE。OAuth target/start/callback、四条历史路由、lib/auth、prisma、package-lock 和 DataZone 实现均无变更；去掉新增图标函数与导航标记后，工作区业务代码与 HEAD 字节一致。证据：docs/acceptance/2026-11-09-unified-entry/protected-scope.json。

验收结果：npm run test 两轮各78/78，专项 node --test scripts/wecom-unified-entry.test.js 3/3；npm run lint PASS；scope-guard-regression 23组 PASS（含5个新增边界）；npm run build PASS（含 TypeScript 和四条历史入口）。git diff --check PASS。浏览器用本机 Edge、现有 Next/真实 React 组件和实际样式，接口为合成测试数据：390/1280/320三个宽度，平台/企业各一个配置卡、准确复制、四图标及名称、四列/选中/悬停对比度≥4.5、Tab/Enter/Space、无横向溢出、无重复 OAuth、无外部请求、无 React 错误；12组检查 PASS、18张截图。OAuth专项执行真实回调函数但提供商及数据库为模拟，验证 reply/四目标和跨企业拒绝；不冒充真实腾讯或手机登录验收。

失败处理已如实保留：最初 npm test 缺脚本；独立组件打包缺 Next 内部加载器环境，停止适配后改用现有 Next；浏览器清理遇 Windows 权限后在获准权限下完成；首次 lint 因既有 Master 纯文字历史记录误报，修复限定路径识别并完成正反例；视觉发现悬停不可读后修复重验。最终测试以本节结果及日志为准。没有改测试预期掩盖认证/隔离失败。

Git 状态：沿用 codex/yuanpei-reply-failure-diagnostics，HEAD仍为4efe0173b0bcf2723b3db140df4fc698aa120bcb。本轮变更保留工作区，未新增本地提交、未推送、未部署；既有诊断提交未被混合发布。完整本轮diff见 docs/acceptance/2026-11-09-unified-entry/local-changes.diff，截图与结果见同目录；新增版本原始记录见 docs/version-history/2026-11-09-wecom-unified-entry-v1.md。截图是本地合成数据，负责人本轮视觉确认尚未取得。

DataZone授权继续为独立 BLOCKED：企业侧会话内容数据未授权、运行绑定/可信密钥及真实自动消息闭环缺口沿用先前记录，不因统一入口可用而视为解除。本轮未SSH、未操作服务器/腾讯授权/员工绑定/生产数据库。

UNIQUE_GOAL=统一企微入口V1本地改造及验收；DEVIATION_VALUE=仅为指定lint修复唯一Master纯文字记录误报，另含必要专项测试入口；DEVIATION_STATUS=无业务范围扩张，附带检查器修改明确披露；GOAL_PROGRESS=本地实现和自动验收通过；PROGRESS_DELTA=四个外部配置项变为一个入口，内部四图标导航已验收；已完成=代码、两轮回归、专项测试、构建、浏览器截图及本记录；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING（负责人视觉确认待定），DataZone独立BLOCKED；NEXT_SINGLE_ACTION=负责人审阅本地截图与diff，确认后再授权下一阶段GitHub推送。


## v1.4.31限定生产切换已批准，开始执行

负责人明确批准本次确认单全部限定操作及一次性容量例外，不再重复申请。工具仅绑定新SHA/Digest/路径/receipt，原默认门槛、3.5GiB增长和4GiB余量不变，应用运行代码冻结。65项针对性部署/范围/容量检查通过，依赖锁契约通过。正式归档正在本机取得一次，再向生产仅传输TAR避免ZIP重复占用；本机临时空间预计约2GiB。新流式加密备份及源摘要/383项归档可读性检查通过，无明文落C盘，独立恢复待执行。生产未切换，授权恢复未批准。

## v1.4.31 正式制品已验证，待限定生产切换（2026-11-07）

PR100已合并为 c750f9e2ec62d037587dda34680777576f67f561，完整树与负责人验收候选相同。唯一v1.4.31标签对象fbe6dfa199a84cee6598c38cbe48b27fe44c3d71。正式镜像 sha256:bd18c22670c67a22f606ccacabe4c74e1359e23ac919ffdf390c9cff6f5291e1；BUILD_ID c750f9e2ec62。构建42381649019两个job均成功且无跳过，独立拉取身份、模型、隔离迁移和启动通过；未重复构建或已有候选回归。正式身份及原始job结果见 docs/acceptance/2026-11-07-v1431-formal-artifact.json。

负责人真实手机页面验收仅记为可达/可显示 PASS_REAL；无挑战占位状态不计管理员身份失败或成功。临时预览已关闭，本轮缓存65,715,384bytes及下载工具55,390,512bytes回收；截图/日志保留，Next自动修改的tsconfig与next-env恢复。没有新目标、真实OAuth、恢复事务或生产写入。

生产实测仍v1.4.30、三服务健康，新手机入口未上线。固定HTTPS origin及SuiteID匹配，新回调沿同域名。已有备份7项摘要通过；新备份、当前回滚配置保护和新镜像实测空间仍属获批后的切换前硬门槛。当前约11.11GiB可用/91%，旧例外不复用。准确目标、两个退出容器身份及拟议动态限制见 [v1.4.31限定切换确认](docs/acceptance/2026-11-07-v1431-production-confirmation.md)。不提前创建或消费手机挑战，亦不提交恢复。

UNIQUE_GOAL=真实管理员核验入口及原配精材正式可用；DEVIATION_VALUE=0；DEVIATION_STATUS=限定批准范围；GOAL_PROGRESS=手机页面验收关闭、PR100与正式v1.4.31制品完成；PROGRESS_DELTA=候选已成为经过独立验证的正式制品；已完成=合并、唯一Tag、构建、独立验证、当前生产与备份只读核查；BLOCKER=v1.4.31生产切换及当次容量例外未批准；NEXT_SINGLE_ACTION=批准准确v1.4.31切换确认，动态门禁通过后上线并由有效后台会话签发一次手机核验链接。


## PR100 真实手机页面验收通过，限定正式发布批准生效（2026-11-07）

负责人本轮明确回传：手机企业微信正常显示企业微信管理员核验，无此前预览拒绝文案和平台密码框。仅将手机预览页可达、可显示标记 PASS_REAL，并结束此项重复检查；等待有效核验链接是无挑战占位状态，管理员身份/权限均 NOT_VERIFIED，不能记为权限不足或核验通过。

此前批准在手机预览通过后执行PR100候选 a90bc87a4b2302ba7bf365c8a76fed2409fd2b95 合并main、唯一v1.4.31标签、构建及独立验证，条件现已满足。不含生产部署、真实恢复、数据库或员工绑定修改。CHANGE_SCOPE=已审查PR100手机Cookie隔离与只读手机核验10个运行文件及必要测试/范围/记录，运行冻结038f419cdff4e78cc17a6a252f51acc9fd35e1da，不混入临时代理或用户AGENTS修改。DATABASE_CHANGE=NONE。复用准确候选CI9/9及Release Gate通过结果，不重跑完整测试。

本轮生产只读核实：app423898d3d87e / Caddy d19ae10628ed / PostgreSQL07995178be3c健康；实际镜像6ac75b66d9ad93a30078b3fca4bfaa1c2bf628e0da76c5f9c9d69f5855daf039，标签v1.4.30、revision c7b0ba4538904d3e6e090b0b36ee9e287b74d82a，BUILD_ID c7b0ba453890，health ok。容器运行环境残留旧版本变量v1.4.6/58db28a，但Next编译时注入身份及镜像标签/BUILD_ID一致为v1.4.30，不能据环境变量误报版本。根盘实测可用11928985600 bytes，使用91%。PR100本轮尚未进入生产。旧容量例外不沿用。

UNIQUE_GOAL=正式只读管理员手机入口及原配精材可用；DEVIATION_VALUE=0；DEVIATION_STATUS=已批准范围内；GOAL_PROGRESS=手机页面验收关闭、正式发布获准；PROGRESS_DELTA=由待手机确认转为负责人真实页面验收通过；已完成=Master同步及当前生产身份只读核查；BLOCKER=正式制品尚待构建、新版本生产切换未批准；NEXT_SINGLE_ACTION=合并准确PR100并完成v1.4.31正式制品验证，随后形成精确生产切换确认。真实短期链接须在生产就绪且原配精材有效后台会话内生成，不提前消费。


## PR100 只读预览拒绝修复（2026-11-07 22:14 北京时间）

真实手机本轮仍未通过，负责人看到 Not available in preview；此前条件发布批准未触发。精确搜索确认唯一来源为本轮 release-artifacts/admin-phone-owner-preview-20261107/readonly-preview.cjs 的404分支：未知路径或核验页带任意查询参数即拒绝。修复前复现原入口307/核验页200，而两条核验路径带参数和根路径均返回该文案。原代理未留请求证据，无法证明手机具体命中了哪项，不能归因腾讯或OAuth。

仅修复临时代理：两个核验路径忽略查询参数（不传入应用），根路径固定307到核验页，兼容末尾斜线；上游跳转仅允许这两个路径，继续剥离Cookie、拒绝API/后台及所有写请求。新增随机请求ID、已知路由类别、状态及是否带参数的脱敏日志，不记录参数值、Cookie、身份信息。PR100运行代码未改，生产未动，没有创建账号、绑定或恢复授权。

代理重启导致Windows子进程旧隧道退出，旧地址出现530，已如实识别并更换临时通道。新HTTPS入口 https://abu-seq-featured-barrier.trycloudflare.com/ 。独立干净Edge手机尺寸及企微UA（并非真实手机）验证三种入口：原/admin路径、附加from参数、根路径，均307→/wecom/admin-identity 200；均显示企业微信管理员核验、等待有效核验链接、未通过，密码框0、拒绝文案0、脚本错误0、六项JS/CSS全部200、API调用0。隔离边界6项通过：后台/API404，写入405。实际截图及逐跳结果见 docs/acceptance/2026-11-07-pr100-preview-proxy-fixed.png / .json。上游22:58:23到期，负责人入口告知可用至22:55。

UNIQUE_GOAL=PR100手机预览可访问；DEVIATION_VALUE=0；DEVIATION_STATUS=仅临时预览链路修复；GOAL_PROGRESS=外网真实渲染3/3通过；PROGRESS_DELTA=消除已复现的预览参数/根路径误拒绝；已完成=精确归因、最小代理修复、外网跳转与资源验证、隔离检查；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING，真实手机未验证；NEXT_SINGLE_ACTION=负责人手机企微打开新HTTPS根入口一次验收。禁止据此合并、发布、部署或恢复授权。


## PR100 手机预览网络通道修复（2026-11-07 22:05 北京时间）

负责人手机反馈原局域网地址无法打开，本次归类为访问通道未通过，不推断OAuth失败。原进程存活、IP仍192.168.1.72，原监听仅该IP，localhost拒绝；本轮仅重启独立无数据库预览为0.0.0.0:33533，localhost/LAN均200。Windows当前入站默认BlockInbound；读取完整规则和新增仅本地子网33533规则均系统拒绝访问，没有修改防火墙。手机AP隔离/VPN/HTTP限制未经直接证实，不猜测原因。

按负责人允许的HTTPS备用路径，使用Cloudflare官方2026.10.7二进制（SHA256 2493dbc168923bb3e59e5e7716f71deced92992eea9acd6e9d74f84ac7751343），临时只读代理仅允许两条候选身份页面及静态资源，剥离Cookie、阻止API和写入，不连接生产数据。实际公网独立Edge手机尺寸验收：HTTPS页面200、7个页面/静态资源全部200、密码框0、页面脚本错误0，GET /api/health=404、POST mobile/start=405。Node网络探测曾ECONNRESET，但真实Edge外网访问通过；不以该结果保证所有手机网络已通过。

新入口：https://encoding-yellow-performs-teams.trycloudflare.com/admin/wecom-identity 。页面保持候选真实未验证状态，不注入企业或伪造管理员身份。截图及机器证据分别为 docs/acceptance/2026-11-07-pr100-https-preview.png、2026-11-07-pr100-preview-network.json。临时工具约53MiB，代理/通道限时1小时；上游预览于22:58:23到期，因此告知负责人有效至22:55。验收后停止并清理本轮可重建工具缓存，不清历史证据。

UNIQUE_GOAL=解决PR100手机预览访问；DEVIATION_VALUE=0；DEVIATION_STATUS=无生产改动；GOAL_PROGRESS=真实HTTPS候选页面及资源验证通过；PROGRESS_DELTA=原LAN不可达替换为已验证HTTPS只读入口；已完成=监听/网络排查、隔离预览与证据留档；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING；NEXT_SINGLE_ACTION=负责人手机企业微信打开新HTTPS入口一次确认。条件发布批准仍以本人验收通过为前提；未合并、打标签、部署或恢复授权。


## PR100 负责人手机预览待验收（2026-11-07）

负责人确认手机可连接电脑同一 Wi-Fi；手机预览验收通过后，条件批准 PR100 候选 a90bc87a4b2302ba7bf365c8a76fed2409fd2b95 合并、v1.4.31 唯一标签、正式构建及独立制品验证。不含生产部署、授权恢复、数据库或员工绑定修改；不再重复请求同范围发布批准。

当前副本临时 LAN 预览：http://192.168.1.72:33533/admin/wecom-identity 。运行代码与候选一致；未连接数据库、腾讯接口，未启动 Docker/WSL。实测原入口307转 /wecom/admin-identity，目标200，显示企业微信管理员核验、等待有效核验链接、未通过，不含密码输入框。此结果仅证明无平台 Cookie 时进入候选只读页面，不代表真实腾讯 OAuth 或管理员验证成功。预览限时至北京时间22:50:39；结束后回收本轮缓存并还原 Next 自动生成配置变更，保留历史资料和用户 AGENTS 修改。

UNIQUE_GOAL=PR100真实手机预览及验收后限定发布；DEVIATION_VALUE=0；DEVIATION_STATUS=未扩大范围；GOAL_PROGRESS=LAN预览启动且HTTP跳转实测通过；PROGRESS_DELTA=已有可供本人手机打开的候选入口；已完成=无Cookie入口检查及Master同步；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING；NEXT_SINGLE_ACTION=负责人手机企业微信打开预览并确认未出现邮箱密码页。


## market19 手机管理员核验修复：云端完整通过（2026-11-07 21:45 北京时间）

Draft [PR100](https://github.com/yinuocheng123-cloud/qiweimarket/pull/100) 最终候选 `a90bc87a4b2302ba7bf365c8a76fed2409fd2b95`，运行代码冻结 `038f419cdff4e78cc17a6a252f51acc9fd35e1da`。完整CI [42377771159](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42377771159) 9/9成功；Release Gate [42377771606](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42377771606) 成功，无失败步骤。旧头Gate42377661765已明确取消为superseded，不计为最终候选验收。

本轮产出为修复手机浏览器隔离造成的普通登录页拦截：后台签发一次性短期挑战、手机只读OAuth、精确官方应用管理员匹配、结果绑定原后台会话。17项身份/路由安全、6项员工入口/会话、37项范围、认证边界、TypeScript、依赖锁及9项实际双浏览器验收通过；真实腾讯未调用。最终代码审查补充公开挑战请求流200字节上限，17项测试再次通过，其余正常浏览器流程证据复用。

CHANGE_SCOPE=10个限定运行文件、3个测试文件、5个必要CI选择/范围文件及5个证据/版本/Master文件；PR另保留3份此前未进入main的部署结果原始记录，不含新运行变更。DATABASE_CHANGE=NONE；恢复事务、普通员工登录、授权状态、既有员工绑定、Schema、依赖、生产配置未改变。用户并行AGENTS.md修改及历史未跟踪资料保留未提交。临时合成数据库正常停止，Next/Edge退出；仅移除本轮创建的数据库目录69,616,903bytes和Next缓存72,611,948bytes，原始证据保留，未启动Docker/WSL。

生产仍为此前已验收v1.4.30，新手机入口尚未上线。v1.4.31标签只读确认尚不存在；新正式发布尚未批准或执行。下一阶段需批准上述准确候选的正式修订发布；正式制品取得后按实际安全条件处理生产切换，旧容量例外不复用，不执行原配精材恢复。旧五小时目标继续停止，不新建或恢复目标；仍沿market19。

UNIQUE_GOAL=原配精材正式授权及员工手机正常登录；DEVIATION_VALUE=0；DEVIATION_STATUS=限定手机身份入口修复；GOAL_PROGRESS=本地真实隔离浏览器与云端门禁均通过；PROGRESS_DELTA=修复候选由本地推进至CI9/9及Gate成功；已完成=故障复现、最小修复、GitHub留痕、完整候选验证和临时资源关闭；BLOCKER=新运行修订的明确版本发布批准及后续真实管理员/手机验收；NEXT_SINGLE_ACTION=批准PR100准确候选作为v1.4.31正式修订，保持恢复未执行。

## market19 连续执行：手机身份核验入口修复（2026-11-07）

本地修复已提交为 `08a5e3777205421fab996ffd20b5c8c560c7d5e7`，仅10个运行文件和3个测试文件。公网无Cookie实测307到普通登录，根因与用户手机一致。新路径由已认证后台发起短期挑战、手机独立Cookie只读OAuth、结果绑定原后台；手机无法获取平台会话或调用恢复确认。17项身份/接口安全测试、6项员工入口/会话回归、认证边界检查、TypeScript及范围检查通过。真实Next/Edge双浏览器、31迁移合成数据库验收9/9 PASS_TEST；腾讯为模拟，未触发真实授权。首次浏览器暴露同页fragment未重挂载，已修复hashchange并完整复测9项。照片与结果见[本轮证据](docs/acceptance/2026-11-07-admin-phone-handoff.json)、[手机页面](docs/acceptance/2026-11-07-admin-phone-mobile.png)、[原始版本记录](docs/version-history/2026-11-07-admin-phone-handoff.md)。

本轮临时数据库已正常停止、Next与Edge已退出；没有使用生产数据或新增外部调用。恢复事务、普通员工登录、数据库结构、依赖和发布工具均不变。独立23文件候选范围及37项范围回归通过，云端CI/Gate接下来以准确提交运行。生产仍是既有v1.4.30，新手机入口尚未部署，不能发给管理员冒充可用。旧目标仍停止，market19继续执行。

负责人明确要求旧五小时目标保持停止，不重新启动、不删除历史、不新建重复目标；后续统一沿当前 market19 执行链继续。v1.4.30 已正式部署且三个服务健康的既有结果保留。真实手机反馈：打开 `/admin/wecom-identity` 进入通用邮箱密码页，管理员 OAuth 未执行，不能标记身份核验或正式授权通过。

本地实际追踪确认：`proxy.ts` 未将该入口列为公共 OAuth 入口；页面、start 和 callback 均要求平台代管 Cookie。手机企微与桌面浏览器会话隔离，不能要求其自动共享 Cookie。当前分支 `codex/admin-identity-mobile-handoff` 从 `dd13640` 延续；既有 AGENTS.md 用户修改和未跟踪资料保留，不混入代码提交。

本轮限定修复为：已认证后台生成短期一次性手机核验挑战，手机独立 Cookie / state 完成只读第三方 OAuth，精确匹配企业和应用管理员，结果仅关联原后台会话；手机不获得平台登录或恢复权限。保留原正式恢复事务及明确确认，禁止账号/绑定/授权写入。尚未完成代码、测试、GitHub门禁或新版本部署，不把方案写成已完成。剩余：手机入口修复与实际隔离浏览器验证 → GitHub门禁及适用发布安全条件 → 一次真实管理员身份验证 → 经明确确认的恢复与员工手机四入口验收。

UNIQUE_GOAL=MarketClaw正式上线、原配精材授权恢复及手机正常登录；DEVIATION_VALUE=0；DEVIATION_STATUS=继续原执行链；GOAL_PROGRESS=v1.4.30部署完成，手机身份核验故障已定位；PROGRESS_DELTA=新增真实失败证据及Cookie/路由根因；已完成=生产部署验收、入口代码追踪；BLOCKER=手机只读OAuth入口仍需修复，恢复未执行；NEXT_SINGLE_ACTION=完成一次性跨浏览器身份挑战及隔离验证。不恢复旧计时目标，不另建平行Master。

## 已提供真实管理员只读核验入口（2026-11-07，部署后）

已核对v1.4.30页面及start/callback处理：`/admin/wecom-identity`显示“企业微信管理员核验”，按钮为“核验我的应用管理员身份”；需已有正式Tenant的平台代管会话，使用SuiteID、snsapi_base、独立state/Cookie和一次性OAuth code。回调不调用普通员工绑定函数，不执行恢复。已向程道敖提出一次真实手机企微操作请求，要求只核验，返回管理员身份/应用权限结果与时间；登录页、权限不足或企业不明确即停止，不按同名或人数猜Tenant。没有要求再次安装、生成预授权码或提交正式授权。

该请求尚未收到本人结果，不能声明管理员验证通过。明确禁止本轮勾选或点击恢复确认；此前部署批准不覆盖真实恢复。未代替管理员操作、未创建核验会话、未调用腾讯接口或修改生产数据。NEXT_SINGLE_ACTION=等待本次真实管理员身份核验结果；随后只读取证。真实恢复与手机业务四入口仍未完成。

## v1.4.30 已部署并独立验收（2026-11-07 20:33 北京时间）

负责人已批准精确生产切换，并补充明确批准PR99提交 `16755f79e68b0391c62bc08fe4dc604992f748a2` 合并。PR99合并SHA `1e017a088c22b8b19b43c4758f1565d0438854ef`；工具CI42372113729为9/9成功、Gate42372113726成功。运行代码仍为 `c7b0ba4538904d3e6e090b0b36ee9e287b74d82a`，未混入新应用代码，未重新构建或下载镜像。此前自动审批明确拒绝未明示的PR99合并，取得精确追加授权后才执行，没有绕过。

20:30:19启动唯一受监督正式流程，20:31:36正常结束，20:33独立回读：生产v1.4.30，BUILD_ID `c7b0ba453890`，官方index `sha256:230cf82e6182e3377bfc3d73487305c813e64510e9fd91c44ba6611b3239ff7b`；实际运行linux/amd64平台Digest `sha256:6ac75b66d9ad93a30078b3fca4bfaa1c2bf628e0da76c5f9c9d69f5855daf039`。二者按官方归档/平台映射验证，不混为同一字段。应用、Caddy、PostgreSQL均healthy、重启0，公网health200；原数据库容器ID不变，其他服务前后快照一致。

新生产数据库流式加密备份 SHA256 `742c52debfb87b538f42beae2ce644336ca7d00a34efe89f2593391941c7a0af`，383归档条目，真实无网络tmpfs恢复48表/31迁移通过；C盘无明文文件，密钥仍在受保护Windows证书存储。正式脚本当次备份 `/opt/marketclaw/backups/1.4.30-c7b0ba4-predeploy-20261107T123019Z` 摘要与恢复标记验证通过，rollback.env/runtime.env及旧v1.4.29镜像保留。生产客户/知识/绑定/授权/尝试计数与部署前一致，全部员工绑定和授权行摘要一致。未执行授权恢复或业务数据修复。

包括制品准备在内，采样峰值新增1,851,375,616 bytes（约1.72GiB），最低剩余11,183,271,936 bytes（约10.42GiB）；独立验收时剩余11,971,203,072 bytes（约11.15GiB）。满足本次3.5GiB增长上限及4GiB最低余量。一次性receipt为ENDED/cancelled=false，不可复用。只移除了已批准的两个旧退出候选容器本体；本轮无网络恢复容器、三个合成预览容器及两条临时隔离网络已按任务临时资源规则关闭回收。所有镜像、卷、备份、源码副本及验收证据保留。

版本资产只读盘点：N=v1.4.30，N-1=v1.4.29回滚标签/配置已核验；另存在v1.4.25、v1.4.4、v1.4.3历史标签，须另行依赖及保留复核，不自动清理、不承诺未经测量的独占可回收空间。没有停止其他业务服务。

DEPLOY_STATUS=DEPLOYED_AWAITING_AUTHORIZATION；VERSION=v1.4.30；COMMIT=c7b0ba4538904d3e6e090b0b36ee9e287b74d82a；HEALTH_STATUS=3/3 healthy；ROLLBACK_READY=旧镜像/配置及新备份恢复已验证，未执行真实生产回滚；SCOPE_AUDIT=仅已批准应用制品和限定工具；DATABASE_CHANGE=无Schema差异、无业务或授权写入；REGRESSION_STATUS=完整CI/Gate及生产smoke通过，真实腾讯/手机仍NOT_VERIFIED；BLOCKER=本轮未批准真实授权恢复，需管理员只读身份核验及另行明确确认。

UNIQUE_GOAL=原配精材正式授权及手机四入口可用；DEVIATION_VALUE=0；DEVIATION_STATUS=限定批准范围内；GOAL_PROGRESS=v1.4.30生产部署验收完成；PROGRESS_DELTA=由隔离预览推进为真实生产v1.4.30；已完成=准确制品切换、备份恢复、动态门禁和独立生产验收；NEXT_SINGLE_ACTION=进入真实管理员身份核验阶段，恢复操作保持未执行。完整机器结果追加在现有[验收证据](docs/acceptance/2026-11-07-v1430-server-preview-evidence.json)，不把四入口路由探测当成手机验收。

## 长期执行原则修订（2026-11-07）

用户明确授权在已确认目标和范围内连续执行；长期规则统一见 [AGENTS.md：目标授权与连续执行](AGENTS.md#目标授权与连续执行长期原则)。必要代码、PR/合并、检查构建及已批准部署的范围内工具修复无需逐步再审批；真正的不可逆数据、企业授权/权限、本人管理员确认、超范围或安全门禁问题保留停止边界。所有操作汇总在本 Master，原始证据通过链接引用，不另建执行体系。

本次仅修订上述规范和本记录，未改变应用、制品、部署参数或企业授权。已核对执行会话 market19：PR99 精确提交已获批准并合并，v1.4.30 已批准部署正在执行；由现有执行链继续，禁止重复启动或并发修改生产。最终部署及业务验收结果以该执行链的新证据更新为准，不将本记录视为部署完成。

## v1.4.30 生产切换获限定批准（2026-11-07）

负责人已明确批准既有确认单的v1.4.30切换，精确目标沿用问题及确认单完整SHA `c7b0ba4538904d3e6e090b0b36ee9e287b74d82a` / index Digest `230cf82e6182e3377bfc3d73487305c813e64510e9fd91c44ba6611b3239ff7b`；回复中的省略SHA不是另一个目标。额外明确新增占用不得超过3.5GiB、剩余至少4GiB。既有监督器保守启动容量计算保持不变，另加仅本次3.5GiB实际增长硬上限；对应边界测试后走原PR99门禁。不得以旧6GiB增长上限执行本次批准。只允许两个确认过的退出候选容器本体移除；保留镜像、卷、数据、回滚配置。未批准授权恢复、改active或删除企业。

## v1.4.30 预览及限定部署工具门禁完成（2026-11-07 20:16 北京时间）

Draft [PR99](https://github.com/yinuocheng123-cloud/qiweimarket/pull/99) 最终工具提交 `284f7ac34d0da24249479cfc989c11f1432ad95d`：完整 CI [42371181056](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42371181056) 9/9成功；Release Gate [42371181033](https://github.com/yinuocheng123-cloud/qiweimarket/actions/runs/42371181033) 成功、无跳过步骤。首次门禁暴露当前工作流测试仍检查旧v1.4.29字面值；改为精确新profile并拒绝旧profile，36项范围回归通过，其他安全断言未删减。没有修改应用或重新构建正式镜像；正式制品仍对应c7b0ba4及已记录的index230cf82e/平台6ac75b66。

最新限时只读复核：三个生产及三个独立预览容器全部running/healthy、restartCount=0，容器ID及镜像不变。根盘可用13,036,773,376 bytes（约12.14GiB），空闲inode6,685,139；相对10GiB保守需求有约2.14GiB额外余量，执行前必须重测。生产仍v1.4.29，未移除旧候选容器、未创建容量例外凭据、未启动正式切换、未恢复授权。新备份及恢复检查仍属于获批后正式执行前置，不把旧备份或合成迁移测试冒充当次生产备份验证。

UNIQUE_GOAL=原配精材正式授权及手机四入口可用；DEVIATION_VALUE=0；DEVIATION_STATUS=候选检视及必要部署兼容范围内；GOAL_PROGRESS=独立预览、回滚保护、工具云端门禁完成；PROGRESS_DELTA=PR99最终SHA完整CI与Gate成功；已完成=正式制品和独立预览真实检视、14项部署工具测试、36项范围测试、精确13文件冻结检查；BLOCKER=本次精确生产切换及容量例外尚未获批，真实管理员和手机验收未执行；NEXT_SINGLE_ACTION=负责人答复既有v1.4.30生产切换确认单。此结果记录在门禁完成后补充，不改变被验证提交或正式制品身份。

## v1.4.30 独立预览完成，生产切换待确认（2026-11-07 19:58 北京时间）

后续本地发布路径核查发现：监督器还会额外计入压缩/展开暂存2.5GiB，保守总需求应为10GiB（操作6GiB+保留4GiB），不是前述审批问题中的7.5GiB；确认单已纠正且未放宽公式。当前约11.95GiB仍可覆盖该预算，真实切换时必须重新实测。监督器只允许registry参数，而当前制品已按官方离线归档验证；已在独立分支codex/v1430-preview-deploy最小绑定v1.4.30，并仅允许精确私有归档/校验文件对交给原有离线发布路径。14项针对性测试和精确范围测试通过；首次依赖检查误用环境变量选择profile，已改用脚本正式--scope-version参数，不修改依赖。运行代码及镜像不变，不重建，生产批准仍待回复；尚未部署新工具或创建例外凭据。

正式制品已到服务器并按官方归档契约核验，BUILD_ID/SHA正确；registry index `230cf82e…39ff7b` 与离线平台 manifest `6ac75b66…af039` 已区分记录。独立 app/Caddy/PostgreSQL 三服务 healthy；31项迁移仅应用于 tmpfs 合成数据库。实际 Edge 手机宽度检查5/5 PASS_TEST，核验页明确“未通过/未确认”，没有未验证恢复按钮；合成库授权、交换和员工绑定均0。真实腾讯与员工手机验收仍未执行。原11个运行容器身份/启动时间/重启计数均不变，生产仍v1.4.29。

制品实际展开1,077,235,712 bytes；加载每秒采样最大磁盘增长1,818,509,312 bytes；剩余约11.95GiB、df使用率90%。没有重复服务器构建、没有修改运行代码或数据库结构。回滚标签和9份受保护配置均验证。临时本机Edge/SSH隧道已关闭；三个独立合成预览容器限额保留待确认，不连接生产数据库，不可从公网访问。

[本次唯一切换确认及完整结果](docs/acceptance/2026-11-07-v1430-preview-and-switch-confirmation.md)。已向负责人提出一次具体批准请求，绑定v1.4.30准确SHA/Digest、限定容量例外、两个退出候选容器本体、必要备份检查及既有脚本目标适配；未执行这些生产切换动作。默认35GiB/70%没有更改，旧例外没有复用。当前正式发布制品完成不等于企业恢复完成。

UNIQUE_GOAL=原配精材正式授权及手机四入口可用；DEVIATION_VALUE=0；DEVIATION_STATUS=已批准制品及隔离预览范围内；GOAL_PROGRESS=正式制品可检视，回滚资产已保护；PROGRESS_DELTA=新增服务器隔离预览三服务健康及5项真实浏览器检查；已完成=PR98正式发布、独立验证、源码副本、回滚保护和合成预览；BLOCKER=本次生产切换及容量例外待批准，随后真实管理员确认和手机验收待执行；NEXT_SINGLE_ACTION=负责人确认精确生产切换范围。

## PR98 正式制品与独立服务器预览（2026-11-07，进行中）

负责人已明确批准 PR98 候选 `c3ad1b5f73878eaa89f2bb72c5a127ebb262ad85` 正式发布。PR98 已合并，合并 SHA `c7b0ba4538904d3e6e090b0b36ee9e287b74d82a` 与候选 Git tree 完全一致；运行代码冻结不变。唯一标签 `v1.4.30`，BUILD_ID `c7b0ba453890`。正式镜像 index Digest `sha256:230cf82e6182e3377bfc3d73487305c813e64510e9fd91c44ba6611b3239ff7b`。正式构建和独立拉取/身份/隔离迁移/启动验证 run `42367879844` 两个 job 全部成功。复用候选 CI 9/9、Release Gate 与既有本地验收，没有重跑或扩大运行代码。

本轮最新负责人指令明确允许服务器独立源码副本、本地构建和隔离预览，覆盖此前仅限本地构建的项目条款；不允许修改运行目录、连接生产数据库做预览或直接切换生产。正式制品已完成构建，服务器现有 build cache 为 0、MemAvailable 约 1.21 GiB，因此本次复用同一已验证制品准备预览，不再为同一版本重建。此选择不冒充服务器本地构建已经完成。后续必要源码修改须回到 GitHub 可追踪版本。

19:23—19:31 北京时间只读实测：生产仍 v1.4.29 / `f641be5ab6a0de74b2572ce7b72044d5426457a5` / BUILD_ID `f641be5ab6a0` / Digest `sha256:256830874d0ed4e4cc229b420b5f2e6ee209ac888bcecefd8c4cb59d17093c97`；应用、Caddy、PostgreSQL 均 running/healthy、restartCount 0。根盘可用约 14.65 GiB、df 使用率 88%、空闲 inode 6704456。新代码没有 schema/迁移差异。历史备份校验及恢复记录有效，但不等同于下一次生产切换所需新备份。

已建立本地回滚标签 `marketclaw-rollback:v1.4.29-f641be5ab6a0`，未改变运行容器。独立目录 `/opt/marketclaw/preview/pr98-c3ad1b5-20261107`（0700）；`production-protection` 内保存三个容器启动/网络/卷映射及9份配置（0600）。索引 SHA-256 `bc1e2bcc0e8f5dc3f3500356f51bd352b62623dc5c4d7097e1d8de0b0e20df6c`。配置含敏感值，仅留服务器保护目录，不输出或进入 Git。指定 c3ad1b5 源码已通过 Git archive 放入独立 source 目录，归档 SHA-256 `06c710a05b7cb044db165b8e42e41405fae9e15bf918fec969e066fb87465322`；不含本地未提交 Master 或旧未跟踪文件。

正式离线制品正在传输至独立目录，尚未声明预览或生产部署完成。预览仅使用合成数据库和内部 Docker 网络，不加载生产凭据，不触发真实腾讯授权恢复。未删除旧镜像、没有全局清理、没有重启生产服务。PR93/PR97保持原状。实际新备份、动态切换余量和精确生产切换批准仍待后续阶段。

UNIQUE_GOAL=原配精材正式授权及手机四入口可用；DEVIATION_VALUE=0；DEVIATION_STATUS=按最新独立预览授权执行；GOAL_PROGRESS=正式制品已验证，生产保护与独立源码已准备；PROGRESS_DELTA=PR98合并、v1.4.30唯一制品和回滚快照完成；已完成=正式发布及保护准备；BLOCKER=独立预览尚未完成，生产切换未批准，真实管理员/手机验收未执行；NEXT_SINGLE_ACTION=完成已验证制品传输并启动隔离预览。

## PR98 最终候选门禁（2026-11-07 16:22 北京时间）

候选 `c3ad1b5f73878eaa89f2bb72c5a127ebb262ad85`，运行代码冻结 `e314ef599d3287b1e519365a52b99542df2dd3fd`，Draft PR98： https://github.com/yinuocheng123-cloud/qiweimarket/pull/98 。完整 CI 9/9 通过（run 42354670228），Release Gate 通过（run 42354670194）；门禁含新增只读身份及完整迁移恢复测试、原有安全/隔离检查、生产构建和候选容器集成。此前失败的测试夹具及冻结SHA不同步已修正，未放宽安全检查。

本地有效结果：82项相关自动化、13项完整31迁移的合成PostgreSQL检查、8项实际Next/Edge本地浏览器检查。腾讯响应明确为模拟；真实OAuth、企业恢复和手机四入口仍 NOT_VERIFIED。临时数据库/本轮Next输出已停止清理，证据保留。既有四入口和集中复制配置页复用，不新增入口，不声称腾讯后台配置成功。

本轮只读生产仍为 v1.4.29，Commit `f641be5ab6a0de74b2572ce7b72044d5426457a5`，BUILD_ID `f641be5ab6a0`，Digest `sha256:256830874d0ed4e4cc229b420b5f2e6ee209ac888bcecefd8c4cb59d17093c97`，应用/Caddy/PostgreSQL均healthy。最近可用空间14.716GiB，空闲inode6704373，当前镜像展开368848888字节。新候选未构建正式制品，动态部署峰值、当次备份恢复及新容量例外未通过/未批准，不能切换。没有生产写入、授权恢复、部署、合并或新标签；PR93/PR97保持原状。

CHANGE_SCOPE=24文件，仅独立管理员OAuth/恢复页面及处理、官方只读证明、显式恢复事务、迟到事件审计保护、必要测试/精确CI范围和项目记录；普通员工登录、依赖、数据库结构、Compose及生产配置不变。DATABASE_CHANGE=无Schema/迁移；未来真实确认事务仅更新目标规范授权并新增加密审计，保留完整旧cancelled快照、12条exchanged、测试保护、员工绑定及业务数据。此事务尚未在生产执行。

UNIQUE_GOAL=原配精材正式授权及手机四入口可用；DEVIATION_VALUE=0；DEVIATION_STATUS=限定范围；GOAL_PROGRESS=可审查候选及完整云端门禁已通过；PROGRESS_DELTA=PR98最终SHA双门禁全绿；已完成=本地实现、隔离验收、Draft PR及云端验证；BLOCKER=BLOCKED_OWNER_ACCEPTANCE_MISSING及新修订发布批准，生产动态门禁/真实管理员确认/手机验收待执行；NEXT_SINGLE_ACTION=负责人验收本地确认页并批准精确候选的正式修订发布。此门禁结果记录为候选验证后的本地更新，不冒充已进入c3ad1b5或生产。

## 管理员核验与已安装恢复候选（2026-11-07）

当前生产只读实测仍为 v1.4.29，三个服务 healthy，本轮未部署。独立 OAuth 身份核验及明确确认后的恢复事务已在本地实现：不调用普通员工绑定回调，不创建 formal_pending，不消费旧 AuthCode，保留12条 exchanged、test_pending、员工绑定与完整加密取消历史。82项相关自动化、13项完整迁移隔离数据库、8项本地浏览器检查通过；腾讯响应为合成，真实管理员身份与手机验收仍 NOT_VERIFIED。

原本地修复分支保存为 edd112d，本次候选分支 codex/admin-identity-readonly 基于 main 8d535fb；不得将候选当作生产版本。完整依据和范围见 [本轮版本记录](docs/version-history/2026-11-07-admin-identity-recovery.md)。Draft PR98 已创建。初次CI 9/9通过，Release Gate发现合成管理员密码占位值不符合迁移约束，现已使用既有摘要函数修正；另已复现并修复恢复后迟到通知清空旧交换证据的问题。最终提交云端验证待完成。正式发布与部署需要绑定新提交的负责人批准；此前批准不自动延用。

UNIQUE_GOAL=原配精材正式授权及手机四入口可用；DEVIATION_VALUE=0；DEVIATION_STATUS=限定范围；GOAL_PROGRESS=核验与受控恢复本地闭环已验证；PROGRESS_DELTA=从无只读入口推进到可测试候选；已完成=本地实现和隔离验证；BLOCKER=云端门禁及新版本批准、真实管理员确认尚缺；NEXT_SINGLE_ACTION=完成当前候选 GitHub 门禁。


## 应用管理员官方只读查询（2026-11-07 15:33 北京时间）

本轮负责人仅批准一次短期suite token和一次管理员名单查询。最新suite_ticket事件15:28:32，落库15:28:32.925，查询时270秒，Suite匹配；来源为验签解密后的suite_ticket处理器持久化记录。get_suite_token一次HTTP200（264ms，expires_in=7200），get_admin_list一次HTTP200/errcode0（289ms），Agent1000014/原配精材正式Corp与Tenant上下文一致。没有刷新或重试，没有生成预授权码，没有生产写入或授权恢复。

官方返回3条UserID，auth_type均为1；此值只证明对应用有管理权限，不证明企业超级管理员，也不能凭姓名认领。完整非凭据身份标识及来源记入同一版本记录。当前操作人的OAuth CorpID/UserID尚未取得，身份结论UNKNOWN，恢复前置尚未满足。

OAuth未执行：现有/api/wecom/oauth/callback调用会自动刷新凭证的getTrustedEmployeeIdentity；对active企业还可能调用onboardAuthorizedSalesMember及ensureWecomMemberIdentity写账号/绑定。没有现成只读回调能将当前人员身份与本次管理员名单安全匹配。本轮不引导用户走该登录入口，不冒险依赖cancelled提前返回作为通用只读保障。后续只需解决只读OAuth身份接收与匹配，不再重复安装或预授权预览。

## 已安装分支真实预览结果（2026-11-07 15:22 北京时间）

本节更新此前“网站入口待预览”的结论，不覆盖历史记录：负责人实际打开本轮唯一预览链接，腾讯显示“你已添加该应用”，只有“前往查看”；点击后进入既有 MarketClaw 专业版详情，AgentID=1000014、管理员授权、5人、有效期至2027-10-28。未出现新管理员确认页。这是现有安装证据，不是新的授权或正式转换验收。

15:22:27生产只读核查（窗口从15:12:45开始）：新增/更新授权尝试0、目标或未解析企业授权通知0、目标正式/普通意图0；目标12条exchanged不变；历史1000002仍cancelled，updatedAt仍2026-10-28 10:17:58.647。最近formal_pending仍597633180f50，13:16:18创建、13:26:18过期、未领取/消费。应用与Caddy日志未发现相关条目；非完整HTTP访问日志，不据此声称腾讯绝未发请求或绝未生成AuthCode。

官方90597说明网站成功确认后通过redirect_uri返回auth_code；100964说明网站流程不推送create_auth，change_auth仅在真实授权配置变更时推送且不携带新AuthCode。本次实际安装入口已进入已安装分支；未找到适用于“不改变安装/权限、再次确认同一已安装应用”的官方通用入口，也不能声称腾讯所有场景均不支持。禁止重复取码、改变可见范围、卸载或重装来制造事件。

最低影响替代方向是“已安装授权的受控对账恢复”，不是重复安装：须先证明目标企业当前管理员身份及新的明确恢复确认，结合当前官方授权信息、既有永久凭证归属、取消事件排序及审计，再评估复用正式事务的最小适配。现有代码不支持直接这样恢复；本轮仅记录候选，不调用接口、不实施、不改生产授权。唯一下一步：核实官方管理员身份确认能力能否安全满足该恢复前置。

状态BLOCKED；本轮仅只读生产查询及本地证据更新，无授权状态/员工/应用配置变更。

本轮预览补查（2026-11-07）：D / 未生成预览。现有进程私有 token 缓存没有受支持的只读读取入口，不能确认可复用有效凭证；未调用会自动刷新 token 的取码函数，无生产写入。网站回调 expires_in 本地校验及截止时间约束已补齐，新增5项针对性测试和类型检查通过；未重跑79+14项、未部署。详见下方同一版本记录的 Follow-up。

## 已安装企业受控衔接本地修复（2026-11-07）

**BLOCKED：本地必要修复已验证，原配精材真实正式授权和手机登录尚未完成。** 无生产操作、无腾讯授权调用、无旧码消费。本地分支codex/installed-authorization-handoff，原HEAD caf130fd；没有推送/合并/发布，未把PR97候选当作生产代码。

- 官方现行通知文档100964确认change_auth由真实授权配置变更触发但不携带新AuthCode；现有处理器只更新active，不具备本次正式转换资格。没有证明普通后台操作会携带新formal意图State，因此未新增按时间窗口自动恢复cancelled的分支。
- 唯一推荐验证候选是既有服务商网站正式确认链路：通过redirect_uri取得auth_code，不等待create_auth。但文档90597未保证已安装企业能再次确认；保持此缺口，不要求管理员反复点击或改变可见范围。应用市场再次打开也不能被视为新的create_auth。
- 本地修复：完整Agent数组无歧义解析；成功交换完整响应使用既有AES-GCM与AccountAuditEvent加密留存；正式事务核对Corp/Suite/永久码/Agent/auth_mode=0，先保存旧cancelled授权完整加密快照，再原子完成既有事务。无schema变化，不自动迁移12条旧记录。
- 新发现并修复正式state违反官方128字节字母数字约束：原目标长度218字节，新格式实测117字节；完整HMAC-SHA256、144位nonce、Suite/Corp绑定及10分钟有效期保留。未声称它已被证明是“已安装”页面根因。
- 最终79/79自动化、14/14真实本地PostgreSQL隔离测试通过，失败0；类型检查通过。腾讯响应均为合成，非真实验收。此前测试夹具兼容失败已修正并保留记录；本次临时本机数据库已停止并清理81,304,140字节，不影响其他资源。
- 完整改动/依据/失败记录/十类测试映射：[版本记录](docs/version-history/2026-11-07-installed-authorization-handoff.md)。[最终自动化日志](../release-artifacts/callback-observation-20261105/installed-handoff-final-tests.log)、[最终真实隔离数据库日志](../release-artifacts/callback-observation-20261105/installed-handoff-database-final.log)。

UNIQUE_GOAL=原配精材无卸载正式授权及手机登录
DEVIATION_VALUE=0
DEVIATION_STATUS=本地最小修复；未扩大生产权限
GOAL_PROGRESS=必要协议与审计修复完成，真实已安装确认路径待验证
PROGRESS_DELTA=新增可运行候选与79+14测试证据，未恢复生产授权
已完成=三种官方路径核查、代码修复、隔离验证、临时资源清理
BLOCKER=已安装企业仍无新的可信正式确认回调；候选未发布部署
NEXT_SINGLE_ACTION=核实已安装企业可用的受控网站确认入口，确认前不要求管理员点击

## 正式授权落库链路只读追踪（2026-11-07 14:13 CST）

本轮转换资格结论：**D．当前仍缺少必要条件，不能直接转换。** 此D是“能否执行正式转换”的分类，不推翻14:04官方身份关联结论A。没有证据证明并发状态机发生错误；已证实的是现有正式入口依赖新的有效浏览器授权回调，而当前已安装企业没有形成符合条件的已领取正式意图。未实施代码/数据库修改、恢复、重新授权或接口查询。

### 生产记录与阻断

- 14:13:02 CST只读查询：f81ce7c87862仍exchanged、agentId=null、永久码密文存在、无占用、无completedAt、lastErrorCode=null，updatedAt仍11月5日09:04:45.075。lastErrorCode空不等于业务成功。
- 普通意图a435014593be：11月5日09:03:58.550创建，09:04:44.725领取f81ce7c87862；09:13:58.549到期；outcome=null、consumedAt=null。它不是formal_pending，不能因get_auth_info成功而升级用途。
- 两个test_pending：daa3b6715b9f、62713b630823，均未退役。保护查询不按过期自动忽略，设计上要求正式事务成功才退役。
- 今天formal_pending：0c7b1bed453b（13:00:57.883创建、13:10:57.873到期）、597633180f50（13:16:18.258创建、13:26:18.254到期），均claimedAt=null、claimedAuthCodeHash=null、consumedAt=null。没有正式完成证据，不能把“pending”理解为仍有可恢复事务。
- 授权仍AgentID1000002/cancelled，cancelledAt10月28日10:17:58.645；原Tenant、Suite正确，lastAuthCodeHash前缀0c6e24e6e8ab。现存相关notification为0；不能据此断言历史腾讯从未通知。
- 员工绑定2条，绑定与User的Tenant不一致计数0。本轮不推断员工实名或手机登录通过。
- 证据：[本轮脱敏数据库结果](../release-artifacts/callback-observation-20261105/formal-transition-readonly-20261107.json)。首次SQL使用逻辑列enterpriseStatus失败，按schema的enterprise_status纠正；随后JSON多行解析失败，改用单一JSONB解析成功。这些均为只读操作，不是授权重试。

### 代码链路（与生产v1.4.29提交f641be5的相关文件diff为空）

1. app/api/admin/wecom/connect/route.ts GET：transition=formal要求平台代入身份，选唯一Suite+Tenant历史授权（active或cancelled），签名绑定Suite+Corp，调用setFormalAuthorizationSession(auth_type=0)，创建formal_pending并写10分钟Cookie，跳转腾讯install入口。
2. app/api/wecom/install/callback/route.ts GET：必须有auth_code、state等于Cookie、签名及用途/时效正确；然后installAuthorization才会领取意图。
3. lib/wecom/authorization-service.ts persistAuthorization/provisionAuthorization：正式分支要求formal_pending、同一claimedAuthCodeHash、意图未过期、Suite/Corp/Tenant精确匹配，attempt创建不得早于正式意图。11月5日旧attempt不能嫁接今天的新formal意图。
4. 普通分支在provisionAuthorization第431—436行命中未退役test_保护，抛WECOM_BROWSER_AUTHORIZATION_REQUIRED；无浏览器上下文且已有领取意图时，第369—371行也会拒绝。cancelled不是正式分支的绝对禁入条件；取消时序和旧事件覆盖检查另外保留。
5. 成功时在同一事务更新现有Suite+Corp授权行、active、attempt completed、formal_completed、test_retired_；不是在同一Suite+Corp下另建第二行（schema为复合主键）。只读查询和get_auth_info自身不执行这些操作。
6. resumeWecomAuthorizationNotification只处理持久化pending create_auth，且拒绝browser-owned attempt；当前无相关notification，不能拿它恢复该普通意图。refreshAuthorization只允许active记录更新AgentID；getAuthorizedAgentId也先检查active，且已有AgentID时直接返回，不是cancelled修复入口。
7. app/api/wecom/oauth/callback/route.ts在员工绑定前和最终签发会话前均检查active且无cancelledAt；当前即使员工身份正确仍会UNAUTHORIZED_ENTERPRISE。只修改AgentID不能解决。

### Agent解析问题的证据边界

provider-client.ts authorizationDetails确实只读auth_info.agent[0].agentid，忽略其他元素，空数组/首项结构不符产生null；persistExchangeResult不保存rawAuthInfo。存在通用映射遗漏风险，但历史原始JSON已丢失，**不能证明本次由多Agent或顺序造成**。14:04实际get_auth_info只返回一条1000014；查询使用非v2接口，历史exchange使用v2，不能把两种响应结构未经验证视为相同。现有getAuthInfo(v2)要求agent数量恰好1，不能直接假定它已兼容本次非v2实际返回。Agent null不参与上述test_保护判定，属于后续映射完整性问题而非已确认的保护异常根因。

### 最小修复方向及资格限制

当前不能选择“只改AgentID即可恢复”，也不能新建重复Suite+Corp授权、直接调用内部provisionAuthorization或将旧普通意图改成formal_pending。现有正常正式转换事务可复用，但现有代码没有“已安装且不返回新auth_code”的受控衔接入口；前端已安装页面与今天未领取正式意图共同说明当前流程未闭环，不证明腾讯为何未产生回调。

最小候选是仅在既有正式转换入口增加已安装授权对账的受控衔接，复用企业锁、唯一Tenant校验、事务和历史保护；必须先明确新的真实管理员确认与企业身份验证契约、当次授权信息的可信校验、与最新取消事件的先后规则以及旧永久码可否用于本次受控恢复。不能以平台代入或get_auth_info成功代替企业管理员确认，不能伪造新create_auth时间，也不能沿用已过期Cookie/state。本轮只提出方案，不批准或执行旧结果消费；若无法满足这些条件，保持BLOCKED。如官方已有适用于已安装应用的授权入口，应先核实其受支持契约再复用，不能猜URL或让管理员反复添加。

不需要仅为Agent更新而修改数据库结构；但既有正式事务会更新当前授权行并清除cancelledAt，不是保留该行的cancelled快照。若未来采用受控恢复，必须在同一审计链保留原取消事实和变更前字段，不能宣称现有意图记录已完整保存取消快照。

### 验证条件（本轮设计，未执行、未宣称通过）

- 精确复现本次普通意图+两条test_pending+cancelled：只补AgentID仍必须拒绝；过期意图、旧attempt嫁接新formal均拒绝。
- 已安装衔接只有新的真实管理员/企业确认和可信官方Suite+Corp+Agent证据完整时可提交；缺任一条件拒绝，不自动消费12条旧结果。
- Agent为空、首项无ID但后项有ID、多Agent/顺序变化及v2/非v2实际契约分别验证；只有唯一、明确匹配时允许选择，歧义拒绝，禁止硬编码1000014。
- 相同请求幂等、并发取消/更新、同秒取消优先、新授权不得被旧结果覆盖；事务故障时授权/意图/保护全部回滚。
- 保存原取消和转换审计；只改精确Suite+Corp当前授权，其他企业active与客户/两条员工绑定保持不变。
- 转换成功后实际OAuth按可信员工身份解析到原Tenant，未授权企业继续拒绝；手机工作台/客户入口另做真实验收。

已阅读现有wecom-test-reauthorization.test.js中正式转换、普通意图拒绝、过期、旧码、并发和事务失败用例，以及wecom-sales-p0-provider.test.js多Agent拒绝用例；未重复执行历史已通过测试，未启动本地环境。

UNIQUE_GOAL=定位原配精材正式授权未落库原因及最小修复
DEVIATION_VALUE=0
DEVIATION_STATUS=只读追踪及测试设计，未扩展为生产修复
GOAL_PROGRESS=定位普通意图保护与已安装正式回调缺口
PROGRESS_DELTA=确认身份正确但无可用formal转换事件，排除只更新AgentID即可修复
已完成=生产记录对账、完整代码链路及登录依赖核查、最小候选方案与验证条件
BLOCKER=缺有效正式浏览器确认/事件；现有机制不能直接恢复该过期普通意图
NEXT_SINGLE_ACTION=核实并确定已安装企业的受控正式转换衔接契约，复用现有事务前先验证安全条件

## AgentID 1000014 官方单次查询已恢复身份关联（2026-11-07 14:04 CST）

**唯一身份结论：A．同一企业、同一应用的历史授权更新。** 官方实时响应证明当前 AgentID 1000014 属于原配精材及历史 Suite；平台历史 AgentID 1000002/cancelled 与当前官方身份需要后续受控对账。本次不能证明 AgentID 变更的具体时间或是否由重新安装触发，也不等于正式授权已在平台落库完成。

负责人明确授权本轮使用有效既有 suite_ticket 获取一次短期 suite_access_token，再用 f81ce7c87862 对应既有永久码只查询一次 get_auth_info。没有使用 get_permanent_code，没有重新安装/授权、消费 AuthCode、修改 AgentID/cancelled 或重启服务。

### 实际官方响应

执行时间：2026-11-07 14:04:01.157 至 14:04:02.837 CST。ticket 事件时间13:58:22，保存时间13:58:22.870；执行时年龄339秒，Suite匹配。既有 suite_secret、解密密钥在容器内部使用；服务模块私有缓存无既有安全读取入口，因此按本轮授权获取短期接口凭证，未读取原始进程内存。

| 项目 | 官方响应及对账结果 |
| --- | --- |
| get_suite_token | 1次；HTTP 200；263ms；有效期7200秒；成功响应未返回errcode/errmsg |
| get_auth_info | 1次；POST /cgi-bin/service/get_auth_info；HTTP 200；1397ms；返回完整企业/agent对象；未返回errcode/errmsg（未补填0） |
| SuiteID | wwae11000262742fc3；由本次凭证请求及对应交换记录确定，不伪称响应正文包含SuiteID |
| CorpID | wpBti9Dw…N42w；官方响应完整值与历史CorpID逐字一致 |
| 企业名称 | 原配精材 |
| AgentID / 应用名 | 1000014 / MarketClaw |
| auth_mode | 0，保留官方原值 |
| edition_info.agent | agentid=1000014；edition_id=spd9672455525250d1；edition_name=专业版；user_limit=4294967295；expired_time=1824709620 |
| edition附加字段 | 响应另有app_status、is_virtual_version字段；本次白名单未保留其值，不推断含义，不为补齐字段再次请求 |
| Tenant关联 | cmuhz51bl0000ox0rj6jluaqv；依据既有WecomAuthorization的SuiteID+完整CorpID关联，不伪称腾讯返回TenantID |
| 永久码来源 | exchanged主键前缀f81ce7c87862，创建于2026-11-05 09:04:44.732 CST；已有密文进程内解密 |
| 生产记录保护 | 目标交换及授权行读取前后指纹一致；record_and_authorization_unchanged=true |

1397ms是本次主动get_auth_info查询的响应耗时，不是腾讯GET回调校验耗时，不能据此判断回调1000ms要求。没有捕获新的安装事件时间，专业版有效期也不能充当安装时间。

证据：[官方查询脱敏结果](../release-artifacts/callback-observation-20261105/agent-get-auth-info-once-result.json)；[一次性查询源码](../release-artifacts/callback-observation-20261105/agent-get-auth-info-once.py)。所有凭证仅在服务器核验进程内存使用，未输出、未写普通文件；结果不含原始响应、密钥或永久码。原有历史记录全部保留。

**唯一下一步：基于此次已证实的Suite+Corp+Tenant+Agent身份，审查既有受控正式授权转换对“腾讯已安装、平台cancelled”的衔接条件，确定最小修复；暂不执行生产写入、不重复添加或授权。** 本轮单次查询完成后停止。

UNIQUE_GOAL=恢复原配精材AgentID1000014官方身份关联
DEVIATION_VALUE=0
DEVIATION_STATUS=单次官方只读查询；未扩大到生产修复
GOAL_PROGRESS=官方身份关联已恢复，结论由D更新为A
PROGRESS_DELTA=取得1000014、原配精材完整CorpID匹配、正确Suite及历史Tenant关联的直接证据
已完成=有效ticket核查、一次短期凭证获取、一次get_auth_info、脱敏取证及记录不变核验
BLOCKER=平台历史cancelled尚未通过受控流程完成正式授权落库；具体Agent更新事件时间仍未知
NEXT_SINGLE_ACTION=审查既有正式转换对已安装企业的衔接条件，确定最小修复

## 12条交换记录进程内解密核查（2026-11-07 13:48 CST）

负责人本轮明确授权在进程内使用现有密钥及项目解密服务解析12条exchanged；禁止输出秘密、明文落盘、生成新Token或再次交换AuthCode。执行结果：**D．在本轮现有凭证可访问范围内，仍无法恢复1000014的官方关联**。本次没有调用任何腾讯接口或修改生产数据。

### 实际执行与证据

- 检查了生产真实表结构：WecomAuthorizationAttempt没有原始JSON响应/原始auth_info归档字段，仅有authCodeCiphertext、permanentCodeCiphertext及单独身份元数据。并非只依据本地schema推测。
- 从已发布提交f641be5ab6a0de74b2572ce7b72044d5426457a5读取原有secret-store.ts与configuration.ts，在本机用既有TypeScript仅去除类型，再通过SSH stdin送到现有应用容器的独立只读核验进程；调用原有decryptWecomCredential及容器现有密钥。密文在服务器内经管道传递；明文仅在该进程内解析，未返回、未打印、未落盘。未修改服务器源码、未启动调试器、未读取生产进程堆或重启服务。
- **12/12 AES-GCM解密成功；12/12均为非JSON的永久授权码字符串；原始官方响应0条；可解析的auth_info.agent对象0条；提取1000014为0条。** 这里的0不证明腾讯没有1000014，只证明这些密文不是官方响应归档。
- 12条Suite均为wwae11000262742fc3；CorpID内部完整逐字比对均匹配正式原配历史Corp，对外仅显示wpBti9Dw…N42w；corpName均为原配精材。12条通过现有授权行的Suite+Corp关联到正式Tenant cmuhz51bl0000ox0rj6jluaqv。此关系证明这些交换所属企业，不证明截图1000014的归属。
- 12条AuthCode密文均已为空、永久码密文均存在、占用均为false，现存agentId均null。前后对同一组记录及其意图/事件关联作完整指纹比对，records_unchanged=true。
- [完整脱敏逐条结果（含authCodeHash主键、意图哈希与源码摘要）](../release-artifacts/callback-observation-20261105/agent-identity-decrypt-readonly-result.json)；[一次性只读核验源码](../release-artifacts/callback-observation-20261105/agent-identity-decrypt-readonly.py)。完整主键是数据库既存SHA-256哈希，不是AuthCode明文；没有秘密值或密文载荷存入结果文件。

### 逐条结果（主键展示前12位，时间为北京时间）

各行共同结果：Suite/Corp/Tenant一致；解密成功；仅永久码、无原始响应；AgentID null；无关联授权通知事件ID；无1000014提取结果。

| # | authCodeHash主键前缀 | 创建时间（CST） | 绑定意图 | 密文解析 |
| --- | --- | --- | --- | --- |
| 1 | 48a3ac9d9da2 | 10-28 10:25:29.370 | 无 | 仅永久码 |
| 2 | 128fc57156c1 | 10-28 13:53:56.530 | 无 | 仅永久码 |
| 3 | 26357f93d345 | 10-28 16:06:18.010 | 无 | 仅永久码 |
| 4 | c7fc1aa65699 | 10-28 16:59:45.064 | 无 | 仅永久码 |
| 5 | 34439c00afb8 | 11-02 18:34:59.092 | 无 | 仅永久码 |
| 6 | 2e715a919e0b | 11-02 18:39:08.496 | 无 | 仅永久码 |
| 7 | f8c67bffb262 | 11-02 21:59:23.028 | 无 | 仅永久码 |
| 8 | f7bbfbe01886 | 11-03 17:06:00.511 | 无 | 仅永久码 |
| 9 | 835d190d2de4 | 11-03 17:10:35.343 | 无 | 仅永久码 |
| 10 | 3e345382c72f | 11-04 00:28:03.659 | 无 | 仅永久码 |
| 11 | 6a952e964832 | 11-04 15:36:09.546 | 无 | 仅永久码 |
| 12 | f81ce7c87862 | 11-05 09:04:44.732 | a435014593be…，正式Tenant，outcome=null，已领取未消费 | 仅永久码 |

第12条意图领取时间09:04:44.725，过期时间09:13:58.549；不是formal_pending。前11条只由Suite+Corp关联Tenant，没有已保存的浏览器绑定意图。数据库只存stateHash，没有可返回的原state；没有补造或恢复state。

### AgentID空值的已知原因与不可恢复边界

核对这些交换发生时的v1.4.25/v1.4.28源码：authorizationDetails只取auth_info.agent[0].agentid，string或number则保存，否则为null；返回给调用者的rawAuthInfo未被persistExchangeResult保存。持久化只加密details.permanentCode，并保存提取后的corp/name/agent字段。因此已明确定位**原始授权结构未持久化**这一信息缺口。没有原响应，不能进一步判定每条是agent数组缺失、为空、首项字段无效还是其他原始结构差异；不能把猜测写成腾讯未返回AgentID的事实，更不能把null填成1000014。

### 第二优先级：已有Token只读查询受阻

生产WeCom表无suite_access_token持久化字段；应用容器没有配置suite_access_token环境项。源码缓存为provider-client模块私有Map，仅存在于服务进程内，无现有只读导出/查询通道。**不能断言当前服务进程一定没有有效Token**；只能确认本次安全核验进程无法复用该私有缓存。新进程直接调用getAuthInfo/getSuiteAccessToken会在空缓存时自动申请新Token，违反本轮边界，因此未调用。没有注入生产进程、打开调试器或提取内存来绕过限制。

### 第三优先级：历史事件

再次核对现存通知表：该Suite+Corp未取得create_auth/change_auth/cancel_auth事件行；12条attempt关联通知事件均为空。当前应用容器日志始于11月7日10:58:08 CST，无法覆盖10月28日及12次历史交换的原始请求；未发现可复核的原始事件归档。既有11月3日实际日志核查保留了create_auth/保护错误时间证据，但没有原始State、AuthCorpId/TimeStamp载荷或cancel_auth事件编号。取消落库时间10月28日10:17:58.645不等于已取得腾讯原始取消事件。

**唯一下一步**：补足可安全使用且与该Suite绑定的有效suite_access_token后，用最后一条既有永久码及精确auth_corpid执行一次官方get_auth_info只读查询，提取Agent列表及企业身份；不重新安装/授权，不调用get_permanent_code。本轮按要求只报告Token可访问性缺口，不生成新Token、不请求重复审批。原1000002与截图1000014关系仍未知，不执行任何生产映射修复。

UNIQUE_GOAL=从现有交换恢复1000014官方身份关联
DEVIATION_VALUE=0
DEVIATION_STATUS=只读解密与元数据核查，未越过Token生成限制
GOAL_PROGRESS=12条密文实际解析完成；确认无完整官方响应
PROGRESS_DELTA=从表结构判断推进到12条逐条解密验证，记录前后不变
已完成=12条主键/时点/意图/事件/密文/身份对账，Token存储及历史事件核查
BLOCKER=原auth_info未保存；现有服务私有Token缓存无法通过既有只读通道复用
NEXT_SINGLE_ACTION=具备可复用有效SuiteToken后执行一次get_auth_info只读查询

## 正式授权身份补查与四入口验收要求（2026-11-07，当前范围冻结）

负责人本轮明确：首先只取得AgentID1000014的官方安装身份关联；不重新安装、授权或生成Token，不重复浏览器操作，不修改生产映射、AgentID、cancelled或其他企业授权。四入口属于正式产品需求，本轮仅纳入验收标准。

### 身份补查结果：D，未取得新的官方关联证据

- 复用下节13:27生产READ ONLY结果，不重复执行相同数据库查询。现有授权/暂存元数据、历史诊断和截图仍不能将1000014与正式原配Corp/Suite绑定。
- 新增补查范围：Codex 2026年10月、11月现有文本记录，以及这些月份的压缩历史。231份候选文件被检查，其中172份按本项目工作区元数据筛选为相关记录，在内存解压检索；没有导出原始会话或凭据。
- 1000014的历史文字命中只有本轮截图后的讨论/查询，以及10月9日一条token_count统计数字。后者不是AgentID证据。未找到更早官方DOM/API/回调工具输出中的1000014身份三元组。其他对话转述本轮结论不构成独立官方证据。
- 这只能证明本次可读取的本地归档未取得所需记录，不能证明腾讯没有记录。截图中已安装/专业版/5人/使用期限保持有效，但SuiteID、CorpID、官方企业身份关联和安装/授权事件时间仍缺失。使用期限不可代替安装时间。
- 当前可用SSH只读数据源是MarketClaw自身数据库/日志，并非腾讯安装记录库；本轮禁止重新操作浏览器或生成Token，不能通过这些动作补造一条“官方查询成功”。没有新的凭据使用、安装、授权、暂存消费、服务重启、发布或映射修复。
- 唯一下一步仍是取得腾讯服务商**既有**安装/授权记录中，同一条目明确关联的SuiteID、CorpID、AgentID1000014、企业名称、事件时间和授权状态。取得前维持D，不选择A/B/C，也不将缺失证据包装成产品验收通过。本轮未再要求负责人重复点击、登录或提供凭据。

### 四入口正式产品验收标准（需求已接收，实施/真实验收未完成）

四个独立入口固定为：智能回复、客户参谋、销售武器、跟进记录，不合并为一个总入口。优先复用现有四个页面、OAuth入口和统一企业微信连接页面，不因“自动初始化”另建重复页面或重复绑定。

| 必须达到的结果 | 验收边界 | 当前状态 |
| --- | --- | --- |
| 一次合法正式安装授权 | 由真实授权事务确定有效企业及Tenant；不由页面参数、名称或AgentID数字猜测 | NOT_VERIFIED，身份关联D且平台cancelled |
| 自动准备四个独立入口及地址 | 幂等；刷新或重进不重复创建；身份来自服务端可信会话，不跨企业引用数据 | 现有页面/地址可复用，授权后完整开通闭环NOT_VERIFIED |
| 页面与员工权限检查 | 分开验证页面存在、已授权员工可访问、无权员工被拒绝；HTTP200不能代替手机验收 | NOT_VERIFIED |
| 官方支持时自动添加工具栏 | 先有官方API/SDK支持及当前授权范围证据；幂等、重复检测、失败重试及结果记录 | 官方自动配置能力NOT_VERIFIED，本轮未研究或调用 |
| 不支持自动添加时集中配置 | 四入口一次展示、逐项复制、官方后台路径指引、逐入口真实状态及失败原因、统一验收 | 部分展示/复制已有；完整状态闭环NOT_VERIFIED |
| 手机统一验收 | 四入口逐一真实打开，员工/企业身份正确，核心功能及跨企业/员工权限边界通过 | NOT_VERIFIED |

统一验收必须同时覆盖：有效授权、Tenant一致、四页面就绪、四独立地址可访问、工具栏配置状态明确、真实员工手机打开、企业隔离、无重复入口及错误授权关联。未完成项必须展示具体原因；“已生成地址”“复制成功”“页面可访问”都不得冒充“腾讯工具栏已配置”或“手机已通过”。不使用未经支持的腾讯接口，不扩大权限，不自动发送客户消息。

UNIQUE_GOAL=原配精材正式授权及四入口手机可用
DEVIATION_VALUE=0
DEVIATION_STATUS=本轮限定身份只读取证；四入口仅登记验收要求
GOAL_PROGRESS=补充历史原始记录检索完成，结论仍D
PROGRESS_DELTA=排除压缩历史文字中1000014的伪命中；明确四入口真实验收边界
已完成=已有证据复用、相关历史补查、现有Master同步
BLOCKER=1000014缺同一官方条目的Suite/Corp/企业及事件时间关联，当前可读取归档无法补足
NEXT_SINGLE_ACTION=取得1000014既有官方安装/授权条目的关联字段后重新对账

## AgentID 1000014／1000002 身份专项：唯一结论 D（2026-11-07 13:27 CST）

本轮限定只读身份对账；没有浏览器操作、官方接口调用、重新安装/授权、密文解密/消费、生产配置或数据库修改。以下为同一时点 READ ONLY 数据库查询、现有历史原始记录与用户提供官方截图的对照。**唯一结论 D：证据不足，不能判定同企业历史升级、不同应用实例或跨企业错绑。** AgentID 不同或相同都不单独证明企业身份。

| 字段 | 腾讯当前 AgentID 1000014 | 平台原配精材历史 AgentID 1000002 |
| --- | --- | --- |
| SuiteID | UNKNOWN；截图未显示，现有安装/交换元数据未找到1000014对应值 | wwae11000262742fc3 |
| CorpID（脱敏） | UNKNOWN；不能拿正式授权入口的目标Corp替代腾讯实际安装Corp | wpBti9Dw…N42w |
| TenantID | 尚不能证明该腾讯安装对应哪个Tenant | cmuhz51bl0000ox0rj6jluaqv |
| 主体 | 用户确认是在原配精材后台；截图未显示企业名称或CorpID，独立映射未闭合 | Enterprise名称原配精材；历史官方交换保存corpName同名 |
| 应用名称/状态 | MarketClaw，专业版，已存在应用详情，企业管理员授权使用，已使用5人 | 授权状态cancelled；历史应用身份记录，不代表腾讯当前安装属性 |
| 时间 | 安装时间UNKNOWN。截图2026-10-28至2027-10-28是使用期限，不是安装时间 | authorizedAt为2026-10-10 15:05:05.004 CST；schema没有独立授权行createdAt，不伪造创建时间 |
| 取消 | 截图未显示取消 | cancelledAt为2026-10-28 10:17:58.645 CST，最后更新10:17:58.647 |
| 后续交换 | 未找到agentId=1000014的授权行或暂存元数据 | 取消之后12条exchanged，agentId全部null，无法建立1000002→1000014历史转换 |

### AgentID 1000002 对应的全部当前授权行

| TenantID | 企业 | SuiteID | CorpID（脱敏） | 状态 | authorizedAt（北京时间） |
| --- | --- | --- | --- | --- | --- |
| cmuhz51bl0000ox0rj6jluaqv | 原配精材 | wwae11000262742fc3 | wpBti9Dw…N42w | cancelled | 2026-10-10 15:05:05.004 |
| cmvjbl7240006pj0r9vmlhkrd | 湖州云木宝供应链管理有限公司 | wwae11000262742fc3 | wpBti9Dw…mq7A | active | 2026-10-22 17:09:44.570 |

本轮精确查询AgentID IN (1000002,1000014)只返回上述两行，无1000014行。这不是“1000014不存在于腾讯”的结论。10月24日云木宝官方get_auth_info曾确认1000002，证据只属于云木宝；此前创始记1000002截图也不得挪作原配证据。

### 交换、取消及重复关联核查

- 原配10月10日一条completed交换，agentId=null；云木宝10月22日一条completed交换，agentId=null。云木宝1000002字段来自既有单行官方核验维护，不能套用其维护授权或修复脚本到原配。
- 原配取消后12条exchanged创建时间（CST）：10月28日10:25:29、13:53:56、16:06:18、16:59:45；11月2日18:34:59、18:39:08、21:59:23；11月3日17:06:00、17:10:35；11月4日00:28:03、15:36:09；11月5日09:04:44。均未completed、均无消费占用、交换结果密文保留。新请求/交换存在，不等于重新安装成功或产生新AgentID已获证明。
- 暂存保存的是永久码密文及单独身份字段，不是可离线恢复全部官方auth_info的原响应归档；agentId=null的缺口不能靠读取密钥或解密永久码补足。本轮没有执行任何此类操作。
- 当前通知表中，按这些授权Suite/Corp及关联attempt匹配未取得create/cancel事件行。10月28日取消发生于通知表正式部署前；现有11月3日只读取证记录也未保存原始cancel_auth事件编号、腾讯业务原因或操作者。**取消时点已核实，取消具体原因UNKNOWN**，不能把源码中的cancel处理函数当作那次真实调用证据。
- 现有历史日志证明多个新交换随后触发WECOM_BROWSER_AUTHORIZATION_REQUIRED，未完成正式落库。这证明历史流程受保护阻断，不证明1000014与之属于同一安装实例。
- 原配Corp在当前授权表只有一行、一个Suite、一个Tenant；未发现该Corp重复授权关联。另有同名Tenant `cmv21unsg001xpa0rp7jjfjrr`，当前授权0、员工绑定0；正式Tenant授权1、绑定2。不能由同名空Tenant推定它承接了1000014，也不合并/删除。

### 可复核来源与唯一下一步

- 本轮生产只读查询：2026-11-07T05:27:16.050764Z；WecomAuthorization、WecomAuthorizationAttempt、WecomAuthorizationNotification、Enterprise/WecomEmployeeBinding聚合；事务READ ONLY，CorpID服务器内脱敏，无凭据输出。
- [用户本次官方应用详情截图](docs/acceptance/2026-11-07-yuanpei-installed-agent1000014.png)：AgentID1000014、专业版、5人及使用期限。未包含Suite/Corp/安装时间，不将截图缺失信息推断为已验证。
- [11月3日只读取证原记录](docs/acceptance/2026-11-03-yuanpei-install-failure-readonly-investigation.md)：历史交换、测试保护和取消原始事件缺口。
- [10月31日历史诊断](docs/acceptance/2026-10-31-yuanpei-onboarding-diagnosis.md)：原配正式Tenant、同名空Tenant及取消后交换记录。
- [10月24日云木宝官方核验及维护记录](docs/version-history/2026-10-24-yunmubao-agentid-maintenance.md)：用于证明1000002另有不同Corp的授权，不能移作原配安装证明。Git历史检索及现有docs/release-artifacts文本检索未取得1000014的官方Suite/Corp三元组。受保护备份目录未读取或解密，没有用备份内容未知冒充已检索。
- **唯一下一步**：由服务商侧调取现有腾讯安装/授权详情或既有投递记录中，同一安装条目明确关联的 `SuiteID + CorpID + AgentID=1000014`，并附安装/授权事件时间及企业名称；若官方CorpID为不同表示形式，须有官方身份映射。只读取证，不重新授权、不获取新授权码、不改变安装。取得这条缺失的官方关联证据后再与历史行对账；本轮不执行映射修复。

UNIQUE_GOAL=核实两个AgentID的真实身份关系
DEVIATION_VALUE=0
DEVIATION_STATUS=严格只读，结论限定D
GOAL_PROGRESS=完成现有字段、全部1000002授权行和后续交换对账
PROGRESS_DELTA=确认1000002跨两个Corp存在；1000014缺官方Suite/Corp关联
已完成=字段对账、事件时点核查、重复Tenant及重复关联核查、证据留档
BLOCKER=1000014官方SuiteID/CorpID/安装事件时间缺失；取消原始原因未留存
NEXT_SINGLE_ACTION=调取1000014现有官方安装/授权条目的身份三元组与事件时间

## 腾讯提示已添加，平台授权尚未完成（2026-11-07 13:17 CST）

- 负责人在按要求重新进入正式授权入口后反馈“显示已经添加该应用”。这是腾讯页面的真实人工反馈，不等同于本平台授权 active，也尚不足以确认该提示对应的企业、应用版本及正式/测试安装属性。
- 13:17:20 CST READ ONLY 回查：13:16:18 创建的新 formal_pending 意图存在，Suite 匹配，至13:26:18有效，claimedAt/consumedAt均为空。正式原配精材授权仍 cancelled，更新时刻仍为10月28日；暂存仍12条exchanged，最新创建于11月5日09:04:44 CST，没有本次新增交换记录。
- 当前容器13:00 CST之后的脱敏错误日志未提取到连接/授权错误；日志缺失不代表请求没有到达。数据库尚无本次领取或落库证据，不能仅凭“已添加”宣布正式授权成功。
- 已停止重复发起、重新添加和卸载。仅请求负责人提供当前“已添加”结果页实际按钮文字，以使用页面已有后续入口；不猜测按钮、不要求提供完整授权地址或凭据。收到结果前不继续点击、不手工更新active、不消费旧暂存。

UNIQUE_GOAL=原配精材正式授权及员工正常登录
DEVIATION_VALUE=0
DEVIATION_STATUS=只读核验；未重复添加、未修改授权
GOAL_PROGRESS=腾讯页面已提示应用已添加；平台正式授权仍未完成
PROGRESS_DELTA=第二次正式意图真实建立，但没有新授权交换或落库
已完成=本次意图、交换记录、正式状态及安全日志回查
BLOCKER=腾讯已添加提示与平台cancelled尚未形成一致结果，当前页面后续入口待确认
NEXT_SINGLE_ACTION=读取已添加结果页的实际按钮，沿现有入口继续而不重复添加

## 管理员切换企业后的时效核查（2026-11-07 13:15 CST）

- 负责人反馈已手动登录原配精材企业微信管理后台。这是本人登录状态反馈，不等于腾讯授权完成，也不证明此前已打开的授权页同步切换了企业。
- 13:15:34 CST 服务器 READ ONLY 回查：13:00:57 创建的 formal_pending 意图已在 **13:10:57 CST** 到期，still_valid=false，claimedAt/consumedAt 均为空；企业授权仍 cancelled，CorpID 匹配正式原配精材。没有新授权落库证据，本轮未修改任何状态。
- 已要求关闭过期授权页，不延长/复用旧 state、不消费旧 exchanged。仅在当前同一浏览器已登录原配精材的前提下，从 MarketClaw 原配精材页面的“测试企业转正式授权 → 发起正式授权”重建一次，先核对新腾讯确认页的企业、版本和人数。基础版试用/专业版及1人/5人的差异尚未解决，确认前不提交、不购买、不修改范围，不从腾讯后台重复添加。
- 最新状态：BLOCKED_PENDING_TENCENT_ENTERPRISE_AND_EDITION_CONFIRMATION。下一项唯一行动为核对新确认页身份及范围；不能把此次管理后台登录写成正式授权或手机登录验收通过。

## 本次正式入口操作结果（2026-11-07 13:03 CST，只读回查）

- 负责人反馈进入了“创始记”的企微页面，随后提供当前腾讯同意授权页截图。页面显示“MarketClaw - 基础版”“免费试用7天”、可见范围已选1人，以及“添加创始记科技客服为外部联系人”；**截图没有显示授权企业名称或 CorpID**。客服名称不是授权企业身份的证明；不能按单个成员显示名推断企业或 UserID。基础版/1人与历史专业版/5人记录的差异暂未解释，不得认定已匹配既有订单或擅自购买/改变可见范围。
- 服务器 READ ONLY 回查确认：`2026-11-07T05:00:57.883Z`（13:00:57 CST）产生新的 `formal_pending` 意图，Tenant 为正式原配精材、SuiteID 匹配；claimedAt、consumedAt 均为空。此项覆盖上一节“尚无正式意图”的旧状态，**本次确实使用了正式转换入口**。授权仍为 cancelled，本轮没有提交腾讯同意、交换或消费授权结果。
- 依当前已部署源码，formal_pending 仅在正式会话配置 `auth_type=0` 返回成功且原企业身份检查通过后创建。不能把页面的商业试用文案直接判作 test_install；也不能据此确认付费权益或腾讯当前登录企业。
- 已明确要求停在确认页，不点击“同意以上授权并添加”。由于腾讯当前登录企业不能从本截图或尚未提交的授权意图读取，只请求管理员打开现有“可见范围 → 修改”以查看企业/组织根名称，不选成员、不保存、不授权、不重新发起。该项尚待实际页面证据；不假定腾讯弹窗必定显示企业名称。原意图到期时间 13:10:57 CST，过期后不得复用或延长，不能为赶时效跳过企业核实。
- 原始截图：[腾讯当前确认页](docs/acceptance/2026-11-07-yuanpei-formal-consent-page.png)。保留其事实，不以截图中的服务商客服身份替代企业身份。

UNIQUE_GOAL=原配精材正式授权及员工正常登录
DEVIATION_VALUE=0
DEVIATION_STATUS=只读核验，未跨企业授权
GOAL_PROGRESS=正式转换意图已真实建立，腾讯当前登录企业仍待确认
PROGRESS_DELTA=从普通连接历史记录推进到本次formal_pending；尚未授权成功
已完成=截图判读、目标Tenant与Suite核对、未消费状态核对
BLOCKER=腾讯确认页未显示可核实企业身份；基础版/专业版及可见范围差异未解释；GET修复仍未上线
NEXT_SINGLE_ACTION=只读确认当前腾讯页面的企业或组织根名称，确认前不提交授权

## 当前事实与授权故障分层（2026-11-07 12:53–12:56 CST）

本节是当前执行状态；下方历次版本记录保留原文，不作为当前生产版本判断。负责人已暂停 v1.4.30 正式发布审批；本轮仅只读核验并更新本 Master，没有合并、标签、镜像构建、部署、生产配置或数据库修改，没有触发新的腾讯校验、安装或授权。

- **正式代码与制品 VERIFIED**：GitHub PR95 已合并，`v1.4.29` 标签解析为 `f641be5ab6a0de74b2572ce7b72044d5426457a5`；正式构建及独立拉取启动 run `42144618845` 两个 Job 均 SUCCESS。不是 PR97 候选制品。
- **生产运行 VERIFIED**：本轮 SSH 在 12:53 CST 读取实际应用容器及镜像：OCI version `v1.4.29`、revision `f641be5ab6a0de74b2572ce7b72044d5426457a5`、BUILD_ID `f641be5ab6a0`，RepoDigest `sha256:256830874d0ed4e4cc229b420b5f2e6ee209ac888bcecefd8c4cb59d17093c97`。应用、MarketClaw Caddy、专用 PostgreSQL 均 running/healthy。容器继承的两个旧 release 环境变量仍为历史 v1.4.6 值，不能拿它们代替实际镜像/BUILD_ID；本轮未改它们。公开 `/api/build-info` 请求被身份守卫拒绝，未将其当作版本证据。
- **数据 GET 故障 VERIFIED**：当前应用日志仍可读到 `2026-11-07T04:20:58.978086219Z`（北京时间 12:20:58）`/api/wecom/events` 的 `INVALID_RECEIVER` / HTTP 403，关联 ID `e95cc33a-2e62-405f-984a-5957f7f02850`，阶段 receiver。签名校验与 AES 结构解密已先通过；0 ms 为四舍五入的应用处理时间，不能证明腾讯端到端 1000 ms 要求。服务端选用 SuiteID，服务商 `WECOM_CORP_ID` 配置仍缺失。官方数据 URL GET 校验需服务商 CorpID，不能换成客户 CorpID、Tenant 或关闭接收方校验。
- **身份对应 VERIFIED**：服务商 `wwabcb206414b351ae`（杭州创始记科技发展有限公司）；应用 SuiteID `wwae11000262742fc3`；原配精材授权 CorpID `wpBti9DwAAgfIfuGKWQFjrS5xVr0N42w`；正式 Tenant `cmuhz51bl0000ox0rj6jluaqv`。生产授权行的 Suite/Corp/Tenant 与此对应一致；服务商身份使用下节已恢复的官方历史记录，不冒充今日腾讯后台复核。
- **正式授权现状 VERIFIED**：12:54 CST 的 READ ONLY 数据库事务确认仍为 `cancelled`，取消时间 `2026-10-28T02:17:58.645Z`；该企业两条员工绑定保留。该 Suite/Corp 有 **12 条 exchanged** 暂存记录，12 条交换结果密文仍在，消费占用为 0，另有一条历史 completed。此前“11 条”已过时；这些不是 12 个仍可使用的临时授权码。本轮没有消费、解密、覆盖或恢复它们。
- **浏览器连接与正式转换是不同路径**：最新绑定意图创建于 `2026-11-05T01:03:58.550Z`，01:04:44.725Z 被领取，outcome 为 null、consumedAt 为 null，对应 exchanged 结果的企业匹配。本次该 Tenant 查询返回的全部 10 条意图中，无 formal_pending/正式转换完成标记，保留两条 test_pending。现有源码中普通连接 `/api/admin/wecom/connect` 创建 outcome=null 的意图；正式入口 `?transition=formal` 才创建经过签名、企业绑定及管理员上下文校验的 formal_pending。当前记录与普通连接路径相符，**不能声称已经执行过合法正式转换**。
- **历史授权错误的证据边界**：现有正式版本会对“普通连接 + 历史测试保护”抛出 `WECOM_BROWSER_AUTHORIZATION_REQUIRED`，浏览器路由将该安全阻断显示为“企业连接请求无效”；已有回归测试明确保留该保护。数据库状态支持此路径解释，但当前应用容器始于 11 月 7 日，未取得 11 月 5 日该次浏览器回调原始错误日志，故不能把代码推导写成那一次回调已取证的唯一错误码。GET 校验与正式转换不是同一个接口；修复 GET 不等于企业已 active。
- **修复边界**：PR97 `caf130fdba0adbedbe6d926ae431d6192a002e29` 仍 Open/Draft，完整 CI 9/9 与 Release Gate 已通过。它只修复数据 GET 接收方选择，部署时仍须配置已核实的服务商身份；当前未进入生产。正式转换入口、浏览器回调、state/Cookie、绑定意图及授权状态机与 v1.4.29 无差异，本轮未发现有证据支持改动它们。保留 POST、历史测试保护、数据库和企业隔离。
- **实际业务验收 NOT_VERIFIED**：腾讯数据 URL 校验成功、原配精材正式授权、当前安装状态、员工手机登录及客户业务读取/同步均未完成本轮真实验收，不用构建或模拟请求替代。未要求负责人再次点击，避免在线上仍有已确认 GET 缺陷时重复失败。

准确正式授权入口已由代码核实：平台总后台 → 进入原配精材 → `/admin/wecom-toolbar` → **测试企业转正式授权 → 发起正式授权**（服务端路径含 `transition=formal`）。普通“连接企业微信”和腾讯“安装测试”均不能替代它。该入口及浏览器安装回调已包含在实际 v1.4.29 中，与数据 URL GET 校验是不同路径；本轮已请求程道敖及真实企微管理员仅执行此正确入口一次，回报结果与时间，尚未收到操作结果。若腾讯平台要求先通过数据 URL 校验或报错，停止重试并保留证据。既有 exchanged 结果不复用，不把请求管理员操作写成已授权成功。

UNIQUE_GOAL=原配精材正式授权及员工正常登录
DEVIATION_VALUE=0
DEVIATION_STATUS=只读核验与现有 Master 更新；正式发布暂停
GOAL_PROGRESS=生产身份、GET接收方故障与浏览器正式转换状态已分层核实
PROGRESS_DELTA=确认线上v1.4.29；确认12条暂存及普通连接意图，未把PR97等同完整授权修复
已完成=官方标签/合并/构建核实、实际容器身份及健康核实、授权状态只读核实、入口和安全路径对照
BLOCKER=生产GET仍有已确认缺陷且缺少服务商身份配置；正式修订发布暂停，真实腾讯及手机验收未完成
NEXT_SINGLE_ACTION=只读核对管理员从已部署正式转换入口完成一次真实确认后的结果；数据GET修复及身份配置仍保持未部署，不重新提出版本升级计划

## 服务商身份权威索引（2026-11-07 历史回收）

- MarketClaw 服务商品牌：**创始记科技**；官方企业全称：**杭州创始记科技发展有限公司**；服务商 CorpID：**`wwabcb206414b351ae`**。
- 来源：2026-10-24 08:32:51 CST，Codex `market17` 会话读取腾讯服务商后台「服务商信息」页面，同页明确显示以上三项。2026-08-27 及 2026-10-15 历史记录出现同一值。原始记录位置、行号、SHA-256 和身份分类见[数据回调修复与身份证据](docs/version-history/2026-11-07-data-callback-receiver.md#recovered-provider-identity)。这是历史官方页面证据，不冒充本日重新登录核验。
- 原配精材授权 CorpID `wpBti9DwAAgfIfuGKWQFjrS5xVr0N42w`、正式 Tenant `cmuhz51bl0000ox0rj6jluaqv`、应用 SuiteID `wwae11000262742fc3` 均不是服务商 CorpID；不得互换，不得按名称推断员工 UserID。
- 2026-11-07 数据回调 GET 的真实失败为 `INVALID_RECEIVER`；线上误用 SuiteID 且缺少服务商 CorpID 配置。数据 URL 校验须严格比对上述服务商身份；不接受 URL 参数自选身份，不改变 POST、授权或租户数据。
- 本条回收不执行生产配置修改或再次腾讯校验。后续无需再次要求负责人提供已回收的服务商 CorpID；任何身份变更必须以新的官方证据覆盖状态并保留历史。

## v1.4.10 正式发布入口（2026-10-11）

- 负责人已批准 v1.4.10 主应用按本地 → GitHub → 生产连续发布。DataZone 程序审核包仍独立，不随主应用自动上传、送审或开权。
- 单一执行入口：`scripts/release-production.ps1`。输入获批版本、40位提交、PR编号、SSH目标与本机密钥后，自动执行本地门禁、分支推送、PR检查、不可变标签/镜像、GitHub制品校验、生产备份与隔离恢复、候选验证、正式更新和发布后验收。
- 服务器入口只接受 `/opt/marketclaw` 下的 GitHub 制品和 root 可读拓扑配置；不在服务器构建/修改源码，不输出密钥。任一阶段失败即停止；正式更新后的失败只回滚 MarketClaw 应用到上一健康镜像，不自动恢复正式数据库。
- v1.4.10 数据库迁移仅新增 `conversationScope` 及作用域索引，同时保留 v1.4.9 旧唯一索引，支持 v1.4.9 应用在前向兼容 schema 上回滚。迁移先在本次数据库备份的隔离恢复副本演练。
- 最新发布证据与状态见 `docs/version-history/2026-10-11-marketclaw-v1410-production-release.md`。

## v1.4.10 当前执行阶段（2026-10-11）

- 最新状态见下方“v1.4.10 DataZone 一次性收口”及[完整收口记录](docs/version-history/2026-10-11-wecom-datazone-v1410-closure.md)。2026-10-10 第一阶段的“暂不能送审”和 1.0.1 候选结论已被新固定制品取代，仅作为历史证据保留在原版本记录。
- 当前正式版仍为 v1.4.9；未上传、未送审、未开启权限、未改生产配置、密钥、回调或正式数据，真实会话验收尚未通过。

## 企业微信聊天工具栏配置

企业管理员登录 MarketClaw，打开 `https://market.zhengmu.cn/admin/wecom-toolbar`。复制对应链接，粘贴到企业微信聊天工具栏配置中。

| 功能名称 | 正式链接 |
| --- | --- |
| 智能回复 | `https://market.zhengmu.cn/wecom?target=reply` |
| 客户参谋 | `https://market.zhengmu.cn/wecom?target=advisor` |
| 销售武器 | `https://market.zhengmu.cn/wecom?target=arsenal` |
| 跟进记录 | `https://market.zhengmu.cn/wecom?target=action-log` |

实际配置步骤：

1. 使用企业管理员账号登录 MarketClaw，进入“企业微信连接”页面。
2. 确认页面显示当前企业的授权状态和 CorpID。
3. 在对应功能卡片上点击“复制链接”，确认页面提示“复制成功”。
4. 登录企业微信管理后台，进入对应应用的聊天工具栏配置。
5. 依次新建或编辑四个工具栏页面，名称与上表一致，并粘贴对应完整 URL。
6. 保存配置后，先由已开通的员工在真实企业微信客户聊天中打开“智能回复”。系统应完成企微 OAuth 自动登录并回到智能回复，不显示邮箱密码登录页。
7. 确认智能回复成功后，再依次打开客户参谋、销售武器、跟进记录；每个入口都应在 OAuth 后返回自己的功能页面。
8. 若显示“企业尚未授权”或“员工尚未开通”，由平台管理员核对 CorpID 是否连接到正确的 MarketClaw tenant，再由该企业管理员绑定员工或开通客户联系成员权限；不得按姓名、邮箱或浏览器参数猜测身份。

四个地址都是 OAuth 入口，不是业务页直链。OAuth 回调只接受企微正式返回的 CorpID 与 UserID；员工绑定、真实客户识别、tenant 隔离和现有页面权限继续由服务端校验。

## 2026-10-10 正式发布及绑定修复记录

- 已上线：`v1.4.8`，应用提交 `d53fe841d88c4ebb44a4ac1ddeb8e8c2f8728d31`。本地验收、GitHub Release Gate、官方镜像身份、生产健康及四入口 OAuth 路由检查通过。
- 企微官方确认 CorpID `wpBti9DwAAgfIfuGKWQFjrS5xVr0N42w` 属于已认证的“原配精材”。现已绑定正式 tenant `cmuhz51bl0000ox0rj6jluaqv`。
- 两条原错误员工绑定已依据官方应用可见范围、客户联系成员列表和在职状态核验，保留原企微 UserID、本地成员 ID 与邮箱，重新绑定正式 tenant；补齐缺失的统一账号关联，两人均为销售权限。原有正式账号、客户、29 条知识及业务记录未改变。
- 本次实际操作顺序：核对官方企业/成员与空租户资产 → 一次性修复脚本本地事务/失败回滚验收并提交 GitHub → 完整数据库、专属文件及部署配置备份 → 无网络临时数据库完整恢复验证 → 生产 dry-run → 可回滚事务修复 → 官方镜像校验、备用实例验证、正式实例更新 → 独立回读版本、绑定和健康。
- 备份及绑定回滚快照保存在服务器 `/opt/marketclaw/backups/v148-wecom-repair-d53fe84/`，仅受控运维可读；应用回滚版本为 v1.4.6。没有删除原空租户、默认空业务包、历史版本或备份。
- 当前手机真实验收状态：**失败**。用户反馈从原配精材手机企微客户聊天工具栏点击 `/wecom-sidebar/reply`，仍进入邮箱密码登录页；18:39（北京时间）再次点击。其余三个入口尚未完成手机真实验收。不得用已通过的服务端路由探测代替手机自动登录成功。
- 本轮仅定位入口到会话的跳转链；已确认的 CorpID、两条员工绑定和接口许可不再迁移或重复核查。生产 OAuth 日志在 18:37:52 出现直达入口兜底及 OAuth 发起，但截至 18:40 没有回调记录，18:39 点击未新增 OAuth 事件。现有事件日志不能完整还原未记录的登录守卫分支，尚不能认定本次手机请求的准确根因。
- 本地合成身份复现了一个候选缺口：签名有效但 authVersion 过期的 Cookie 在代理层绕过 OAuth，随后被页面身份校验送到 `/login`，四入口均可复现。此结果不是手机身份或生产会话证据，不能据此宣称本次真实故障已定位或修复。
- 第三方接口返回的是员工不透明 UserID，不能仅凭文字账号推断映射。当前客户识别须在真实聊天上下文和权限具备时验证；本次尚未声称真实消息读取或发送成功。

## v1.4.9 入口恢复补丁（已上线；手机免密与客户识别已确认）

- 本轮只修复四入口的 OAuth 回退：旧会话失效时重新完成官方认证；未携带企微浏览器标识也不直接落到密码页；返回后身份仍不合法则明确拒绝，不循环或降级放行。
- 脱敏事件覆盖入口请求、OAuth 发起/回调/会话签发、页面身份接受或拒绝、登录页到达。只记录固定分类、目标功能、角色和布尔状态；不记录授权码、Cookie、令牌、完整查询地址或个人身份。
- 部署通过后才安排负责人一次手机点击“智能回复”；运维按该时间核对回调、会话签发、Cookie 返回和页面身份接受，负责人确认功能可见。通过后再验证其余三入口。负责人无需提取链接、截图或手工输入 MarketClaw 密码。
- v1.4.9 固定提交 `e4c576ff2441af3ec661ef214d2cb3c7d88eaeca` 已通过四入口本机真实 Edge 浏览器和 GitHub 完整门禁 `38046665569`；负责人明确批准后，官方构建 `38047318191` 成功并于 2026-10-10 19:21（北京时间）上线，19:22 独立核对实际镜像、提交、构建ID、公开版本与健康一致。
- 本次顺序：固定批准标签 → 官方镜像构建 → 新完整备份及无网络隔离恢复（29条知识）→ 双端镜像校验 → 现有备用实例四入口验证 → 正式实例更新 → 公网版本/健康/四入口及共享配置不变核对 → 停止备用实例。没有再次迁移授权、重建成员、变更接口许可或写入正式业务数据。
- 当前正式 v1.4.9 的健康接口 HTTP 200、应用与内部代理 healthy，重启次数0。v1.4.8 回滚镜像/配置及新备份 `/opt/marketclaw/backups/v149-entry-recovery-e4c576f/` 保留。其他项目、共享数据库容器ID及配置哈希未变。
- 现在可安排负责人关闭旧登录页，回到原配精材真实客户聊天工具栏，点击一次“智能回复”。不输入 MarketClaw 邮箱密码，不要求找链接或截图。只有实际进入对应企业功能页，并与服务端合法OAuth回调、会话及页面身份事件对应，才记录为手机通过；之后再验收另外三个入口。
- **最新手机真实反馈：负责人已确认免密登录成功、企业身份和当前客户识别成功。** 客户问题“精配料是什么？”未读取成功；这不代表会话读取、四入口逐一操作或发送能力通过。原 v1.4.8 手机失败记录保持真实。

## 手机会话链路与交互审计（2026-10-10，仅方案，待确认）

- 生产只读检查：专区程序 ID 与可用密钥配置缺失；正式原配精材专区通知、分析结果、发送记录均为0。官方应用权限查询成功但无 `datazone:*` 权限，专区授权详情返回48002。这是专区会话数据能力缺口，不是已解决的免密/基础许可问题；不重建CorpID或成员绑定。
- 当前无通知时页面会直接显示“等待新消息”，掩盖未接通状态；该提示不能作为自动读取已实现的证据。先分清程序未接通、企业数据权限缺失、能力不支持、确无可用消息、处理失败和待核验状态。
- `sendChatMessage` 官方定义为发送到当前会话，`enterChat` 是发送后进入会话；不是填入待发送输入框。未找到经官方确认的草稿专用接口，未做真实手机接口试验，不将“复制回复”改名冒充“一键带入会话”。
- 七阶段统一为：建立连接、需求洞察、价值认同、方案交流、试单验证、深度合作、长期经营；不改变稳定阶段键或正式客户阶段。
- 专区及模型接通后，只有合规脱敏结果可离开专区。正式问题验收需真实消息、当前员工/客户精确关联及实际知识来源；当前有效知识未检索到“精配料”精确词条，不能虚构定义。
- 完整证据、拟修改范围及手机验收清单：[只读审计记录](docs/version-history/2026-10-10-mobile-conversation-audit-v1.md)。本轮没有修改程序、生产配置、授权、正式数据或备份，没有发送消息；实施和发布另待确认。
# v1.4.10 DataZone 一次性收口（2026-10-11，本地候选）

- 当前结论：`CODE_READY=YES`；`REVIEW_READY=YES（仅程序审核包）`；`REAL_E2E_PASS=NO`。生产继续运行 v1.4.9，本轮未上传、未送审、未开权限、未改生产配置或正式数据。
- 审核包：`integrations/wecom-datazone/artifacts/marketclaw-datazone-program-v1.4.10-review.tar`；SHA-256 `1e88159d02e0c1c247826927f8f7bc5a3554c372f5e127450fd75dbb64df4f7a`；源码基线 `6510b7d055121d3c98696fd7daeb233011ac3a19`。只允许以同目录 manifest 核对后使用，不得使用身份不明旧包替代。
- 正确顺序：①服务商专区上传并提交 **MarketClaw DataZone** 程序审核，审核通过后发布；②核对 Hunyuan 自定义模型能力并绑定获准的原配精材知识集；③ MarketClaw 应用权限页开启专区权限并绑定审核通过的程序/模型及批准范围；④原配精材企业管理员完成应用二次授权和会话内容范围；⑤经单独批准后配置每企业公钥、事件和 `WECOM_DATAZONE_CORPS_JSON`；⑥用授权测试员工/联系人做真实手机验收。
- 服务商准确入口：[数据与智能专区](https://open.work.weixin.qq.com/wwopen/developers/tools#/dataAnalyseZone/model/index)；应用权限入口：[MarketClaw 权限页](https://open.work.weixin.qq.com/wwopen/developers/tools#/sass/apps/detail/apiAuth/wwae11000262742fc3)。程序页核对启动命令 `/usr/local/marketclaw-datazone/start.sh`、三项既有 ability ID、版本和 SHA 后才可提交。
- 企业管理员路径：企业管理后台 → 应用管理 → MarketClaw → 授权信息；随后安全与管理 → 管理工具 → 数据与智能专区 → 会话内容，只授权批准的测试范围。不得全量扩权，不得使用正式客户历史消息试跑。
- 真实验收：自动登录和当前企业/员工/客户正确；客户新消息产生真实专区通知；真实知识集回答“精配料是什么？”且不编造；切客、重复、迟到不串户；回复只安全复制，由销售核对后手动发送；不写正式跟进。任何本地/模拟结果均不能替代该验收。
- 数据库迁移新增可空 `conversationScope` 并更换唯一索引，无数据删除。产生 scoped rows 后 rollback 会失败关闭，未来生产审批必须具备迁移前数据库备份或兼容恢复版本。
- 完整范围、测试证据、外部待验和回滚条件见 `docs/version-history/2026-10-11-wecom-datazone-v1410-closure.md`。

## 手机界面纠偏（2026-10-11，本地完成，真机待验）

- **最新正式结果（2026-10-11）：v1.4.12 已上线。** 应用提交 `be40214088b4af0d46fafe0d1dcd13e9dfe5b4f9`，新界面保持已确认的0408534业务代码，三档/编辑/复制和四入口保留。线上HTTP200、应用/代理健康零重启，生产编译包实际包含三档及单条建议真实提示；四入口OAuth路由和权限守卫检查通过。没有声称手机重新操作已通过，负责人现在可从原企业微信工具栏打开验收。
- 发布过程中只修现有工具的恢复网络、PostgreSQL就绪检测、OCI平台身份比较及授权校验字段；应用镜像只构建一次、旧标签不覆盖。最终部署工具提交 `7fc1741af2a25d7a6c1386db55278f352cb3f59d` 已经GitHub验证源身份后使用，没有服务器改源码。
- 备份及隔离恢复实际通过：`/opt/marketclaw/backups/1.4.12-be40214-predeploy-20261011T132539Z/`，原迁移前已验证备份132303Z也保留。保留v1.4.9镜像及不可变环境，并已实际成功回滚过一次；最后切换v1.4.12全部核验通过。29条知识、正确企业授权保持；共享配置哈希和其他容器状态一致。DataZone仍独立待官方授权，不能作为聊天自动读取已成功。完整状态与资产清单见v1.4.12原始记录。下方为历次历史状态，不代表当前线上状态。

- v1.4.12最新授权允许形成必要发布元数据与直接工具阻塞修复的新提交；业务/UI固定`0408534a106a746110528a3277620f76f992ec62`不变。复用已确认外观与有效本地操作验收，只补精确版本门禁和空闲内部恢复网络复用，旧标签/镜像不覆盖。候选范围、备份恢复与最终发布记录见`docs/version-history/2026-10-11-marketclaw-v1412-release.md`。以下旧阻塞记录保留为历史，不代表最新授权状态。

- 2026-10-11 v1.4.12正式授权：`APPROVED_VERSION=v1.4.12`、`APPROVED_COMMIT=0408534`已解析为`0408534a106a746110528a3277620f76f992ec62`。必要发布版本预检实际失败：`profileForVersion('v1.4.12')`返回`unsupported scope version`；该冻结提交的CI仍设`GATE_RELEASE_TAG=v1.4.11`，精确范围配置仅到v1.4.11且固定旧UI提交。不得将旧门禁身份当作新版本通过，亦不得擅自更换已批准提交。已停止，未自动重试、未推送/打标签/构建/部署。只读生产`/api/health`为HTTP200、`X-Marketclaw-Release: v1.4.9`；远端v1.4.12标签不存在。`DEPLOY_STATUS=NOT_STARTED; VERSION=v1.4.9; COMMIT=e4c576ff2441af3ec661ef214d2cb3c7d88eaeca(last verified); HEALTH_STATUS=HTTP_200; ROLLBACK_READY=EXISTING_ASSETS_UNTOUCHED_NEW_RESTORE_NOT_RUN; SCOPE_AUDIT=APPROVED_SOURCE_UNCHANGED; REGRESSION_STATUS=PRIOR_VALID_RESULTS_REUSED_VERSION_GATE_FAILED; BLOCKER=APPROVED_COMMIT_RELEASE_PROFILE_VERSION_MISMATCH`。下一步仅需获准同步必要发布元数据并确定新发布提交，业务界面保持0408534不变；随后仍须解决既有隔离恢复网络条件，不能跳过备份恢复验证。

- 最终四页截图已由负责人明确“确认”，外观验收完成，不再修改设计。恢复发布前实时核对：GitHub `v1.4.11` 仍固定于 `6250168`，其已发布镜像未包含最后的三档恢复/真实状态提示。现有流程拒绝覆盖旧标签/镜像，且正式入口仅接受vX.Y.Z；未擅自改版本或改发布机制。当前停于新不可变版本身份批准，生产与备份不动；获准新目标后仍须完成Docker隔离恢复网络、可信备份与必要发布验证。此次外观确认不代表正式手机OAuth/DataZone通过。

- 最新收口：已在右侧实际打开更新后的手机预览并截图`docs/acceptance/v1410-mobile-layout/after-reply-three-levels.jpg`。核实专区兼容归一化确实将单条建议填入三档；现明确提示单条状态，未生成的简短/详细不可选。真正不同的三档沿用原选择逻辑，实际组件处理函数验证通过（17项关联测试全过），不额外调用AI。其余布局不改，生产未动，待此图确认；主应用旧6250168镜像不含这两次小修正，不能冒充包含新代码。

- 负责人确认其余布局，仅要求推荐回复保留原三档及逻辑：本地恢复简短/标准/详细选择栏，默认标准、新会话重置、切换读取对应已有回复、编辑与复制逻辑均不变。16项关联契约通过，33448的实际组件HTML已更新；旧截图未重新验收。无生产/镜像/标签修改，本改动尚不在旧6250168制品内，不能直接复用旧镜像声称已包含。专区当前单条回复契约保持原样，不冒充三档真实生成或已接通。记录见 `docs/version-history/2026-10-11-mobile-reply-levels-restored.md`。

- 2026-10-11补充实际应用操作验收：固定v1.4.11提交`6250168`，独立本机测试企业与数据库，无正式数据、无接口模拟。复制与剪贴板89字逐字一致；人工保存HTTP201，数据库回读及刷新后记录一致；甲→乙清空甲的消息/回复/表单，乙只展示自己的历史，返回甲可读已保存记录。三项本地操作通过，但不代表手机企微、JS-SDK切客或DataZone通过。未重新构建镜像、未修改业务代码、未部署生产；实际应用临时进程已停止，保留33448外观预览供负责人确认。生产首页跳转登录后HTTP200；外观确认仍未取得，之后才处理隔离恢复网络及备份验证。详见v1.4.11记录与`docs/acceptance/v1411-local-operations-saved.jpg`。

- 最新交付方式：先本地直接看界面，负责人确认后再恢复正式发布。已复用实际候选组件生成的隔离HTML预览，入口 `http://127.0.0.1:33448/`（仅当前电脑），右侧内置浏览器已打开。四页可切换、原生折叠可展开；合成数据明确标识，复制/保存/企微认证未连接，不能当作完整业务或真机验收。轻量Node预览PID20100/执行会话40114为本次临时资源，确认期间保留，结束预览后停止；不启动Docker、数据库或全量构建。

- 后续明确授权：APPROVED_VERSION=v1.4.11，使用新不可变版本交付以下已完成UI和短索引修复，保留旧v1.4.10标签/镜像；恢复现有发布流程，上线后再由负责人手机验收。当前执行结果见 `docs/version-history/2026-10-11-marketclaw-v1411-mobile-release.md`，下方v1.4.10身份阻塞为历史记录。
- v1.4.11实际执行结果：候选`6250168a23b79269bd2470e222b06f7614c8b1d6`通过本地差异验证、GitHub完整门禁及正式镜像构建；服务器下载哈希一致。新备份已生成，但Docker地址池耗尽，隔离恢复网络创建失败；必要门禁失败后停止，未迁移或切流，不能宣称新备份恢复验证通过。生产仍v1.4.9，HTTP200、原容器健康及四入口OAuth路由检查通过；新版界面尚未上线，尚不安排新版手机验收。现有备份、回滚资产及共享配置未变；不得删除共享网络或跳过恢复门禁继续发布。

- 四个独立入口不变。当前客户与阶段压缩展示；智能回复去掉重复判断、行动与相同的三档回复，只保留问题/读取状态、可编辑回复、知识依据和安全复制；参谋部只留客户判断和一项优先行动；武器库完整目录、跟进历史默认折叠。
- 跟进仅保存人工确认的实际沟通；AI生成或已有额外字段必须展开核对，不自动发消息、不自动保存、不改变既有权限。
- 本地前后对照：`docs/acceptance/v1410-mobile-layout/comparison.html`。这是实际组件的合成布局预览，不是7张手机原图，也不代表真实聊天读取或真机验收成功。
- 最新指令已取消旧截图逐一比对，允许必要隔离检查后上线、再进行手机验收；不再以缺少旧截图或上线前真机验收阻塞。2026-10-11 16:59只读确认生产HTTP200、版本仍v1.4.9。本地新UI提交为`fae0af26af260a99b111fd620ed4e471dec11159`，但远端v1.4.10标签和已构建镜像固定在不含该UI的`df04deb9495db283ed67503c93a93898c9338916`。现有发布流程禁止覆盖同名镜像，当前唯一阻塞为新UI缺少新的不可变发布版本身份；需确认新版本号后继续现有流程，不能发布旧包冒充新UI。短索引及有效验证保留，无生产修改。
- 自动读取仍等待官方程序审核/发布、模型知识集、应用专区权限与程序绑定、企业二次授权和会话范围、每企业密钥与事件配置。审批前如实显示未接通；不以手动搬运客户消息替代。外部上传、审核提交或权限保存按既有单独批准范围执行。
