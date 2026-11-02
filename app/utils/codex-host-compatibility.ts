import {
  CodexHostCompatibilityState,
  type CodexHostCompatibilityDetail,
} from '../types/codex-host'

const COMPATIBILITY_MESSAGES: Readonly<Record<string, string>> = {
  runtime_unavailable:
    '电脑已连接，本机 Codex 暂时无法启动。请打开连接助手查看诊断。',
  version_not_supported:
    '当前 Codex 版本尚未审核，仅可查看已有数据，执行尚未开放。无需重新绑定电脑。',
  unknown_version_read_only:
    '当前 Codex 版本尚未审核，仅可查看已有数据，执行尚未开放。无需重新绑定电脑。',
  manifest_not_approved:
    '当前 Codex 版本的协议档案尚未通过审核，仅可查看已有数据。',
  unknown_schema_read_only:
    '本机 Codex 协议与已审核档案不一致，仅可查看已有数据。请更新连接助手或选择已支持的 Codex 程序。',
  unknown_schema_mutation_blocked:
    '本机 Codex 协议与已审核档案不一致，仅可查看已有数据。请更新连接助手或选择已支持的 Codex 程序。',
  agent_protocol_not_supported:
    '连接助手协议需要更新。请覆盖安装新版助手，已有绑定和工作区会保留。',
  version_below_minimum: '本机 Codex 版本低于最低支持版本，请更新 Codex。',
  version_blocked: '本机 Codex 版本已被停用，请选择已支持的版本。',
  capability_missing: '当前电脑尚未开放此项功能，请查看连接助手诊断。',
  method_not_supported: '当前 Codex 的此项功能尚未开放。',
}

/** 展示控制面给出的兼容原因；不在浏览器重新推断兼容资格。 */
export const getCodexHostCompatibilityMessage = (
  compatibility: CodexHostCompatibilityDetail,
): string | null => {
  if (
    compatibility.state === CodexHostCompatibilityState.Compatible ||
    compatibility.state === CodexHostCompatibilityState.Unknown
  )
    return null
  return (
    (compatibility.reason_code
      ? COMPATIBILITY_MESSAGES[compatibility.reason_code]
      : null) ??
    '电脑已连接，执行尚未开放。请查看连接助手诊断；已有数据仍可查看。'
  )
}
