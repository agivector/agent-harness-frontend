/**
 * 作者：AGI|林溪
 * 时间：2026-12-09
 * 描述：将助手 Markdown 回复转换为禁用原始 HTML 的格式化内容。
 */
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import typescript from 'highlight.js/lib/languages/typescript'
import MarkdownIt from 'markdown-it'

for (const [name, language] of Object.entries({ bash, java, javascript, json, python, typescript })) {
  hljs.registerLanguage(name, language)
}

const markdown = new MarkdownIt({ html: false, breaks: true })
const escapeHtml = markdown.utils.escapeHtml

// 为代码块生成语言标签、复制按钮和高亮内容。
function codeBlock(source: string, language = ''): string {
  const code = language && hljs.getLanguage(language) && source.length < 20_000
    ? hljs.highlight(source, { language, ignoreIllegals: true }).value
    : escapeHtml(source)
  return '<div class="message-code"><div class="message-code-header">'
    + `<span>${escapeHtml(language || '纯文本')}</span>`
    + '<button type="button" class="text-button" data-copy-code>复制代码</button></div>'
    + `<pre><code class="hljs">${code}</code></pre></div>\n`
}

markdown.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index]
  const language = token.info.trim().split(/\s+/, 1)[0].toLowerCase()
  return codeBlock(token.content, language)
}
markdown.renderer.rules.code_block = (tokens, index) => codeBlock(tokens[index].content)
markdown.renderer.rules.image = (tokens, index) => escapeHtml(tokens[index].content)

// 渲染常见 Markdown 语法。图片仅展示替代文本，避免自动请求外部地址。
export function renderMarkdown(source: string): string {
  return markdown.render(source)
}
