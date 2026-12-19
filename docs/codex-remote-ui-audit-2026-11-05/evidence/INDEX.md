# 证据索引

本目录用于本次 test 工作区 UI 审查。截图中的历史会话内容只作为观察数据。文件名是采集标签，真实状态以报告说明、截图和 JSON 为准。

用户原图 00 来自用户附件。55 直接从独立浏览器上下文采集，测量位于 interaction-observations.json。51 为客户端本地离线模拟，不代表线上事故。

[返回报告](../README.md) · [交互与测量](interaction-observations.json) · [常规采集记录](coverage.json)

| 截图                                                                   | 状态 / 采集标签                          | CSS 视口  | DOM 记录                                   |
| ---------------------------------------------------------------------- | ---------------------------------------- | --------- | ------------------------------------------ |
| [00-user-provided.png](00-user-provided.png)                           | 用户提供的原始截图                       | 用户原图  | 见来源说明                                 |
| [01-login.png](01-login.png)                                           | login                                    | 1920×1080 | [JSON](01-login.json)                      |
| [02-desktop-home.png](02-desktop-home.png)                             | desktop-home                             | 1920×1080 | [JSON](02-desktop-home.json)               |
| [03-desktop-chat.png](03-desktop-chat.png)                             | desktop-chat                             | 1920×1080 | [JSON](03-desktop-chat.json)               |
| [04-desktop-context-changes.png](04-desktop-context-changes.png)       | desktop-context-changes                  | 1920×1080 | [JSON](04-desktop-context-changes.json)    |
| [05-desktop-context-output.png](05-desktop-context-output.png)         | desktop-context-output                   | 1920×1080 | [JSON](05-desktop-context-output.json)     |
| [06-desktop-context-approvals.png](06-desktop-context-approvals.png)   | desktop-context-approvals                | 1920×1080 | [JSON](06-desktop-context-approvals.json)  |
| [07-desktop-empty-chat.png](07-desktop-empty-chat.png)                 | 新建尚未跳转时的旧会话，并非新会话空态   | 1920×1080 | [JSON](07-desktop-empty-chat.json)         |
| [08-desktop-running.png](08-desktop-running.png)                       | 旧会话收到 UI 观察消息后的准备态         | 1920×1080 | [JSON](08-desktop-running.json)            |
| [09-desktop-running-settled.png](09-desktop-running-settled.png)       | 新建跳转后的空会话，并非运行态           | 1920×1080 | [JSON](09-desktop-running-settled.json)    |
| [10-desktop-new-empty.png](10-desktop-new-empty.png)                   | desktop-new-empty                        | 1920×1080 | [JSON](10-desktop-new-empty.json)          |
| [11-desktop-new-running.png](11-desktop-new-running.png)               | desktop-new-running                      | 1920×1080 | [JSON](11-desktop-new-running.json)        |
| [12-laptop-running.png](12-laptop-running.png)                         | 1280px 视口切换时的页面状态              | 1280×800  | [JSON](12-laptop-running.json)             |
| [13-mobile-running.png](13-mobile-running.png)                         | 恢复态与连接提示，并非稳定执行态         | 390×844   | [JSON](13-mobile-running.json)             |
| [14-mobile-chat.png](14-mobile-chat.png)                               | mobile-chat                              | 390×844   | [JSON](14-mobile-chat.json)                |
| [15-mobile-menu.png](15-mobile-menu.png)                               | mobile-menu                              | 390×844   | [JSON](15-mobile-menu.json)                |
| [16-mobile-rename-modal.png](16-mobile-rename-modal.png)               | mobile-rename-modal                      | 390×844   | [JSON](16-mobile-rename-modal.json)        |
| [17-mobile-context.png](17-mobile-context.png)                         | mobile-context                           | 390×844   | [JSON](17-mobile-context.json)             |
| [18-mobile-context-keyboard.png](18-mobile-context-keyboard.png)       | mobile-context-keyboard                  | 390×844   | [JSON](18-mobile-context-keyboard.json)    |
| [19-mobile-320-chat.png](19-mobile-320-chat.png)                       | 320px 会话完成后的布局                   | 320×640   | [JSON](19-mobile-320-chat.json)            |
| [20-mobile-execution-settings.png](20-mobile-execution-settings.png)   | mobile-execution-settings                | 320×640   | [JSON](20-mobile-execution-settings.json)  |
| [21-desktop-execution-settings.png](21-desktop-execution-settings.png) | 桌面运行设置加载中                       | 1366×768  | [JSON](21-desktop-execution-settings.json) |
| [22-desktop-settings.png](22-desktop-settings.png)                     | desktop-settings                         | 1366×768  | [JSON](22-desktop-settings.json)           |
| [23-desktop-host-rename.png](23-desktop-host-rename.png)               | desktop-host-rename                      | 1366×768  | [JSON](23-desktop-host-rename.json)        |
| [24-desktop-host-revoke.png](24-desktop-host-revoke.png)               | desktop-host-revoke                      | 1366×768  | [JSON](24-desktop-host-revoke.json)        |
| [25-desktop-code-modal.png](25-desktop-code-modal.png)                 | desktop-code-modal                       | 1366×768  | [JSON](25-desktop-code-modal.json)         |
| [26-mobile-settings.png](26-mobile-settings.png)                       | mobile-settings                          | 390×844   | [JSON](26-mobile-settings.json)            |
| [27-mobile-host-rename.png](27-mobile-host-rename.png)                 | mobile-host-rename                       | 390×844   | [JSON](27-mobile-host-rename.json)         |
| [28-mobile-code-modal.png](28-mobile-code-modal.png)                   | mobile-code-modal                        | 390×844   | [JSON](28-mobile-code-modal.json)          |
| [29-mobile-settings-dark.png](29-mobile-settings-dark.png)             | 主题切换瞬间；不作为持续颜色缺陷         | 390×844   | [JSON](29-mobile-settings-dark.json)       |
| [30-mobile-completed-initial.png](30-mobile-completed-initial.png)     | 原上下文返回会话后的阅读位置             | 390×844   | [JSON](30-mobile-completed-initial.json)   |
| [31-mobile-markdown-bottom.png](31-mobile-markdown-bottom.png)         | mobile-markdown-bottom                   | 390×844   | [JSON](31-mobile-markdown-bottom.json)     |
| [32-mobile-copy-feedback.png](32-mobile-copy-feedback.png)             | mobile-copy-feedback                     | 390×844   | [JSON](32-mobile-copy-feedback.json)       |
| [33-mobile-navigation.png](33-mobile-navigation.png)                   | mobile-navigation                        | 390×844   | [JSON](33-mobile-navigation.json)          |
| [34-mobile-search-empty.png](34-mobile-search-empty.png)               | mobile-search-empty                      | 390×844   | [JSON](34-mobile-search-empty.json)        |
| [35-mobile-archived.png](35-mobile-archived.png)                       | 归档初始加载；稳定态请看63               | 390×844   | [JSON](35-mobile-archived.json)            |
| [36-mobile-approvals.png](36-mobile-approvals.png)                     | mobile-approvals                         | 390×844   | [JSON](36-mobile-approvals.json)           |
| [37-mobile-projects.png](37-mobile-projects.png)                       | mobile-projects                          | 390×844   | [JSON](37-mobile-projects.json)            |
| [38-mobile-project-detail.png](38-mobile-project-detail.png)           | mobile-project-detail                    | 390×844   | [JSON](38-mobile-project-detail.json)      |
| [39-mobile-verify-device.png](39-mobile-verify-device.png)             | mobile-verify-device                     | 390×844   | [JSON](39-mobile-verify-device.json)       |
| [40-desktop-search-empty.png](40-desktop-search-empty.png)             | desktop-search-empty                     | 1366×768  | [JSON](40-desktop-search-empty.json)       |
| [41-desktop-archived.png](41-desktop-archived.png)                     | desktop-archived                         | 1366×768  | [JSON](41-desktop-archived.json)           |
| [42-desktop-bottom-menu.png](42-desktop-bottom-menu.png)               | desktop-bottom-menu                      | 1366×768  | [JSON](42-desktop-bottom-menu.json)        |
| [43-desktop-settings-dark.png](43-desktop-settings-dark.png)           | desktop-settings-dark                    | 1366×768  | [JSON](43-desktop-settings-dark.json)      |
| [44-desktop-modal-dark.png](44-desktop-modal-dark.png)                 | desktop-modal-dark                       | 1366×768  | [JSON](44-desktop-modal-dark.json)         |
| [45-desktop-execution-loaded.png](45-desktop-execution-loaded.png)     | desktop-execution-loaded                 | 1366×768  | [JSON](45-desktop-execution-loaded.json)   |
| [46-desktop-long-thread.png](46-desktop-long-thread.png)               | desktop-long-thread                      | 1366×768  | [JSON](46-desktop-long-thread.json)        |
| [47-desktop-long-output.png](47-desktop-long-output.png)               | desktop-long-output                      | 1366×768  | [JSON](47-desktop-long-output.json)        |
| [48-desktop-command-expanded.png](48-desktop-command-expanded.png)     | desktop-command-expanded                 | 1366×768  | [JSON](48-desktop-command-expanded.json)   |
| [49-desktop-diff-list.png](49-desktop-diff-list.png)                   | desktop-diff-list                        | 1366×768  | [JSON](49-desktop-diff-list.json)          |
| [50-desktop-diff-file.png](50-desktop-diff-file.png)                   | desktop-diff-file                        | 1366×768  | [JSON](50-desktop-diff-file.json)          |
| [51-mobile-offline-overlay.png](51-mobile-offline-overlay.png)         | 浏览器本地离线模拟，之后已恢复联网       | 390×844   | [JSON](51-mobile-offline-overlay.json)     |
| [52-landscape-short.png](52-landscape-short.png)                       | landscape-short                          | 844×390   | [JSON](52-landscape-short.json)            |
| [53-tablet-768.png](53-tablet-768.png)                                 | tablet-768                               | 768×1024  | [JSON](53-tablet-768.json)                 |
| [54-tablet-767.png](54-tablet-767.png)                                 | tablet-767                               | 767×1024  | [JSON](54-tablet-767.json)                 |
| [55-fresh-session-scroll.png](55-fresh-session-scroll.png)             | 独立浏览器上下文稳定贴底，测量见交互记录 | 1366×768  | 见来源说明                                 |
| [56-desktop-menu-dismiss.png](56-desktop-menu-dismiss.png)             | desktop-menu-dismiss                     | 1366×768  | [JSON](56-desktop-menu-dismiss.json)       |
| [57-desktop-long-prose.png](57-desktop-long-prose.png)                 | desktop-long-prose                       | 1366×768  | [JSON](57-desktop-long-prose.json)         |
| [58-desktop-markdown-headings.png](58-desktop-markdown-headings.png)   | desktop-markdown-headings                | 1366×768  | [JSON](58-desktop-markdown-headings.json)  |
| [59-desktop-projects.png](59-desktop-projects.png)                     | desktop-projects                         | 1366×768  | [JSON](59-desktop-projects.json)           |
| [60-desktop-project-detail.png](60-desktop-project-detail.png)         | desktop-project-detail                   | 1366×768  | [JSON](60-desktop-project-detail.json)     |
| [61-desktop-approvals.png](61-desktop-approvals.png)                   | desktop-approvals                        | 1366×768  | [JSON](61-desktop-approvals.json)          |
| [62-desktop-verify-device.png](62-desktop-verify-device.png)           | desktop-verify-device                    | 1366×768  | [JSON](62-desktop-verify-device.json)      |
| [63-mobile-archived-settled.png](63-mobile-archived-settled.png)       | 已读到真实归档会话的移动列表             | 390×844   | [JSON](63-mobile-archived-settled.json)    |
| [64-mobile-code-wrap.png](64-mobile-code-wrap.png)                     | mobile-code-wrap                         | 390×844   | [JSON](64-mobile-code-wrap.json)           |
| [65-mobile-history-scroll.png](65-mobile-history-scroll.png)           | mobile-history-scroll                    | 390×844   | [JSON](65-mobile-history-scroll.json)      |
| [66-mobile-final.png](66-mobile-final.png)                             | mobile-final                             | 390×844   | [JSON](66-mobile-final.json)               |
