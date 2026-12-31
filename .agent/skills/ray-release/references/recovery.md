# 环境与续传

## 本机准备

在 Windows x64 使用 Git、Python 3.12、Node.js 和 npm。复用已有环境。下列命令仅在相应依赖缺失或版本不符时执行，安装后重新检查工作区。项目级 Python 依赖放在已忽略的目录。

```powershell
.\runtime\setup.cmd
python -m venv .tools\packaging\venv
.\.tools\packaging\venv\Scripts\python.exe -m pip install -r .agent\skills\ray-release\scripts\requirements-win.txt
.\.tools\packaging\venv\Scripts\python.exe -m PyInstaller --version
```

GitHub 连接使用本机 Git Credential Manager。不要显示、保存、转发口令或令牌。认证失败时检查当前 Git 登录的仓库访问权限。仅本地查看可用 `plan --offline`，离线结果不证明远端版本或权限。远端领先时可先 `git fetch --no-tags origin main`，核对差异，避免覆盖其他提交。

## 判断上次的进度

- 运行 `plan` 核对 main、HEAD、版本和草稿。查找 `.tools/packaging/receipts/<tag>-<完整提交号>.json`，其中 job 对应 `.tools/packaging/builds/<job>/` 下的 `catalog.json`、`validation.json` 和原验收副本。上传仅从根目录 `dist/` 取文件。续传时脚本从验收副本核对并恢复根目录输出。本地 preview 不产生续传凭据。
- 同一版本、同一提交、已有验收记录时，沿用原始摘要和参数重跑 `ship`。跳过版本调整、提交及重建，复核本地摘要，检查远端状态并只补缺失项。已完成发布的同一版本只复核和清理。若旧版本没有验收记录，可只读核对 GitHub 页面和标签。
- 若草稿或标签指向不同提交、已存在附件内容不符、验收记录丢失或主分支改变，保留现场，先核对差异。禁止静默删改他人分支、草稿或附件。若只是临时网络故障，先重试相同操作，避免另开版本。

## 大文件直传失败

若直传反复中断，沿用本项目先前的同仓中转方式。确认目标仓库可用 Actions 且在现有额度内，沿用本次的变量执行下列命令。不要开启新付费项目或调整权限。

```powershell
python -X utf8 $release ship --tag $tag --commit $commit --summary $summary --relay
```

- 仅将缺失附件从根目录 `dist/` 读取，按 19 MiB 分片推送到同一仓库随机命名的临时分支。与主分支历史隔离。最终提交触发一次限时五分钟的 Actions 工作流，校验文件后填入原草稿。工作流核对仓库身份、当前可见性、主分支、版本和目标提交，没有发布步骤。
- 断点位于本次 job 的 `relay.json`。传输中断后以相同参数重试。若 Actions 已失败，核对运行日志并在修复后重跑该次任务，再运行同一命令。如果 GitHub 已接收全部附件，会直接复验。
- 正式发布校验成功后只清理本次任务且末端提交完全匹配的临时分支。清理失败时说明实际发布状态和残留分支，不重复发版。
