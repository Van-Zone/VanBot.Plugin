type ConfigType = {
    segKeep: Record<string, string>
}

export function transMessage(segList: Array<{ type: string; data: Record<string, any> }>, config: ConfigType): string {
    let res = ""
    for (const seg of segList) {
        const tpl = config.segKeep?.[seg.type] ?? ""
        if (!tpl) continue
        let output = tpl
        for (const key in seg.data) {
            let val = seg.data[key]
            if (seg.type === "image" && key === "url" && !val) val = seg.data.temp_url
            output = output.replaceAll(`{${key}}`, String(val ?? ""))
        }
        res += output
    }
    return res.replaceAll("\n", "\\n")
}

// 通知 → 可匹配文本：形如 [group_member.increase]，没有 sub_type 时只到类型
// 这段文本既用于打日志，也直接丢给词库匹配，不再走模板渲染
export function noticeToText(raw: any, selfId: string | number): { text: string; targetId: string } {
    const type = String(raw?.notice_type ?? "")
    const sub = String(raw?.sub_type ?? "")
    const d = raw?.raw_event ?? raw ?? {}
    const groupId = String(d.group_openid ?? d.group_id ?? raw?.group_id ?? "")
    const userId = String(
        d.member_openid ?? d.op_member_openid ?? d.openid ?? d.target_id ?? d.user_id ?? raw?.user_id ?? ""
    )
    return {
        text: sub ? `[${type}.${sub}]` : `[${type}]`,
        targetId: groupId || userId || String(selfId),
    }
}

// 元事件 → 可匹配文本；心跳不产生文本（避免每几分钟刷一行）
export function metaToText(raw: any, selfId: string | number): { text: string; targetId: string } {
    const type = String(raw?.meta_event_type ?? "")
    if (type === "heartbeat") return { text: "", targetId: String(selfId) }
    const sub = String(raw?.sub_type ?? "")
    return { text: sub ? `[${type}.${sub}]` : `[${type}]`, targetId: String(selfId) }
}
