---
name: ray-release
description: 在莱伊桌宠项目中，用户直接要求“打包并更新”、推送当前进度并发布新版或继续上次发行时使用。核对私有 GitHub 仓库，提交并推送源码，用 PyInstaller 构建和验收仅含 Live2D 四套服饰的 Windows x64 单文件 EXE 与便携 ZIP，上传 GitHub Release 并复核。仅讨论、配置触发语或演练时禁止远端写入。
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
- 若仓库实际公开，先确认用户已明确同意公开本次源码、模型和发行附件。只在该版本的 `plan`、`prepare`、`ship` 命令中追加 `--public-target "JR1050580864/ray-desktop-pet@$tag"`。按当前版本填写 `$tag`，核对在线计划。公开仓库只直传，禁止沿用私有仓库的 Actions 中转。保持仓库可见性不变。
- 发行附件默认只含 Live2D 的 A 砂岩行装、B 夜班巡线、C 风铃假日、D 晴湾逐浪。保留仓库的 3D 源码和工程。打包只处理暂存副本。首次切换或功能变化时核对根 README，明确区分下载包和源码的操作，3D 按键只放源码说明。保持首页精简，不追加版本流水账。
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
$summary = '本次 Windows 发行包提供四套 Live2D 服饰。'
python -X utf8 $release ship --tag $tag --commit $commit --summary $summary
```

根据本次差异改写摘要。仅本地试构建已提交快照时，改用 `python -X utf8 $release preview --commit $commit`，它不包含未提交文件，也不会写远端。

1. 从指定提交导出构建输入，校验依赖与行为测试。构建器按清单排除 3D、Three.js、相关菜单和快捷键。验证两种包的文件、哈希、四套服饰各五种状态与窗口操作。验收失败不得发布。
2. 验收通过才推送该提交到私有主分支，创建同版本草稿，逐件上传 ZIP、EXE 和 `SHA256SUMS.txt`。直传断线时按[续传说明](references/recovery.md)自动继续同一版本。
3. 附件名称、字节数和 SHA-256 全部吻合后，脚本发布正式版，核对 Latest、标签、主分支、附件并同步本地标签。不要另行手推标签、覆盖附件或删除旧版本。
4. 用中文给出版本、提交链接、私有 Release、两种下载链接、校验清单和本地路径，说明 Live2D 范围、测试结果及未签名情况。失败时据实区分本地、已推送、草稿和正式发布状态。
