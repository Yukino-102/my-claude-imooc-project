# Vendor 资源

这些文件是为了让原型在 Live Server / 本地静态服务器下稳定渲染而本地化的第三方资源，不参与业务逻辑。

| 文件 | 来源 | 说明 |
| --- | --- | --- |
| `tailwindcss.js` | https://cdn.tailwindcss.com | Tailwind CSS 浏览器构建；用于解析页面中的 Tailwind 类名 |
| `iconify-icon.min.js` | https://code.iconify.design/iconify-icon/2.1.0/iconify-icon.min.js | Iconify 图标 Web Component；图标数据按需从 Iconify API 加载 |
| `echarts.min.js` | https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js | Apache ECharts 5.5.1，用于统计页和首页图表 |

> 墨刀导出的 `tailwindcss.js` 在独立页面中不会生效，因此页面统一引用了本目录下的 Tailwind 构建。
> 如果后续要做生产构建，建议改用 Tailwind CLI / PostCSS 生成静态 CSS，而不是运行时浏览器构建。
