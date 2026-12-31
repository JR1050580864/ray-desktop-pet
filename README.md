# 莱伊桌宠

莱伊桌宠可在 Windows x64 上离线运行。**一个应用内含 4 位干员、13 款 Live2D 皮肤**，可以随时切换干员、换装和摸头。下载版仅提供 Live2D，莱伊的 3D 模式可从源码启动。

**[下载最新版](https://github.com/JR1050580864/ray-desktop-pet/releases/latest)** · [阿米娅动作演示](预览/阿米娅-四款动作与待机表情.mp4) · [蕾缪安动作演示](预览/蕾缪安-三款动作与待机表情.mp4)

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

## 开发与模型制作

<details>
<summary>从源码启动 Live2D 或 3D，运行交互测试</summary>

如果下载的是 **Source code** 源码包，先在 Windows x64 上安装 Node.js 22.12.0 或更高版本及 npm。在仓库根目录打开 PowerShell，首次启动 Live2D 时运行以下命令。

```powershell
.\runtime\setup.cmd
.\启动莱伊-Live2D.cmd
```

安装依赖后，可以直接双击 [启动赤刃明霄陈-Live2D.cmd](启动赤刃明霄陈-Live2D.cmd)、[启动阿米娅-Live2D.cmd](启动阿米娅-Live2D.cmd) 或 [启动蕾缪安-Live2D.cmd](启动蕾缪安-Live2D.cmd)。这些入口共用同一个桌宠和托盘图标。切换干员保留窗口高度和跟随设置，按皮肤画幅调整宽度。

要直接进入莱伊的 3D 模式，运行 `.\启动莱伊-3D.cmd`。[查看莱伊 Live2D 和 3D 动作演示](预览/莱伊-双路线动作演示.mp4)

莱伊在 Live2D 中可按 **5** 切换到 E「轻便运动」，按 **4** 切回 D「晴湾逐浪」。E 保留[五稿](莱伊设定/E-矿区轻装-审稿/服设审稿说明.md)的灯帽、运动装和配件，在桌宠中沿用 D 第九版的脸型、眉眼与中央卷发，按同一尺度校准肩腰腿、肤色和追视。查看[全身前后对照](预览/莱伊-E2校准前后与D9全身对照.png)、[眼神特写](预览/莱伊-E2校准前后与D9眼神对照.png)、[九向追视](预览/莱伊-E2校准版与D9九向对照.png)和[同轨迹动作](预览/莱伊-E2校准版与D9动态对照.mp4)。原稿与历史对照保留 E2 文件名。

E 转身时，背心沿胸廓转动，肩臂在衣缘后方独立移动。可查看[侧转前后对照视频](预览/莱伊-E2侧转质感调整前后对照.mp4)，或放大检查[最左侧](预览/莱伊-E2侧转质感左转对照.png)和[最右侧](预览/莱伊-E2侧转质感右转对照.png)的肩线、缝线与腋下遮挡。

莱伊按 `Tab` 在 Live2D 和 3D 之间切换。两种模式共用 A 至 D。穿 E 时进入 3D，暂用上次的共用服装。直接切回可恢复原穿搭，在 3D 里换装则保留新选择。在 3D 模式下，按住 `Shift` 并用鼠标左键左右拖动可旋转模型，按 `0` 回到正面。

![四套服饰从左至右为砂岩行装、夜班巡线、风铃假日、晴湾逐浪。上排为 Live2D，下排为 3D。](预览/莱伊-四套换装对照.png)

- [交互逻辑](runtime/motion.mjs)与[基础服饰和动作配置](shared/ray.json)由两种模式共用。E 的 [Live2D 专属配置](shared/live2d.json)和[运行版复验脚本](分析/E套复验.ps1)单独维护。
- 新增其他干员和皮肤时，按[接入步骤](.agent/skills/ray-live2d-motion/references/stages.md#接入其他干员)配置[干员表](shared/operators.json)、分层目录和对应驱动。模型齐备后重新启动桌宠。单独制作陈时可用 `node runtime/chen-main.cjs` 打开独立预览。另见[阿米娅模型说明](Live2D/Amiya/说明.md)和[蕾缪安模型说明](Live2D/Lemuen/说明.md)。
- `node .\runtime\test.mjs` 检查追视、悬停和抚摸。运行 `.\runtime\qa.ps1 smoke` 可在隐藏窗口中检查换装、模型切换、缩放和拖动。
- [打包与发布](.agent/skills/ray-release/SKILL.md)按配置收录所有已接入的 Live2D 干员和皮肤。每次验收通过后，项目根目录的 `dist/` 会更新单文件 EXE、便携 ZIP、解压版目录和 `SHA256SUMS.txt`。发布时直接从该目录上传 EXE、ZIP 和校验清单。

</details>

<details>
<summary>服饰原画、分层源稿与三维模型</summary>

| 服饰 | 原画 | 二维分层 | Cubism 工程 | 三维模型 |
| --- | --- | --- | --- | --- |
| A 砂岩行装 | [PNG](莱伊设定/A-砂岩行装.png) | [PSD](Live2D/A/A.psd) | [A.cmo3](Live2D/A/export/A.cmo3) | [A.glb](3D/outfits/A.glb) |
| B 夜班巡线 | [PNG](莱伊设定/B-夜班巡线.png) | [PSD](Live2D/B/B.psd) | [B.cmo3](Live2D/B/export/B.cmo3) | [B.glb](3D/outfits/B.glb) |
| C 风铃假日 | [PNG](莱伊设定/C-风铃假日.png) | [PSD](Live2D/C/C.psd) | [C.cmo3](Live2D/C/export/C.cmo3) | [C.glb](3D/outfits/C.glb) |
| D 晴湾逐浪 | [PNG](莱伊设定/D-晴湾逐浪.png) | [PSD](Live2D/D/D.psd) | [D.cmo3](Live2D/D/export/D.cmo3) | [D.glb](3D/outfits/D.glb) |
| E 轻便运动 | [五稿](莱伊设定/E-矿区轻装-审稿/E2-莱伊-轻便运动-服设五稿.png) | [PSD](Live2D/E/E.psd) | [E.cmo3](Live2D/E/export/E.cmo3) | — |
| 赤刃明霄陈 A 战装 | [正面](赤刃明霄陈设定/复核稿/A-赤刃明霄陈-正面立绘.png) | [PSD](Live2D/Chen/Chen.psd) | [Chen.cmo3](Live2D/Chen/export/Chen.cmo3) | — |

- **Live2D** 使用 `.p2lrt` 和分层贴图。追视、摸头和衣料回摆由桌宠实时驱动，单独打开 Cubism 工程时无法复现全部交互。参见[分层说明](Live2D/分层说明.md)和[导出说明](Live2D/导出.md)。
- **3D** 的四套服饰共用一副骨架。编辑时使用 [Blender 工程](3D/Ray.blend)，在通用查看器中预览时选用表格中的单套 GLB。参见[三维制作说明](3D/README.md)。

</details>

[角色与服饰设定](莱伊设定/形体与服饰说明.md) · [建模工作流](建模工作流.md) · [服设制作 Skill](.agent/skills/character-outfit-sheet/SKILL.md) · [Live2D 动态制作 Skill](.agent/skills/ray-live2d-motion/SKILL.md)
