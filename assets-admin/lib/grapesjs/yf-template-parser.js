/**
 * YfPhpParser - GrapesJS 设计器配套的 PHP 模板双向解析器
 *
 * 设计原则（dev.md §3.4 §7）：
 *   - PHP 文件本身是真理之源，design_json 是瞬态产物
 *   - 占位载体自包含原 PHP 源（base64 / base64url），零外部状态依赖
 *   - GrapesJS 移动/复制占位时，原 PHP 跟随，round-trip 不破坏
 *
 * v2 上下文感知（修复 v1 已知 attr 限制）：
 *   - 标签外（普通文本 / 元素内容） → <x-php data-content="<base64>"> 占位元素
 *     可视化、可拖拽，data-block 标记块级（foreach/if 等）控制流
 *   - 标签声明区内（含 "..." / '...' / 无引号 属性值，乃至属性名间）
 *       → 纯文本 token：~~YFPHP~~<base64url>~~ENDPHP~~
 *     ASCII 安全字符，可塞进任意属性值不破坏 DOM 结构
 *     `<a href="<?= site_url('x') ?>">` 这类场景已 round-trip 安全
 *
 * 已知限制（v2）：
 *   - 不识别 PHP 字符串字面量内的 ?>（如 <?php echo '?>'; ?> 会错误切分）
 *   - 仅识别标准开标签 <?php / <?=（不支持 short_open_tag <?）
 *   - HTML 注释 / <script> / <style> 内部的 PHP 也会被识别处理（通常这是期望行为）
 */
