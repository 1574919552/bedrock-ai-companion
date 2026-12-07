# API 事实记录（避免重复调研）

标注：[已核实]=读过类型定义/官方文档；[未验证]=二手资料，需实测。

## 包版本（2026-12-07，npm view）
- `@minecraft/server` stable 2.11.0；beta 2.14.0-beta.1.27.0-preview.20 [已核实]
- `@minecraft/server-gametest` 无稳定版标签；使用 `1.0.0-beta.1.26.66-stable`（latest 标签是过期的 1.21.60 预览）[已核实]
- `@minecraft/server-net` / `server-admin`：仅 BDS，1.0.0-beta.* [已核实]

## SimulatedPlayer（来自 server-gametest 类型定义）[已核实]
- 模块级 `spawnSimulatedPlayer(location: DimensionLocation, name, gameMode)`：不绑定具体 Test；用 `bot.disconnect()` 移除（Adaptation_AI_Players 文档称 1.26 上不要只用 removeSimulatedPlayer）
- 行为方法：`navigateToEntity(entity, speed?)`、`navigateToLocation(loc, speed?)`、`navigateToLocations`、`stopMoving`、`lookAtLocation`、`jump`、`attackEntity`、`breakBlock`、`interactWithBlock`、`useItemOnBlock`、`giveItem`、`chat`、`rotateBody`
- **皮肤**：`setSkin(options: PlayerSkinData)`，`PlayerSkinData = { armSize?, personaPieces?: {pieceId, productId, type}[], skinColor? }` —— **只支持 Persona 部件/肤色，不支持任意 PNG**。`getPlayerSkin(player)` 可读取真人玩家皮肤，可复制给伙伴。
- 这些接口多数标注 `no-restricted-execution`；模块为 pre-release，可能变更/移除
- 需 Beta APIs 实验开关；Realms 不支持 gametest（Adaptation_AI_Players README）[二手]

## 脚本联网 [已核实/官方文档]
- `@minecraft/server-net` 仅 Bedrock Dedicated Server；单机/Realms 不可用
- 单机接外部服务的候选：游戏内 `/connect`（= `/wsserver`）连本机 WebSocket；需开启作弊；Windows 可能需 UWP 回环放行 [二手，未实测]

## 参考实现的做法（只借鉴思路）
- Minecraft-AI-Builder（MIT）：封闭工具注册表 + schema 校验；Blueprint 操作集 set_block/fill/floor/hollow_box/walls/roof/line/column/repeat/mirror/door/window；每 tick 限量写入（≤384）；撤销最近 3 次；上限 25000 方块 / 每轴 128

## Windows 部署 [二手，来自微软文档/Mojira 搜索结果]
- 游戏 1.21.120 起 Windows 从 UWP 迁到 GDK，com.mojang 路径：`%appdata%\Minecraft Bedrock\Users\Shared\games\com.mojang`（旧 UWP 路径不再适用）
- GDK 版双击 `.mcaddon` 可能只启动游戏而不导入（Mojira MCPE-227874，已确认的 bug）→ 用手动复制到 `development_*_packs`

## 实测记录（用户 Windows 单机，v0.1.1，2026-12-07）
- ✅ 包 v0.1.1 加载成功；`spawnSimulatedPlayer` 可用；调试输出 `[dbg]` 正常
- **皮肤**：经典皮肤（默认 Steve）下 `getPlayerSkin` 返回 `armSize=Wide, personaPieces=[] (0), skinColor={0,0,0}` → `setSkin` 调用成功但无内容可复制，伙伴保持默认外观。结论：**getPlayerSkin 只能复制 Persona 皮肤；经典 PNG 皮肤读不到。**
- 部署坑：双击导入的包存在游戏内部存储（磁盘上只留 `AppData\Local\Temp\Minecraft Bedrock\minecraftpe\TempImportPacks`），同 UUID 旧包会遮蔽新版；解决：游戏内 设置→存储 删旧包，改用 `development_*_packs`，且每次发版提高 manifest 版本号
