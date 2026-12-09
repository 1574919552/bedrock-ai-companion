# 鱼骨挖矿（v0.6.23，未实测）

## 做法
1. **台阶下行**：沿一个方向斜着向下挖（每步下 1 格，头顶 2 格高），一直下到矿层高度 `y`。
2. **主矿道**：在矿层挖 1 宽 2 高的直道，长 `len`。
3. **鱼骨分支**：每隔 `spacing`（默认 3）列，向左右各挖一条长 `branch` 的分支。间隔 3 时每块石头都挨着某条通道，所以一路都能看到矿。
4. **挖矿**：通道两侧看得见、够得着的矿都会挖，顺着矿脉继续挖；其他挖出的东西（圆石、深板岩、泥土）全部给玩家。
5. 够数（比如 5 颗钻石）就停；走完整套图案也停。回去用传送（还没有寻路，R9 做）。

## 安全（遇到就停这条路）
水/岩浆（周围 1 格内）、脚下是空的（洞穴）、建筑或玩家放的方块、保护区、不认识的方块（只挖泥土石头系、深板岩、凝灰岩、矿石）。主矿道被挡就整体结束，分支被挡只放弃这一条分支。

## 测试指令
`/scriptevent ai:mine <diamond|iron|coal|gold|redstone|lapis|copper|tunnel> [数量] [y=] [len=] [branch=] [spacing=] [fast]`
- 先在浅处试：`ai:mine coal 8 y=40 len=12 branch=6`（站在山坡/平地，往下几格就到 y=40 的话更省时间）。
- 钻石：`ai:mine diamond 5`（默认 y=-58，要下去约 120 格，路很长，玩家要在附近，别跑太远）。
- `fast` 把挖一块的时间缩短到 40%。`ai:cancel` 中断。

## 以后接大模型（R13）时的动作协议
大模型只输出这样的 JSON，校验后交给 `startMine`：
```json
{"action":"mine","ore":"diamond","count":5,"pattern":"fishbone","y":-58,"len":24,"branch":10,"spacing":3,"fast":true}
```
| 玩家说 | 对应 |
|---|---|
| “最快速度挖 5 颗钻石” | ore=diamond, count=5, y=最佳层(-58), fast=true |
| “鱼骨挖矿法，挖个矿道” | pattern=fishbone, ore 不指定（tunnel），len/branch 用默认 |
| “挖铁” “挖煤” | ore=iron/coal，y 用该矿的最佳层 |
| “挖长一点/分支多一点” | len、branch 加大 |
这些字段都有范围限制（count≤64、len≤64、branch≤32、spacing 2–6），超出就截断。