(function(global){
    'use strict';

    // 仅匹配标准 PHP 开标签 <?php / <?= ；不识别 <? short tag
    var PHP_OPEN_RE = /<\?(?:php\b|=)/i;

    // 属性内 PHP 占位 token（base64url 自包含，字符全部 ASCII 安全：A-Z a-z 0-9 _ - ~）
    // 选定字符均不出现在 base64url 字母表中，能与 base64 主体唯一切分
    // 使用 base64url（无 + / =）以兼容无引号属性值场景
    var ATTR_PHP_TOKEN_OPEN  = '~~YFPHP~~';
    var ATTR_PHP_TOKEN_CLOSE = '~~ENDPHP~~';
    var ATTR_PHP_TOKEN_RE    = /~~YFPHP~~([A-Za-z0-9_\-]+?)~~ENDPHP~~/g;

    /**
     * UTF-8 安全的 base64 编解码（btoa 不支持非 ASCII）
     */
    function utf8Btoa(s){
        return btoa(unescape(encodeURIComponent(s)));
    }
    function utf8Atob(s){
        return decodeURIComponent(escape(atob(s)));
    }
    /**
     * UTF-8 + base64url（无填充，把 + / = 替换为 - _ 与移除）
     * 用于属性值内的 token，避免 = 在无引号属性中被解析为属性赋值
     */
    function utf8Btoa64url(s){
        return utf8Btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function utf8Atob64url(s){
        var t = s.replace(/-/g, '+').replace(/_/g, '/');
        var pad = t.length % 4;
        if( pad ){ t += '===='.slice(pad); }
        return utf8Atob(t);
    }

    function escapeHtml(s){
        return String(s).replace(/[&<>"']/g, function(c){
            return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
        });
    }

    /**
     * 词法切分（保留作为公开 API，外部可用于其它分析）：
     *   返回 [{type:'html'|'php', content:'...'}, ...]
     * 注：parseToHtml 不再依赖此函数，改用就地状态机以同时跟踪标签上下文
     */
    function lexSegments(source){
        var segments = [];
        var i = 0;
        var len = source.length;
        while( i < len ){
            var rest = source.slice(i);
            var m = rest.match(PHP_OPEN_RE);
            if( !m ){
                segments.push({ type: 'html', content: source.slice(i) });
                break;
            }
            var phpStart = i + m.index;
            if( phpStart > i ){
                segments.push({ type: 'html', content: source.slice(i, phpStart) });
            }
            var phpEnd = source.indexOf('?>', phpStart);
            if( phpEnd === -1 ){
                segments.push({ type: 'php', content: source.slice(phpStart) });
                break;
            }
            segments.push({ type: 'php', content: source.slice(phpStart, phpEnd + 2) });
            i = phpEnd + 2;
        }
        return segments;
    }

    /**
     * 启发式：判断 PHP 段是否为块级控制流（影响占位元素的视觉样式）
     */
    function isBlockLevelPhp(php){
        return /\b(foreach|endforeach|if|else|elseif|endif|while|endwhile|for|endfor|switch|endswitch)\b/i.test(php)
            || /^\s*<\?php\s*[\{\}]/.test(php);
    }

    /**
     * PHP 段 → <x-php> 占位元素（用于标签外的可视化场景）
     * 占位元素结构：<x-php data-content="<base64>" [data-block="1"]>预览文本</x-php>
     */
    function makePlaceholder(phpSource){
        var b64 = utf8Btoa(phpSource);
        var isBlock = isBlockLevelPhp(phpSource);
        var preview = phpSource.replace(/\s+/g, ' ').trim();
        if( preview.length > 60 ){
            preview = preview.slice(0, 57) + '...';
        }
        return '<x-php data-content="' + b64 + '"'
            + (isBlock ? ' data-block="1"' : '')
            + '>' + escapeHtml(preview) + '</x-php>';
    }

    /**
     * PHP 段 → 纯文本 token（用于标签声明区 / 属性值内）
     */
    function makeAttrToken(phpSource){
        return ATTR_PHP_TOKEN_OPEN + utf8Btoa64url(phpSource) + ATTR_PHP_TOKEN_CLOSE;
    }

    /**
     * 在 idx 位置是否是 <?php 或 <?= 开标签
     */
    function matchPhpOpenAt(source, idx){
        if( source.charCodeAt(idx) !== 60 ) return false;     // '<'
        if( source.charCodeAt(idx + 1) !== 63 ) return false; // '?'
        var c2 = source.charAt(idx + 2);
        if( c2 === '=' ) return true;
        if( source.substr(idx + 2, 3).toLowerCase() === 'php' ){
            var c5 = source.charAt(idx + 5);
            return !c5 || !/[a-zA-Z0-9_]/.test(c5);
        }
        return false;
    }

    /**
     * 预处理：把 <style> 和 <script> 标签转成 <x-asset> 占位
     *   - GrapesJS 默认会过滤 <script>、接管 <style> 进 Style Manager（破坏业务 CSS）
     *   - 转成 x-asset 占位后画布把它们当普通元素，跟随父组件（如 yf-component）移动/删除
     *   - 例外：<style data-yf-designer="1"> 是设计器自己产出的，不转占位（让 Style Manager 继续管）
     *   - 占位格式：<x-asset data-kind="style|script" data-content="<base64>">[预览]</x-asset>
     *   - 注意：style/script 内部的 PHP 段不再被 parseToHtml 进一步处理（整段 base64 冻结）；
     *           保存时 serializeToPhp 还原为原始 PHP，前台访问时正常执行
     */
    function wrapAssetsAsPlaceholders(source){
        // 先 <script>（任意 type / 任意属性 / 任意内容含 PHP）
        source = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, function(match){
            var b64 = utf8Btoa(match);
            return '<x-asset data-kind="script" data-content="' + b64 + '">script</x-asset>';
        });
        // 再 <style>，跳过带 data-yf-designer 标记的（设计器自己产出，由 Style Manager 管）
        source = source.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, function(match, attrs){
            if( /\bdata-yf-designer\b/i.test(attrs) ){
                return match;   // 保留给上层逻辑分流到 Style Manager
            }
            var b64 = utf8Btoa(match);
            return '<x-asset data-kind="style" data-content="' + b64 + '">style</x-asset>';
        });
        return source;
    }

    /**
     * 反向：<x-asset> 占位 → 原始 <style>/<script> 标签
     * 与 serializeToPhp 配合：先还原 attr token、再还原 <x-php>、最后还原 <x-asset>
     * (顺序原因：x-asset data-content 是整段标签的 base64，与 x-php / attr token 无冲突)
     */
    function unwrapAssetPlaceholders(html){
        return html.replace(/<x-asset\b[^>]*>[\s\S]*?<\/x-asset>/gi, function(match){
            var m = match.match(/data-content="([^"]*)"/);
            if( !m ) return match;
            try {
                return utf8Atob(m[1]);
            } catch(e){
                console.warn('[YfPhpParser] x-asset 解码失败：', match, e);
                return match;
            }
        });
    }

    /**
     * PHP 模板源码 → HTML（含占位）
     * 状态机 + 批量跳转：
     *   - 用 indexOf 直接跳到下一个状态切换字符（'<' '>' '"' "'" 或匹配的引号）
     *   - 中间的纯文本一次性 slice 入栈，避免 char-by-char 循环
     * 上下文区分：
     *   - 标签外的 PHP → <x-php> 占位（可视化）
     *   - 标签声明区内（含属性值）的 PHP → 文本 token（不破坏 DOM）
     * 资产保护：
     *   - <style>/<script> 整段先转 <x-asset> 占位（避免 GrapesJS 过滤/接管），内部 PHP 跟随冻结
     */
    function parseToHtml(source){
        if( typeof source !== 'string' || source.length === 0 ){
            return '';
        }
        // 先把 <style>/<script> 转占位，让状态机看到的是 x-asset 普通元素
        source = wrapAssetsAsPlaceholders(source);
        var parts = [];
        var i = 0;
        var len = source.length;
        var inTag = false;
        var attrQuote = null;

        while( i < len ){
            // 1) 优先识别 PHP 段（matchPhpOpenAt 是 O(1) 检查）
            if( matchPhpOpenAt(source, i) ){
                var closeIdx = source.indexOf('?>', i);
                var phpSrc;
                if( closeIdx === -1 ){
                    phpSrc = source.slice(i);
                    i = len;
                } else {
                    phpSrc = source.slice(i, closeIdx + 2);
                    i = closeIdx + 2;
                }
                parts.push(inTag ? makeAttrToken(phpSrc) : makePlaceholder(phpSrc));
                continue;
            }

            // 2) 批量跳到下一个状态切换字符（按当前上下文取最近的）
            var jump;
            if( !inTag ){
                jump = source.indexOf('<', i);
            } else if( attrQuote ){
                var qIdx  = source.indexOf(attrQuote, i);
                var ltIdx = source.indexOf('<', i);
                jump = (qIdx === -1) ? ltIdx
                     : (ltIdx === -1) ? qIdx
                     : (qIdx < ltIdx ? qIdx : ltIdx);
            } else {
                var nextLt = source.indexOf('<', i);
                var nextDq = source.indexOf('"', i);
                var nextSq = source.indexOf("'", i);
                var nextGt = source.indexOf('>', i);
                jump = -1;
                if( nextLt !== -1 ) jump = nextLt;
                if( nextDq !== -1 && (jump === -1 || nextDq < jump) ) jump = nextDq;
                if( nextSq !== -1 && (jump === -1 || nextSq < jump) ) jump = nextSq;
                if( nextGt !== -1 && (jump === -1 || nextGt < jump) ) jump = nextGt;
            }

            if( jump === -1 ){
                parts.push(source.slice(i));
                break;
            }
            if( jump > i ){
                parts.push(source.slice(i, jump));
                i = jump;
            }

            // 3) 处理 jump 处的状态切换
            var ch = source.charAt(i);
            if( ch === '<' ){
                if( matchPhpOpenAt(source, i) ){
                    continue;  // 下一轮 PHP 分支处理
                }
                if( !inTag && i + 1 < len && /[a-zA-Z!\/]/.test(source.charAt(i + 1)) ){
                    inTag = true;
                }
                parts.push('<');
                i++;
            } else if( ch === '>' && inTag && !attrQuote ){
                inTag = false;
                parts.push('>');
                i++;
            } else if( inTag && !attrQuote && (ch === '"' || ch === "'") ){
                attrQuote = ch;
                parts.push(ch);
                i++;
            } else if( inTag && attrQuote && ch === attrQuote ){
                attrQuote = null;
                parts.push(ch);
                i++;
            } else {
                // 状态外的 '"' '\'' '>' 等（如标签外文本里的引号）：原样推进
                parts.push(ch);
                i++;
            }
        }
        return parts.join('');
    }

    /**
     * HTML（含占位）→ PHP 模板源码
     *
     * 两步还原（顺序重要）：
     *   1) 先扫描属性 token：~~YFPHP~~<base64url>~~ENDPHP~~ → 原 PHP 源
     *   2) 再整段替换 <x-php>...</x-php>：data-content 取 base64 解码
     * 顺序原因：第二步会丢弃 <x-php> 元素的 inner text（preview），
     * 万一 preview 中混入 token 字符串也无所谓（最终输出来自 data-content）
     */
    function serializeToPhp(html){
        if( typeof html !== 'string' || html.length === 0 ){
            return '';
        }
        // 第一步：还原属性内 token
        html = html.replace(ATTR_PHP_TOKEN_RE, function(match, b64url){
            try {
                return utf8Atob64url(b64url);
            } catch(e){
                console.warn('[YfPhpParser] 属性 token 解码失败：', match, e);
                return match;
            }
        });
        // 第二步：还原 <x-php> 元素
        html = html.replace(/<x-php\b[^>]*>[\s\S]*?<\/x-php>/gi, function(match){
            var m = match.match(/data-content="([^"]*)"/);
            if( !m ){
                return match;
            }
            try {
                return utf8Atob(m[1]);
            } catch(e){
                console.warn('[YfPhpParser] 反 base64 失败，占位元素已破损：', match, e);
                return match;
            }
        });
        // 第三步：还原 <x-asset>（style/script 资产占位）→ 原始 <style>/<script> 标签
        // 放在最后：x-asset data-content 是整段标签的 base64，可能含 <?php?> 字符串，先还原 x-php 不影响
        return unwrapAssetPlaceholders(html);
    }

    /**
     * Round-trip 自检：源 → parse → serialize 应等于源（开发期验证）
     */
    function selfTest(source){
        var html = parseToHtml(source);
        var back = serializeToPhp(html);
        return {
            ok: back === source,
            source: source,
            html: html,
            back: back
        };
    }

    global.YfPhpParser = {
        version: '2.1.0',
        lexSegments: lexSegments,
        parseToHtml: parseToHtml,
        serializeToPhp: serializeToPhp,
        wrapAssetsAsPlaceholders: wrapAssetsAsPlaceholders,
        unwrapAssetPlaceholders: unwrapAssetPlaceholders,
        selfTest: selfTest
    };
})(window);
