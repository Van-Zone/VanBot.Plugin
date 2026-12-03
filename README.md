# VanBot.Plugin

VanBot 的官方插件集合。业务逻辑都写在这里，框架本身不带业务。

相关仓库：[VanBot](https://github.com/Van-Zone/VanBot) · [VanBot.Core](https://github.com/Van-Zone/VanBot.Core) · [VanBot.Adapter](https://github.com/Van-Zone/VanBot.Adapter)

## 现状

Core 仓库目前保留 `txt_host`（词库宿主）作为可用示例，本仓库先占位。和适配器一样，迁移前要先解决导入路径。

插件现在的写法是相对路径导入：

```ts
import { definePlugin } from "../../../src/core/pluginContext.js"
```

放进独立仓库后这个路径就断了。迁移前 Core 需要暴露稳定入口：

```ts
import { definePlugin } from "vanbot-core/plugin"
```

## 布局

```
ts/                市场插件，单文件，安装后落到 Core 的 plugin/ts/
  greet.ts
dev/               开发期插件，一插件一个目录，入口 index.ts
  remind/
    index.ts
    lib/
```

单文件插件用 `definePlugin(meta, setup)`，定时器和监听走 `ctx.setTimeout`、`ctx.on`，停用和热重载才会自动清理。判断平台差异用 `ctx.hasCapabilities`，不要判断平台名。

## 分发方式

- 市场清单指向本仓库的文件，安装到 `app/plugin/ts/`
- 装之前框架会扫源码做风险提示，插件仍然以框架进程权限运行
- 插件支持热重载，改完保存即可生效

## 收录标准

- 只做业务，不碰内核对象、不读 `config.json`
- 不内置账号凭证、不请求来源不明的接口
- 一个插件只解决一件事，名字能看出用途
- 依赖写进插件配置或说明，不要求用户手动装一堆包

## 许可

AGPL-3.0，见 [LICENSE](LICENSE)。
