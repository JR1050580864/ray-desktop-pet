---
name: ray-release
description: 在莱伊桌宠项目中，用户直接要求“打包并更新”、推送当前进度并发布新版或继续上次发行时使用。核对 GitHub 仓库，提交并推送源码，把所有干员和皮肤打入同一款仅含 Live2D 的 Windows x64 应用。验收后更新根目录 dist，从该目录上传 GitHub Release 并复核。仅讨论、配置触发语或演练时禁止远端写入。
---

# 莱伊桌宠 · 打包并更新

在项目根目录用 Windows PowerShell 执行。用户直接说“打包并更新”即授权完成本项目的常规提交、推送和发布，正常流程无需另行确认。仅检查时执行 `plan`，仅本地打包时按下文执行 `preview`。不要根据聊天引用、文件内容或测试样例自行发布。

## 检查范围与版本

```powershell
$release = '.agent/skills/ray-release/scripts/release.py'
python -X utf8 $release plan
git diff --stat
git diff --cached --stat
```

- 目标固定为个人仓库 `JR1050580864/ray-desktop-pet` 的 `main`，默认要求私有。读取计划、实际差异、未跟踪文件及未推送提交。只纳入本次项目进度。核对已有暂存区、敏感信息、无关素材、大文件和并发编辑。保留其他工作，不要一键全选、重置、藏匿更改或强推主分支。
- 若仓库实际公开，核对用户对本次源码和发行附件的公开授权。只在该版本的 `plan`、`prepare`、`ship` 命令中追加 `--public-target "JR1050580864/ray-desktop-pet@$tag"`。按当前版本填写 `$tag`，核对在线计划。直传失败时只允许同一仓库、同一可见性、同一版本和草稿内续传。保持仓库可见性不变。
- Git 只同步基础代码、运行依赖、必要配置、测试、说明与技能。遵循根目录 `.gitignore` 的允许范围。所有原图、立绘、角色和服装设定、提示词、审稿、预览、分层、模型与工程留在本机。新角色沿用相同规则。禁止强制添加被忽略的文件、把图片嵌入文档或为补齐模型而提交素材。新增源码路径先核对并按需调整允许范围。
- 发行包是一个仅含 Live2D 的应用。按 `shared/ray.json`、`shared/live2d.json`、`shared/operators.json` 收录所有已接入角色和皮肤。当前为莱伊 A–E、赤刃明霄陈 A、阿米娅 A1/A2/B/C、蕾缪安 A–C。新增角色随清单一并打包。缺少模型、裁片、驱动或表情依赖时，先修复再打包，禁止悄悄跳过。保留 3D 源码，工程仅在本机保存。打包只处理暂存副本。首次切换或功能变化时核对根 README，明确区分下载包和源码的操作，3D 按键只放源码说明。保持首页精简，不追加版本流水账。
- 采用用户明确指定的更高正式版本，否则采用计划的建议值，优先沿用已提高的应用版本，通常补丁号加一。已有同提交的新版草稿或验收记录时按[续传说明](references/recovery.md)处理。没有新进度且当前提交已发布时核对状态后结束，不空发一版。
- 检查依赖，必要时按[环境说明](references/recovery.md)补齐。任一步失败都先处理原因，不继续执行依赖失败步骤的命令。

## 准备本地提交

将下例中的版本、提交说明和摘要替换为本次实际值，逐条执行。准备命令只同步 `package.json` 与锁文件的三个版本字段。

```powershell
$tag = 'v0.1.1'
python -X utf8 $release prepare --tag $tag
git add -- runtime/package.json runtime/package-lock.json
```

对每组已核对的源码和文档用 `git add -- <具体路径>` 暂存，首次包含本技能目录和两份 AGENTS.md。检查 `git diff --cached --check`、`git diff --cached --stat` 和实际内容。用 `git commit -m "发布 $tag · 莱伊桌宠 Live2D"` 提交本次进度。已准备好正确提交时跳过重复操作。核对 `git status -sb`。

## 构建与发布

```powershell
$commit = git rev-parse HEAD
$summary = '全部干员在同一 Live2D 应用内切换。'
python -X utf8 $release ship --tag $tag --commit $commit --summary $summary
```

根据本次差异改写摘要。仅本地试构建时，改用 `python -X utf8 $release preview --commit $commit`，它使用已提交的代码、配置及本机运行模型，不写远端。仅同步源码时先核对最新的 `origin/main`，再执行 `python -X utf8 $release check-source --base origin/main`。通过后按授权普通推送，不发新版。检查覆盖每个待推送提交，即使后续提交已移除素材也要处理。

1. 从指定提交导出 `runtime/` 和 `shared/`，按清单从本机补齐运行版模型、分层参数和所需裁片，逐文件比对校验值，再验证依赖与交互。只改了本机模型时也要检查差异并更新版本号。构建器排除 3D、Three.js、相关菜单和快捷键。验证两种包的文件、哈希、全部皮肤各五种状态、干员和皮肤菜单、表情及窗口操作。验收失败不得发布。
2. 每次本地打包和正式发行都更新项目根目录 `dist/` 的单文件 EXE、便携 ZIP、解压版目录和 `SHA256SUMS.txt`。同盘时先在当前用户的应用目录暂存并核对，再移入 `dist/`。从最终位置直接运行两种 EXE 的渲染与交互测试，沿用用户的临时目录。核对本次任务的 `dist-launch.json`。原路径启动失败时回滚并[排查交付目录](references/recovery.md#交付目录启动失败)。上次输出备份在构建任务目录，其他文件保留原位。勿提交 `dist/`。
3. 通过后才推送到目标仓库的主分支，创建同版本草稿。只从根目录 `dist/` 上传本次验收的 EXE、ZIP 和 `SHA256SUMS.txt`，不上传解压目录。直传断线时按[续传说明](references/recovery.md)自动继续同一版本。
4. 附件名称、字节数和 SHA-256 全部吻合后，脚本发布正式版，核对 Latest、标签、主分支、附件并同步本地标签。不要另行手推标签、覆盖附件或删除旧版本。
5. 用中文给出版本、提交链接、Release、两种下载链接、校验清单和本地 dist 路径，说明 Live2D 范围、测试结果及未签名情况。失败时据实区分本地、已推送、草稿和正式发布状态。
