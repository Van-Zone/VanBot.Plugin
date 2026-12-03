// skia-canvas 是可选依赖，没装时插件降级为纯文本渲染。
// 这里只声明插件用到的类型，保证未安装本地依赖也能通过静态检查。
declare module "skia-canvas" {
    export class Image {
        constructor(src?: any, opts?: any);
        width: number;
        height: number;
        src: any;
        toBuffer(format?: string): Promise<Buffer>;
    }
    export class Canvas {
        constructor(width: number, height: number);
        width: number;
        height: number;
        getContext(type: "2d"): CanvasRenderingContext2D;
        toBuffer(format?: string): Promise<Buffer>;
    }
    export class CanvasRenderingContext2D {
        [key: string]: any;
    }
}