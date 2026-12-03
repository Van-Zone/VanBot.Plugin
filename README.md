# VanBot.Plugin

VanBot 的官方插件集合，源码形式分发，跟框架一起跑。框架本身不带业务，业务都在插件里。

相关仓库：[VanBot](https://github.com/Van-Zone/VanBot) · [VanBot.Core](https://github.com/Van-Zone/VanBot.Core) · [VanBot.Adapter](https://github.com/Van-Zone/VanBot.Adapter)

## 加载方式

框架启动时扫描 `app/plugin/ts/`：`plugin/ts/<name>.ts` 是插件入口，同名目录 `plugin/ts/<name>/` 放它的附属模块与静态资源。

```powershell
git clone https://github.com/Van-Zone/VanBot.Plugin
Copy-Item VanBot.Plugin\ts\* VanBot.Core\app\plugin\ts\ -Recurse -Force
```

插件通过 `vanbot-core/*` 引用框架内部模块（日志、上下文、消息模型、机器人注册表），所以必须放在框架的 `plugin/ts/` 下，不能脱离框架单独运行。

## 插件清单

### keyword — 超级自定义词库插件

按触发词返回预设内容，支持多词库、变量、定时发送和本地控制台。

- 多词库：一个词库一个 JSON 文件，可随时切换当前生效词库
- 变量：发送消息 ID、词条 ID、词汇量等，可在回复模板里引用
- 富媒体：模板里写 `[image.URL]`、`[video.URL]` 交给框架发送
- 定时：基于 node-schedule 的定时发送
- 控制台：默认监听 `http://127.0.0.1:8899/`，本地管理词库

命令（群里或私聊机器人，需主人权限）：

| 命令 | 作用 |
| --- | --- |
| `#机器人列表` / `#状态` / `#收发统计` | 查看框架与机器人状态 |
| `#插件列表` | 查看已加载插件 |
| `#新增机器人 <配置>` / `#移除机器人 <id>` | 动态增删适配器实例 |
| `[VanBot]<词库名>词库表 ...` | 从 `lexicon_import_url` 导入词库，该字段不配则不可用 |
| `#重整词库` | 重新加载当前词库 |
| `#更新配置` | 重新读取 config.json |
| `#重置本群` | 清空本群词库状态 |
| `#查看标签` / `#查看别名` | 查看词条标签与别名 |

对外能力（其他插件或适配器可调用）：`kw_render` 渲染词库卡片，`kw_coins` 读取或设置机器人当前词库。

本版与线上版的差异：不含远程默认配置下发、卡密授权校验和运行时在线热更新。`#更新插件`、`#更新词库` 只回一句提示，实际更新走仓库拉取后重启。

## 依赖

| 包 | 必需 | 用途 |
| --- | --- | --- |
| node-schedule | 是 | 定时发送 |
| skia-canvas | 否 | 词库卡片图片渲染，未安装时自动降级为纯文本，其余功能不受影响 |

```powershell
cd VanBot.Core\app
npm i node-schedule
# 需要图片渲染再装 skia-canvas
```

## 配置文件

数据目录是框架工作目录下的 `Van_keyword/`，首次启动自动创建空 `config.json`。常用字段：

| 字段 | 说明 |
| --- | --- |
| `OWNER_LIST` | 主人账号列表 |
| `lexicon_import_url` | 词库导入接口地址 |
| `escape_chars` | 转义字符 |
| `noticeMatch` / `errorNotice` / `showRawLog` | 通知匹配、错误提示、原始日志开关 |

## 开发

```powershell
npm i
npm run check   # tsc --noEmit
```

`types/` 下是 Core 与 skia-canvas 的最小类型声明：Core 以 JS 发布、没有随包 .d.ts，skia-canvas 是可选依赖，两份声明只服务静态检查，运行时不参与。

新增插件按上面的布局放：`ts/<name>.ts`，附属文件进 `ts/<name>/`。单文件插件用 `definePlugin(meta, setup)`，定时器和监听走 `ctx.setTimeout`、`ctx.on`，停用和热重载才会自动清理；判断平台差异用 `ctx.hasCapabilities`，不要判断平台名。

收录标准：只做业务，不碰内核对象、不读框架 `config.json`；不内置账号凭证、不请求来源不明的接口；依赖写进说明。

## 许可

AGPL-3.0，见 [LICENSE](LICENSE)。
