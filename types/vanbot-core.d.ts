// VanBot.Core 以 JS 形式发布，没有随包提供 .d.ts。
// 这里按插件实际用到的接口写最小声明，只为本仓库静态检查服务，运行时不参与。
declare module "vanbot-core/adapter" {
    export class BaseAdapter {
        [key: string]: any;
        callApi<T = any>(api: string, params?: Record<string, any>): Promise<T>;
    }
}

declare module "vanbot-core/plugin" {
    export const definePlugin: any;
    export type PluginContext = any;
}

declare module "vanbot-core/core/logger.js" {
    export function botLog(...args: any[]): any;
}

declare module "vanbot-core/core/botRegistry.js" {
    export function get_bot(id: string): any;
}

declare module "vanbot-core/core/models/event.js" {
    export type BotEvent = any;
}

declare module "vanbot-core/core/models/message.js" {
    export const MessageSegment: any;
}