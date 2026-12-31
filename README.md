# 莱伊桌宠

莱伊桌宠可在 Windows x64 上离线运行。**一个应用内含 4 位干员、13 款 Live2D 皮肤**，可以随时切换干员、换装和摸头。下载版仅提供 Live2D，已内置全部运行模型。

**[下载最新版](https://github.com/JR1050580864/ray-desktop-pet/releases/latest)**

## 快速开始

在发布页的 **Assets** 中选择下表中的一种发行包。两种都已内置运行环境，无需安装 Python、Node.js 或 Steam。

| 选择 | 启动方式 |
| --- | --- |
| **便携版** `*-Portable.zip`（推荐） | 完整解压后双击 `RayPet.exe`，保留同目录的 `_internal` 文件夹 |
| **单文件版** `*-Single.exe` | 双击运行，每次启动时等待程序展开内置文件 |

首次启动时，莱伊会以 Live2D 模式出现在主屏右下角，穿着「砂岩行装」。找不到她时，单击系统托盘里的兔子图标即可恢复位置和大小。

## 切换干员和皮肤

右键点击角色或托盘里的兔子图标，在「切换干员」中选人，在「选择皮肤」中换装。每位干员都会在本次运行中记住上次穿的皮肤。

单击角色后可按数字键换装。双击角色可循环切换当前干员的皮肤。

| 干员 | 数字键与皮肤 |
| --- | --- |
| 莱伊 | `1` 砂岩行装、`2` 夜班巡线、`3` 风铃假日、`4` 晴湾逐浪、`5` 轻便运动 |
| 赤刃明霄陈 | `1` 战装 |
| 阿米娅 | `1` 戴帽正立、`2` 戴帽伸手、`3` 抱兔广袖、`4` 近卫航天装 |
| 蕾缪安 | `1` 轮椅坐姿、`2` 持枪站姿、`3` 皮肤礼服 |

## 桌面互动

- **摸头**　把鼠标停在刘海或帽檐附近，轻轻来回滑动约 1.5 秒，无需按键。
- **待机表情**　把鼠标停在头部以外约 6–13 秒，阿米娅和蕾缪安会随机变换表情。
- **移动和缩放**　按住左键拖动角色，松开后在角色上滚动滚轮调整大小。
- **暂停或恢复追视**　在右键菜单中切换「跟随鼠标」。
- **退出**　单击角色后按 `Esc`，或在右键菜单中选择「退出桌宠」。

## 源码与本地开发

本仓库提供桌宠代码、模型制作工具、测试、配置和项目技能。参考图片、角色立绘、服装设定、预览、分层素材和模型工程保存在制作端。**直接使用桌宠请下载 Release 的 EXE 或便携 ZIP**。GitHub 自动生成的 Source code 源码包不含运行模型。

| 目录 | 内容 |
| --- | --- |
| [runtime](runtime) | 桌面窗口、交互、动画驱动与测试 |
| [shared](shared) | 干员、服装、动作与菜单配置 |
| [Live2D](Live2D)、[3D](3D) | 分层、绑定、导出和建模脚本 |
| [分析](分析) | 动作和画面复验工具 |
| [.agent/skills](.agent/skills) | [角色与服设审核](.agent/skills/character-outfit-sheet/SKILL.md)、[Live2D 制作](.agent/skills/ray-live2d-motion/SKILL.md)、[打包与发布](.agent/skills/ray-release/SKILL.md) |

安装 Node.js 22.12.0 或更高版本后，可在仓库根目录用 PowerShell 运行以下测试，无需本地美术素材。

```powershell
node .\runtime\test.mjs
node .\runtime\test-wardrobe.mjs
```

要从源码运行桌宠，先按 [shared](shared) 的清单在本机准备 `Live2D/<模型编号>/` 下的 `rig.json`、图层裁片和 `export/<模型编号>.p2lrt`。莱伊还需要 `head4`、`back4` 及 D 款的 `turn`、`gaze5`、`flow6`。在 Windows x64 上安装 npm 后执行以下命令。

```powershell
.\runtime\setup.cmd
node .\runtime\test-wardrobe.mjs --installed
.\启动莱伊-Live2D.cmd
```

本地已准备 `3D/Ray.glb` 时，可通过 `启动莱伊-3D.cmd` 启动莱伊的 3D 模式。发行包只包含 Live2D。

## 打包与发布

打包脚本从指定的 Git 提交读取程序和配置，按干员清单从本机选取 Live2D 运行文件。所有干员和皮肤共用一个应用。验收通过后更新根目录 `dist/`，发布时只上传该目录的单文件 EXE、便携 ZIP 和 `SHA256SUMS.txt`。

提交新代码前请检查 [Git 文件范围](.gitignore)。本地素材和打包成品均不纳入源码。推送前按[发布技能](.agent/skills/ray-release/SKILL.md)检查待推送的每个提交。
