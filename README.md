# 莱伊桌宠

莱伊是一款可离线运行的 Windows x64 桌宠。她会跟着鼠标转头，也会在你轻抚头顶时闭眼微笑。**当前发行包仅提供 Live2D 模式，内含四套服饰。** 想体验 3D 模式，可以从源码启动。

**[下载最新版](https://github.com/JR1050580864/ray-desktop-pet/releases/latest)** · [查看 Live2D 和 3D 动作演示](预览/莱伊-双路线动作演示.mp4)

## 快速开始

在发布页的 **Assets** 中选择下表中的一种发行包。两种都已内置运行环境，无需安装 Python、Node.js 或 Steam。

| 选择 | 启动方式 |
| --- | --- |
| **便携版** `*-Portable.zip`（推荐） | 完整解压后双击 `RayPet.exe`，保留同目录的 `_internal` 文件夹 |
| **单文件版** `*-Single.exe` | 双击运行，每次启动时等待程序展开内置文件 |

首次启动时，莱伊会以 Live2D 模式出现在主屏右下角，穿着「砂岩行装」。找不到她时，单击系统托盘里的兔子图标即可恢复位置和大小。

## 桌面互动

把鼠标停在刘海或帽檐附近，再轻轻来回滑动约 1.5 秒。**摸头时不用按鼠标键**，按住左键会拖动角色。

右键点击角色或托盘图标可以打开菜单。使用快捷键前，先单击角色让窗口获得焦点。

| 操作 | 鼠标或快捷键 |
| --- | --- |
| 换装 | 双击切换到下一套，或按 `1` 砂岩行装、`2` 夜班巡线、`3` 风铃假日、`4` 晴湾逐浪 |
| 移动与缩放 | 左键拖动角色，松开后在角色上滚动滚轮调整大小 |
| 暂停或恢复追视 | 在右键菜单中切换「跟随鼠标」 |
| 退出 | 按 `Esc`，或在右键菜单中选择「退出莱伊」 |

## 开发与模型制作

<details>
<summary>从源码启动 Live2D 或 3D，运行交互测试</summary>

如果下载的是 **Source code** 源码包，先在 Windows x64 上安装 Node.js 22.12.0 或更高版本及 npm。在仓库根目录打开 PowerShell，首次启动 Live2D 时运行以下命令。

```powershell
.\runtime\setup.cmd
.\启动莱伊-Live2D.cmd
```

要直接进入 3D 模式，改用 `.\启动莱伊-3D.cmd`。安装依赖后，日常启动只需双击对应的 `.cmd` 文件。

从源码运行时，按 `Tab` 可在 Live2D 和 3D 之间切换并保留当前穿搭。在 3D 模式下，按住 `Shift` 并用鼠标左键左右拖动可旋转模型，按 `0` 回到正面。

![四套服饰从左至右为砂岩行装、夜班巡线、风铃假日、晴湾逐浪。上排为 Live2D，下排为 3D。](预览/莱伊-四套换装对照.png)

- [交互逻辑](runtime/motion.mjs)与[服饰和动作配置](shared/ray.json)由两种模式共用。
- `node .\runtime\test.mjs` 检查追视、悬停和抚摸。运行 `.\runtime\qa.ps1 smoke` 可在隐藏窗口中检查换装、模型切换、缩放和拖动。

</details>

<details>
<summary>服饰原画、分层源稿与三维模型</summary>

| 服饰 | 原画 | 二维分层 | Cubism 工程 | 三维模型 |
| --- | --- | --- | --- | --- |
| A 砂岩行装 | [PNG](莱伊设定/A-砂岩行装.png) | [PSD](Live2D/A/A.psd) | [A.cmo3](Live2D/A/export/A.cmo3) | [A.glb](3D/outfits/A.glb) |
| B 夜班巡线 | [PNG](莱伊设定/B-夜班巡线.png) | [PSD](Live2D/B/B.psd) | [B.cmo3](Live2D/B/export/B.cmo3) | [B.glb](3D/outfits/B.glb) |
| C 风铃假日 | [PNG](莱伊设定/C-风铃假日.png) | [PSD](Live2D/C/C.psd) | [C.cmo3](Live2D/C/export/C.cmo3) | [C.glb](3D/outfits/C.glb) |
| D 晴湾逐浪 | [PNG](莱伊设定/D-晴湾逐浪.png) | [PSD](Live2D/D/D.psd) | [D.cmo3](Live2D/D/export/D.cmo3) | [D.glb](3D/outfits/D.glb) |

- **Live2D** 使用 `.p2lrt` 和分层贴图。追视、摸头和衣料回摆由桌宠实时驱动，单独打开 Cubism 工程时无法复现全部交互。参见[分层说明](Live2D/分层说明.md)和[导出说明](Live2D/导出.md)。
- **3D** 的四套服饰共用一副骨架。编辑时使用 [Blender 工程](3D/Ray.blend)，在通用查看器中预览时选用表格中的单套 GLB。参见[三维制作说明](3D/README.md)。

</details>

[角色与服饰设定](莱伊设定/形体与服饰说明.md) · [建模工作流](建模工作流.md) · [服设制作 Skill](.agent/skills/character-outfit-sheet/SKILL.md) · [Live2D 动态制作 Skill](.agent/skills/ray-live2d-motion/SKILL.md)
