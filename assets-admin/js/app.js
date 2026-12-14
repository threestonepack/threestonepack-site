var php = {},fc = {}, _ajaxMessageTimeout = 10;
window.php = php; window.fc = fc;
// 记录控制键状态
const keydowns = {
  ctrl: false,
  shift: false,
  alt: false,
  meta: false // Mac Command 键
};
/*
 * 说明：系统前端全局函数库
 * 作者：范灿杰 邮箱 973432436@qq.com
 * 日期：2014年1月17日
*/

/**
 * HTML 转义 —— 将字符串中的特殊字符转为 HTML 实体，防止 XSS
 * 支持在模板字符串拼接中安全输出用户输入或数据库内容
 * @param {*} s 待转义的值（null/undefined 返回空字符串）
 * @returns {string} 转义后的安全字符串
 */
function escapeHtml(s){ return s == null ? '' : String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

/**
 * 全局轻提示（右上角浮层，几秒后自动消失）
 *
 * 视图里到处写着 fc.msg(...)，但这个函数一直没有实现：
 * 防御式写的那些（`if(window.fc && fc.msg) fc.msg(...)`）静默不提示，
 * 直接调用的那些（article/list.php 的「链接已复制」、product/edit.php 的
 * 「加载失败」等）当场抛 TypeError，把后面的逻辑一起打断。这里补上。
 *
 * 不依赖 SweetAlert2 或 Bootstrap 的 JS：代码编辑器那类页面用的是裸布局
 * （app/views/admin/layouts/view_code.php），只引了 jQuery + app.js，
 * 提示不能挑页面。
 *
 * 用法：
 *   fc.msg('保存成功', 'success');
 *   fc.msg('加载失败');                            // 不带类型按失败处理（现有调用点都是失败分支）
 *   var m = fc.msg('处理中…', 'info', {timeout:0}); // timeout=0 常驻，自己收
 *   m.update('处理中（2/5）…');                     // 原地改文字，不闪
 *   m.close();
 *
 * @param {string} text 提示文字（按纯文本输出，不解析 HTML）
 * @param {string} [type] success | error | warning | info，默认 error
 * @param {object} [opts] timeout：毫秒，0 表示不自动关闭
 * @returns {{close: function}}
 */
fc.msg = function(text, type, opts){
  opts = opts || {};
  type = String(type || 'error').toLowerCase();
  if( !/^(success|error|warning|info)$/.test(type) ) type = 'info';

  var box  = fc._msgBox();
  var icon = { success:'fa-circle-check', error:'fa-circle-xmark', warning:'fa-triangle-exclamation', info:'fa-circle-info' }[type];

  var el = document.createElement('div');
  el.className = 'fc-msg fc-msg-' + type;
  var i = document.createElement('i');
  i.className = 'fas ' + icon;
  var span = document.createElement('span');
  span.textContent = String(text == null ? '' : text);   // 服务端返回的 message 也当纯文本，不给它执行 HTML 的机会
  el.appendChild(i);
  el.appendChild(span);
  box.appendChild(el);

  // 下一帧再上 show，否则和插入 DOM 在同一帧、动画不触发
  requestAnimationFrame(function(){ el.classList.add('show'); });

  var timer = null;
  var closed = false;
  function close(){
    if( closed ) return;
    closed = true;
    if( timer ) clearTimeout(timer);
    el.classList.remove('show');
    setTimeout(function(){ if( el.parentNode ) el.parentNode.removeChild(el); }, 200);
  }
  el.addEventListener('click', close);

  var timeout = opts.timeout === undefined
    ? (type === 'error' || type === 'warning' ? 5000 : 3000)
    : parseInt(opts.timeout, 10);
  if( timeout > 0 ) timer = setTimeout(close, timeout);

  // 原地改文字：进度类提示（「正在上传（2/5）」）用它，比关掉再弹一条不闪
  function update(t){ span.textContent = String(t == null ? '' : t); }

  return { close: close, update: update, el: el };
};

/**
 * 提示浮层的容器（含样式），按需创建一次
 *
 * @returns {HTMLElement}
 */
fc._msgBox = function(){
  var box = document.getElementById('fc-msg-box');
  if( box ) return box;

  if( !document.getElementById('fc-msg-style') ){
    var css = document.createElement('style');
    css.id = 'fc-msg-style';
    css.textContent = [
      '#fc-msg-box{position:fixed;top:16px;right:16px;z-index:10800;display:flex;flex-direction:column;gap:8px;',
      'pointer-events:none;max-width:420px}',
      '.fc-msg{pointer-events:auto;cursor:pointer;display:flex;align-items:flex-start;gap:8px;padding:10px 12px;',
      'border-radius:6px;background:#fff;color:#212529;font-size:14px;line-height:1.5;word-break:break-word;',
      'box-shadow:0 4px 16px rgba(0,0,0,.18);border-left:4px solid #6c757d;',
      'opacity:0;transform:translateX(12px);transition:opacity .18s,transform .18s}',
      '.fc-msg.show{opacity:1;transform:none}',
      '.fc-msg i{margin-top:2px;flex:0 0 auto}',
      '.fc-msg-success{border-left-color:#198754}.fc-msg-success i{color:#198754}',
      '.fc-msg-error{border-left-color:#dc3545}.fc-msg-error i{color:#dc3545}',
      '.fc-msg-warning{border-left-color:#ffc107}.fc-msg-warning i{color:#d39e00}',
      '.fc-msg-info{border-left-color:#0d6efd}.fc-msg-info i{color:#0d6efd}'
    ].join('');
    document.head.appendChild(css);
  }

  box = document.createElement('div');
  box.id = 'fc-msg-box';
  document.body.appendChild(box);
  return box;
};


/**
 * 将字符串转为 Base64（UTF-8 编码安全）
 * @param {string} str 
 * @returns {string}
 */
function base64_encode(str) {
    const utf8Bytes = new TextEncoder().encode(str);
    const binaryStr = String.fromCharCode(...utf8Bytes);
    return btoa(binaryStr).replace(/=+$/, ''); // 去除尾部 =
}

/**
 * 将 Base64 字符串转回原始字符串（UTF-8 解码安全）
 * @param {string} base64Str 
 * @returns {string}
 */
function base64_decode(base64Str) {
    const binaryStr = atob(base64Str);
    const bytes = Uint8Array.from(binaryStr, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}

/**
 * 加密函数（异或加密 + Base64）
 * @param {string} str 
 * @param {string} key 
 * @returns {string}
 */
function encrypt(str, key = 'AUTH_KEY') {
    let coded = '';
    const keyLength = key.length;

    for (let i = 0; i < str.length; i += keyLength) {
        const segment = str.substring(i, i + keyLength);
        let xored = '';
        for (let j = 0; j < segment.length; j++) {
            xored += String.fromCharCode(segment.charCodeAt(j) ^ key.charCodeAt(j));
        }
        coded += xored;
    }

    return base64_encode(coded);
}

/**
 * 解密函数（Base64 解码 + 异或还原）
 * @param {string} str 
 * @param {string} key 
 * @returns {string}
 */
function decrypt(str, key = 'AUTH_KEY') {
    const decoded = base64_decode(str);
    let result = '';
    const keyLength = key.length;

    for (let i = 0; i < decoded.length; i += keyLength) {
        const segment = decoded.substring(i, i + keyLength);
        let xored = '';
        for (let j = 0; j < segment.length; j++) {
            xored += String.fromCharCode(segment.charCodeAt(j) ^ key.charCodeAt(j));
        }
        result += xored;
    }

    return result;
}

/**
 * 转换HTML特殊字符为实体，防止XSS攻击
 * @param {string} str 
 * @returns {string}
 */
fc.escHtml = function (str) {
    return String(str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * 给「用户可自己增删行」的编辑器加拖动排序
 *
 * 后台好几处多行编辑器（模板配置字段、参数表列定义、满减阶梯、扩展字段的 list/table…）
 * 行的顺序都有业务含义，但以前想调顺序只能删掉重加。这里统一挂一个左侧手柄，按住即可上下拖。
 *
 * 用法：
 *   fc.makeSortable( $('#step_rows'), '.input-group' );                  // 纯表单，拖完不用管
 *   fc.makeSortable( $tbody, 'tr', function(){ syncTableDef($card); } ); // JS 序列化的，拖完重新收集
 *
 * 几个实现上的决定：
 * - 用原生 HTML5 拖放，不引 jQuery UI：Layout.php 虽有「见到 .sortable( 就自动注入 jquery-ui」
 *   的机制，但它带的全量 jquery-ui.min.css 会和 Bootstrap 5 的按钮/输入框样式打架。
 * - 事件全部委托在容器上，用户后面新增的行天然可拖，各页面的 addRow() 不用改。
 * - 只有按住手柄才能拖：整行 draggable 会抢掉行内输入框的文本选择。
 * - 拖完必须重排 name 里的行下标（x[2][col] → x[0][col]），见下面 renumberNames()。
 *
 * @param {jQuery}   $container  行的直接父容器（tbody / div）
 * @param {string}   rowSelector 行选择器，如 'tr'、'.input-group'
 * @param {function} onReorder   顺序变化后的回调，参数为 $container；不传则只动 DOM
 */
fc.makeSortable = function ($container, rowSelector, onReorder) {
    if (!$container || !$container.length) return;
    $container = $($container.get(0));
    if ($container.data('fcSortableBound')) return;   // 同一容器只绑一次
    $container.data('fcSortableBound', 1).addClass('fc-sortable');

    var HANDLE = '.fc-drag-handle';
    var $dragging = null;

    // 手柄：<tr> 用独立单元格，其它行型插到行首
    function ensureHandles() {
        $container.children(rowSelector).each(function () {
            var $row = $(this);
            if ($row.find('> ' + HANDLE + ', > td' + HANDLE).length) return;
            var title = '按住拖动可调整顺序';
            if (this.tagName === 'TR') {
                $row.prepend('<td class="fc-drag-handle" title="' + title + '"><i class="fa fa-grip-vertical"></i></td>');
            } else {
                $row.prepend('<span class="fc-drag-handle" title="' + title + '"><i class="fa fa-grip-vertical"></i></span>');
            }
        });
    }
    ensureHandles();
    // 行是后来才 append 的（各页面的「添加」按钮），补挂手柄
    if (window.MutationObserver) {
        new MutationObserver(function () { ensureHandles(); })
            .observe($container.get(0), { childList: true });
    }

    /**
     * 把行内 name 的行下标改成当前 DOM 行号：ext11[2][title] → ext11[0][title]
     *
     * 为什么非重排不可：后台表单统一走 fc.ajaxForm，它先 php.parse_str( $form.serialize() )
     * 把表单变成 JS 对象再发出去。而 JS 对象的整数型键会被引擎强制按数值升序排列
     * （写入顺序 2,0,1 → 遍历顺序 0,1,2），DOM 顺序在浏览器这一步就被抹掉了，
     * 服务端的 array_values() 根本没机会生效——表现就是「拖了等于没拖」。
     *
     * 两条边界：
     * - 只认行内**第一个**「前缀[数字]」，并且只替换同前缀同下标的那一组。行内若还有
     *   别的带下标字段（或更深一层的 x[0][1][y]），一概不动。
     * - name="x[]" 这种不带下标的（list 型编辑器）天然按出现顺序走，正则不匹配，不受影响。
     * - 不碰 id / href / 全局回调名：files 单元格的 extTblPicker_ext1_2_图片 只是个唯一标识，
     *   回调函数内部靠它自己找 input 和按钮，行号对不对得上无所谓，改了反而会失配。
     */
    function renumberNames() {
        $container.children(rowSelector).each(function (idx) {
            var $row = $(this), prefix = null, old = null;
            $row.find('[name]').each(function () {
                if (prefix !== null) return;
                var m = /^([^\[\]]+)\[(\d+)\]/.exec(this.getAttribute('name') || '');
                if (m) { prefix = m[1]; old = m[2]; }
            });
            if (prefix === null || old === String(idx)) return;
            var from = prefix + '[' + old + ']', to = prefix + '[' + idx + ']';
            $row.find('[name]').each(function () {
                var n = this.getAttribute('name');
                if (n.indexOf(from) === 0) this.setAttribute('name', to + n.slice(from.length));
            });
        });
    }

    // 按住手柄才把该行变成可拖；松手后立刻收回，避免影响行内文本选择
    $container.on('mousedown', HANDLE, function () {
        $(this).closest(rowSelector).attr('draggable', 'true');
    });
    $container.on('mouseup mouseleave', function () {
        $container.children(rowSelector).removeAttr('draggable');
    });

    $container.on('dragstart', rowSelector, function (e) {
        $dragging = $(this);
        var dt = e.originalEvent.dataTransfer;
        dt.effectAllowed = 'move';
        try { dt.setData('text/plain', 'row'); } catch (err) {}   // Firefox 不 setData 就不启动拖拽
        $(this).addClass('fc-dragging');
    });

    $container.on('dragend', rowSelector, function () {
        $(this).removeClass('fc-dragging').removeAttr('draggable');
        $container.children(rowSelector).removeClass('fc-drop-before fc-drop-after');
        $dragging = null;
    });

    $container.on('dragover', rowSelector, function (e) {
        if (!$dragging || this === $dragging.get(0)) return;
        e.preventDefault();
        e.originalEvent.dataTransfer.dropEffect = 'move';
        // 鼠标在目标行的上半还是下半，决定插到它前面还是后面
        var rect  = this.getBoundingClientRect();
        var after = (e.originalEvent.clientY - rect.top) > rect.height / 2;
        $(this).toggleClass('fc-drop-after', after).toggleClass('fc-drop-before', !after);
    });

    $container.on('dragleave', rowSelector, function () {
        $(this).removeClass('fc-drop-before fc-drop-after');
    });

    $container.on('drop', rowSelector, function (e) {
        e.preventDefault();
        e.stopPropagation();
        var $target = $(this);
        var after   = $target.hasClass('fc-drop-after');
        $target.removeClass('fc-drop-before fc-drop-after');
        if (!$dragging || this === $dragging.get(0)) return;
        after ? $target.after($dragging) : $target.before($dragging);
        renumberNames();
        if (typeof onReorder === 'function') onReorder($container);
    });

    // 拖到列表末尾的空白处＝移到最后
    $container.on('dragover', function (e) {
        if ($dragging) { e.preventDefault(); e.originalEvent.dataTransfer.dropEffect = 'move'; }
    });
    $container.on('drop', function (e) {
        if (!$dragging) return;
        e.preventDefault();
        var $rows = $container.children(rowSelector);
        var $last = $rows.last();
        if ($last.length && $last.get(0) !== $dragging.get(0)) {
            $last.after($dragging);
            if (typeof onReorder === 'function') onReorder($container);
        }
    });
}

/**
 * jQuery-select 数据绑定
 * HTML格式如下：
 * ```
 * <select name="xxxxx" data-default="默认值" data-first="option text" data-values='{"value1":"text1","value2":"text2"}' title=""></select>
 * ```
 * 若存在`select[multiple="multiple"]`属性则`data-default`使用json格式存储
 * 
 * JS加载的界面，若是数据未渲染，就需要在JS数据渲染完成后执行数据绑定：
 * ```
 * ( function(){ fc.dataBind2Select(); } )();
 * ```
 * 
 */
fc.dataBind2Select = function(){
  if( jQuery('select[data-values]').length>0 ){
    jQuery('select[data-values]').each(function(){
      var data_default = jQuery(this).attr('data-default'),
        data_first = jQuery(this).attr('data-first'),
        data_values = jQuery(this).attr('data-values'),
        obj = jQuery(this),
        isMultiple = obj.prop('multiple');
      if( data_first ){
        obj.append('<option value="">'+data_first+'</option>');
      }
      if( data_values.length>0 ){
        if( (data_values.match(/^(\[|\{).+(\}|\])$/i)) ){
          data_values = data_values;
        }else{
          try{
            //data_values = atob(data_values); // 中文乱码
            data_values = php.base64_decode(data_values);
          }catch(e){
            console.log( e, data_values );
          }
        }
        data_values = JSON.parse(data_values);
        console.log(data_values);
        // [{value: '1', label: '选项1'}, {value: '2', label: '选项2'}]
        // {key:val}
        jQuery.each(data_values, function(k,v){
          if( typeof(v) == "object" && typeof(v.label) != "undefined" && typeof(v.value) != "undefined" ){
            // {value: '2', label: '选项2'}
            obj.append(`<option value="${v.value}">${v.label}</option>`);
          }else if( typeof(v) != "object" ){
            // {key:val}
            obj.append('<option value="'+k+'">'+v+'</option>');
          }
        });
        obj.removeAttr( 'data-values' );
      }
      if( isMultiple ){
        // 多选时候`data_default`为json格式，并且可能是base64编码后的json字符串
        if( (data_default.match(/^(\[|\{).+(\}|\])$/i)) ){
          //
        }else{
          try{
            data_default = atob(data_default);
          }catch(e){
            console.log( e, data_default );
          }
        }
        //console.log( data_default );
        data_default = data_default ? JSON.parse(data_default) : [];
        if( data_default && typeof(data_default) == "object" ){
          jQuery.each( data_default, (k,v)=>{
            obj.find('option[value="'+v+'"]').attr("selected",true);
          } );
        }
      }else{
        obj.find('option[value="'+data_default+'"]').attr("selected",true);
      }
    });
  }
}

/**
 * 表单请求以流式返回数据（带自动重试功能）
 * 
 * php后端：
 *    header("Content-Type: text/plain");
 * 
 * @param {*} id 表单ID
 * @param {*} callback 回调函数，当前请求执行结束后执行回调函数 callback(responseText, queryString)
 * @param {*} streamToElement 流式输出元素
 * @param {*} maxRetries 最大重试次数（默认3次）
 * @param {*} retryDelay 重试延迟时间（毫秒，默认1000ms）
 */
fc.streamForm = function(id, callback, streamToElement, maxRetries = 3, retryDelay = 1000) {
  var url = $(id).attr("action"),
      queryString = $(id).serialize(),
      responseText = '',
      method = $(id).attr('method') || 'POST',
      retryCount = 0;
  
  method = method.toUpperCase();
  $(streamToElement).show();
  
  if (streamToElement && document.querySelector(streamToElement)) {
      document.querySelector(streamToElement).innerHTML = '';
  }
  
  if (queryString && method === 'GET') {
      url += `${url.includes('?') ? '&' : '?'}${queryString}`;
  }
  
  console.log(url, queryString);
  
  // 显示初始状态
  appendToStream('开始向服务器发送请求...');
  
  // 发送请求函数
  function sendRequest() {
    responseText = '';
    var xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
    
    xhr.onreadystatechange = function() {
        if (xhr.readyState === 3) { // 处理中
            var newText = php.htmlspecialchars(xhr.responseText);
            appendToStream(newText);
            responseText += xhr.responseText;
        }
        else if (xhr.readyState === 4) { // 处理完成
            appendToStream(`\nhttp status: ${xhr.status}, closed.`);
            if (xhr.status === 200) {
                if (typeof callback == "function") callback(responseText, queryString);
            } else {
                handleError(xhr.status);
            }
        }
    };
    
    xhr.onerror = function() {
        handleError('network error');
    };
    
    xhr.send(method === 'POST' ? queryString : null);
  }
  
  // 错误处理函数
  function handleError(error) {
    // 处理4xx错误不重试
    if (typeof error === 'number' && error >= 400 && error < 500) {
      appendToStream(`\n客户端错误 (${error})，不再重试`);
      callback(responseText, queryString, new Error(`Client error: ${error}`));
      return;
    }
    retryCount++;
    
    if (retryCount <= maxRetries) {
        appendToStream(`\n请求失败 (${error})，第 ${retryCount} 次重试...`);
        setTimeout(sendRequest, retryDelay);
    } else {
        appendToStream(`\n请求失败 (${error})，已达到最大重试次数 (${maxRetries})`);
        if (typeof callback == "function") callback(null, queryString, new Error(`Request failed after ${maxRetries} retries`));
    }
  }
  
  // 辅助函数：向流元素追加内容
  function appendToStream(text) {
      if (streamToElement && document.querySelector(streamToElement)) {
          document.querySelector(streamToElement).innerHTML += text;
      }
  }
  
  // 初始发送请求
  sendRequest();
}

/**
 * 使用SSE发送表单数据
 * 仅支持GET类型通讯，表单发送的数据不能过多
 * 
 * @param {*} id 
 * @param {*} callback 
 * @param {*} waitClose 
 */
fc.eventForm = function ( id, toElement, waitClose, callback ){
	var url = $(id).attr("action") + '?' + $(id).serialize();
	fc.eventSourceTo( url, toElement, waitClose, callback );
}

/**
 * 使用SSE读取数据到指定元素
 * 
 * php需要发送特定header：
 *    header("Content-Type: text/event-stream");
 *    header("Cache-Control: no-cache");
 *    header("X-Accel-Buffering: no");
 * 
 * @param {string} url                  数据源地址
 * @param {string} toElement            数据输出到的元素选择器，注意：元素必须是`<pre>`或`<textarea>`标签
 * @param {number|boolean} waitClose    等待关闭时间，单位秒，若为`false`表示不等待
 * @param {function} callback           数据传输结束后的回调函数
 * 
 * @returns 
 */
fc.eventSourceTo = async function( url, toElement, waitClose, callback ){
  var isClose = false;
  const evtSource = new EventSource( url );

  evtSource.onmessage = function (event) {
    console.log("收到数据：", event.data);
    document.querySelector(toElement).innerHTML += event.data;
  };

  // 监听自定义的 "end" 事件
  evtSource.addEventListener("end", function (event) {
    console.log("数据传输结束");
    isClose = true;
    evtSource.close(); // 客户端关闭连接
    if( typeof(callback) == "function" ) callback();
  });

  // 监听服务端关闭链接事件
  // php >>> echo "event: end\ndata: done\n\n"; ob_flush(); flush();
  evtSource.onerror = function () {
    if (evtSource.readyState === EventSource.CLOSED) {
        console.log("连接已关闭");
        isClose = true;
        if( typeof(callback) == "function" ) callback();
    }
  };

  if( waitClose ) {
    waitClose = typeof( waitClose ) == "number" ? waitClose * 1000 : 1000 * 60 * 15;
    await fc.wait( function(){ return isClose; }, waitClose, 1000 );
  }

  return isClose;
};

/**
 * 检测字符串是否base64编码
 * @param {string} str 
 * @returns 
 */
fc.isBase64 = function isBase64(str) {
  const regex = /^[A-Za-z0-9+/=]{4,}([A-Za-z0-9+/=]{4})*(?:==|=$)?$/;
  return regex.test(str);
};

/**
 * 判断字符串是否是JSON
 * 采用字符串首尾各一个字符判断
 * 
 */
fc.isJSON = function( str ){
  if( typeof(str) == "object" ) return true;
  str = String(str).trim();
  return (/^\{[\s\S]*\}$/.test(str) || /^\[[\s\S]*\]$/.test(str));
}

/**
 * 判断字符串是否包含 HTML 标签
 * @param {string} str
 * @returns {boolean}
 */
fc.isHtml = function (str) {
  if (typeof str !== 'string') {
    return false;
  }
  // 常用 HTML 标签列表，用 | 分隔
  const tags = 'html|head|body|div|p|span|h1|h2|h3|h4|h5|h6|ul|ol|li|a|img|table|thead|tbody|tr|td|th|br|hr|strong|em|b|i|u';
  // 构建正则
  const regex = new RegExp(`<(${tags})\\b[^>]*>`, 'i');
  return regex.test(str);
}

fc.call_user_func_array = function (fn, args) {
  return fn.apply(null, args);
};

/**
 * 对二维对象按子属性排序
 * @param {Object} obj - 要排序的对象
 * @param {string} key - 排序依据的子属性
 * @param {string} order - 排序顺序，'asc' 表示升序，'desc' 表示降序
 * @returns {Object} - 排序后的对象
 */
fc.array_sort = function (obj, key, order = 'asc') {
  // 将对象转换为键值对数组
  const entries = Object.entries(obj);

  // 对数组进行排序
  entries.sort( (a, b) => {
      const valueA = a[1][key]; // 获取子属性值
      const valueB = b[1][key]; // 获取子属性值

      if (order === 'asc') {
          return valueA - valueB; // 升序
      } else {
        return valueB - valueA; // 降序
      }
  } );

  // 将排序后的数组转换回对象
  const sortedObj = {};
  for (const [k, v] of entries) {
      sortedObj[k] = v;
  }

  return sortedObj;
}

/**
 * 元素出现横向滚动条时候自动根据鼠标横向滚动
 * 
 * @param {string}  selector      样式选择器名称，例如： `.table-responsive`
 * @param {*}       lrWitch      左右区域占比，范围`0~0.5`
 * @returns 
 */
fc.enableAutoScrollX = function (selector, lrWitch) {
  const container = document.querySelector(selector);
  lrWitch = lrWitch || 0.33;  // 左右空白区域所占宽度比例`33%`
  if( lrWitch > 0.5 ) lrWitch = 0.5;
  
  if (!container) {
      //console.error(`Element with selector "${selector}" not found.`);
      return;
  }

  // 处理内部下拉框覆盖问题
  if( container.querySelector( '.btn' ) ){
    for( const [k1, v1] of Object.entries( container.querySelectorAll( '.btn' ) ) ){
      v1.addEventListener('click', function() {
        // 延时检查滚动条是否出现，确保下拉框展开后进行检查
        setTimeout( function () {
          // 判断是否出现垂直滚动条
          if (container.scrollHeight > container.clientHeight) {
            // 设置高度为 scrollHeight，确保能看到全部内容
            container.style.height = container.scrollHeight + 'px';
          }
        }, 100 );
      });
    }
  }
  
  // 创建左右侧指示区域
  const leftIndicator = document.createElement('div');
  const rightIndicator = document.createElement('div');
  leftIndicator.className = 'scroll-indicator left-indicator';
  rightIndicator.className = 'scroll-indicator right-indicator';

  // 添加样式
  const style = document.createElement('style');
  style.textContent = `
      .scroll-indicator {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 33%;
          pointer-events: none; /* 防止遮挡鼠标事件 */
          z-index: 1;
      }
      .left-indicator {
          left: 0;
          background: linear-gradient(to right, rgba(0, 0, 0, 0.03), transparent);
      }
      .right-indicator {
          right: 0;
          background: linear-gradient(to left, rgba(0, 0, 0, 0.03), transparent);
      }
  `;
  document.head.appendChild(style);

  container.appendChild(leftIndicator);
  container.appendChild(rightIndicator);

  function handleScroll(event) {
      const containerWidth = container.offsetWidth;
      const containerScrollWidth = container.scrollWidth;
      const containerScrollLeft = container.scrollLeft;
      const mouseX = event.clientX - container.getBoundingClientRect().left;
      
      if (mouseX < containerWidth * lrWitch) {
          // 鼠标在左侧33%
          container.scrollLeft = Math.max(0, containerScrollLeft - 10);
      } else if ( mouseX > containerWidth * (1-lrWitch) ) {
          // 鼠标在右侧33%
          container.scrollLeft = Math.min(containerScrollWidth - containerWidth, containerScrollLeft + 10);
      }
  }

  container.addEventListener('mousemove', handleScroll);
}

/**
 * ajv对json schema验证
 * 
 * @param string  textContent       需要验证的JSON字符串内容
 * @param object  editor            Ace编辑器实例，仅用于兼容`data-ace-change`事件函数
 * @param object  editorContainer   编辑器容器元素
 */
fc.jsonSchemaCheck = function( textContent, editor, editorContainer ){
  //console.log( textContent, editor, editorContainer );
  if ( !textContent ) return;
  // 需要引入 ajv 库
  if (typeof window.ajv !== "function") {
    console.error("Ajv library not found. Please include ajv.js.");
    return;
  }
  const Ajv = new ajv();
  let data = textContent || '{}';
  let schema;
  let valid = false;
  let errorContainer;
  // 使用 editorContainer 的属性列表（如 id, class, name, data-*）拼接成 JSON 字符串作为唯一标识
  let attrObj = {};
  if (editorContainer && editorContainer.attributes) {
    if( editorContainer.id ){
      attrObj.id = editorContainer.id;
    }else{
      for (let attr of editorContainer.attributes) {
        attrObj[attr.name] = attr.value;
      }
    }
  }
  let errorId = '_ajv_error_' + php.md5(JSON.stringify(attrObj));
  if( $('#' + errorId).length == 0 ){
    $('<div class="alert" id="' + errorId + '"></div>').insertAfter(editorContainer);
  }
  errorContainer = $('#' + errorId);
  try {
    schema = JSON.parse(data);
    Ajv.compile(schema); // 返回值为一个函数，用于检测数据是否符合schema格式
    valid = true;
  } catch (e) {
    errorContainer.html(e.message);
    valid = false;
  }
  if (valid) {
    errorContainer.remove();
  }
}

/**
 * 页面跳转
 * @param {*} url   页面URL
 */
fc.gotoPage = function(url){
  if( url ){
    if( keydowns.ctrl ){
        window.open(url, '_blank');
    } else { 
        location.href = url;
    }
  }
}

/**
 * 对json对象推测schema
 * @param {*} data 
 * @param {*} options 
 * @returns 
 */
fc.jsonSchemaInfer = function (data, options = {}) {
  // 若data是字符串，尝试解析为JSON对象
  if (typeof data === 'string') {
    // 若data里面存在Markdown格式的JSON，就提取出来
    const dataJson = data.match(/```(json)?\s*([\s\S]*?)\s*```/);
    if (dataJson) data = dataJson[2].trim();
    try {
      data = JSON.parse(data);
    } catch (e) {
      console.error("Failed to parse JSON:", e);
    }
  }
  const defaultOptions = {
    detectEnums: false,         // 默认不生成 enum
    enumThreshold: 10,
    detectFormats: true        // 识别字符串中的日期格式
  };
  const config = { ...defaultOptions, ...options };

  function getType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object' && value instanceof Date) return 'string';
    return typeof value;
  }

  function isISODateString(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z?$/.test(value);
  }

  function mergeSchemas(schemas) {
    const strSchemas = schemas.map(s => JSON.stringify(s));
    const uniqueSchemas = [...new Set(strSchemas)].map(s => JSON.parse(s));
    if (uniqueSchemas.length === 1) return uniqueSchemas[0];
    return { anyOf: uniqueSchemas };
  }

  function inferArraySchema(arr) {
    const itemSchemas = arr.map(inferSchema).filter(Boolean);
    if (itemSchemas.length === 0) {
      return { type: 'array', items: {} };
    }
    return {
      type: 'array',
      items: mergeSchemas(itemSchemas)
    };
  }

  function inferObjectSchema(objArr) {
    const properties = {};
    const requiredFields = new Set();

    if (objArr.length === 1) {
      // 单条对象：逐字段直接推断
      const obj = objArr[0];
      for (const key in obj) {
        const value = obj[key];
        const schema = inferSchema(value);
        if (schema) properties[key] = schema;
        requiredFields.add(key);
      }
    } else {
      // 多条对象：合并同字段值数组后再推断
      const merged = {};
      const total = objArr.length;

      for (const obj of objArr) {
        for (const key in obj) {
          merged[key] = merged[key] || [];
          merged[key].push(obj[key]);
        }
      }

      for (const key in merged) {
        const values = merged[key];
        const schema = inferSchema(values);
        if (schema) properties[key] = schema;

        // 如果每个对象都包含这个 key，才标记为 required
        if (values.length === total && !values.includes(undefined)) {
          requiredFields.add(key);
        }
      }
    }

    return {
      type: 'object',
      properties,
      required: [...requiredFields]
    };
  }

  function inferSchema(value) {
    // 特殊情况：value 是合并字段值形成的数组（非 JSON 数组）
    if (Array.isArray(value) && value.length > 0 &&
      value.every(v => getType(v) !== 'array' && getType(v) !== 'object')) {
      const uniqueTypes = [...new Set(value.map(v => getType(v)))];
      if (uniqueTypes.length === 1) {
        const itemSchema = inferSchema(value[0]);
        if (config.detectEnums && value.length <= config.enumThreshold) {
          itemSchema.enum = [...new Set(value)];
        }
        return itemSchema;
      } else {
        return {
          anyOf: uniqueTypes.map(t => inferSchema(value.find(v => getType(v) === t)))
        };
      }
    }

    const type = getType(value);

    if (type === 'array') {
      return inferArraySchema(value);
    }

    if (type === 'object') {
      if (Object.keys(value).length > 0) {
        return inferObjectSchema([value]);
      }
      return { type: 'object', properties: {} };
    }

    if (type === 'string') {
      const schema = { type: 'string' };
      if (config.detectFormats && isISODateString(value)) {
        schema.format = 'date-time';
      }
      return schema;
    }

    if (type === 'number') {
      return { type: Number.isInteger(value) ? 'integer' : 'number' };
    }

    if (type === 'boolean') {
      return { type: 'boolean' };
    }

    if (type === 'null') {
      return { type: 'null' };
    }

    return { type };
  }

  // 如果是对象数组，尝试批量合并字段类型（用于 enum 推断）
  if (Array.isArray(data) && data.every(d => typeof d === 'object' && !Array.isArray(d))) {
    const objSchema = inferObjectSchema(data);
    if (config.detectEnums) {
      // 添加 enum 提取（对某些字段值重复）
      for (const key in objSchema.properties) {
        const values = data.map(d => d[key]).filter(v => v !== undefined);
        const unique = [...new Set(values)];
        if (unique.length > 1 && unique.length <= config.enumThreshold) {
          objSchema.properties[key].enum = unique;
        }
      }
    }
    return {
      type: 'array',
      items: objSchema
    };
  }

  return inferSchema(data);
}


/**
 * ace编辑器初始化
 * 
 * 基于页面中的`data-ace-mode`属性值作为表单名称，初始化ace编辑器
 * 调用示例：
 *      <textarea name="form[prompt]" data-ace-mode="text" data-ace-preview="1" data-ace-change="事件函数名" data-ace-keydown="快捷键回调函数名" style="line-height:30px; min-height: 520px;">默认内容...</textarea>
 * 
 * 快捷键回调函数示例：
 *    function handleKeydown(e, editor) {
 *      return false; // 回调函数返回`false`就会自动阻止默认行为
 *      // e 是原始键盘事件对象，包含 ctrlKey, shiftKey, altKey, metaKey, keyCode 等属性
 *      // editor 是 Ace 编辑器实例
 *      if (e.ctrlKey && e.keyCode === 13) { // Ctrl+Enter
 *        e.preventDefault();
 *        e.stopPropagation();
 *        // 处理自定义逻辑
 *        console.log('Ctrl+Enter pressed');
 *        return false; // 阻止默认行为
 *      }
 *    }
 */
fc.ace_editor = function (){
  window.aceEditors = window.aceEditors || [];
  [ ...document.querySelectorAll( '[data-ace-mode]' ) ].map( function( editorContainer, editorContainerIndex ){
    // 已初始化过就跳过。标记打在元素自己身上——早先是拿「本次查询结果里的下标」去查
    // [data-ace-index]，页面上一旦动态插入新的编辑器（模板自定义参数的 htmlEditor 就是
    // 这么来的），查询结果顺序一变下标就对不上：新元素被当成已初始化跳过，排在它后面的
    // 旧元素反而被重复初始化，同一个 textarea 挂上两个 ACE 容器。
    if( editorContainer.dataset.aceInited ){
      return;
    }
    editorContainer.dataset.aceInited = '1';
    editorContainerIndex = window.aceEditors.length;   // 全局递增，保证 data-ace-index 唯一
    editorContainer.style.display = 'none'; // 隐藏原始文本编辑器
    const mode = editorContainer.getAttribute('data-ace-mode') || 'text';
    const change = editorContainer.getAttribute('data-ace-change') || null;
    const keydownCallback = editorContainer.getAttribute('data-ace-keydown') || null;
    const preview = editorContainer.getAttribute('data-ace-preview');
    const aceContainer = document.createElement('div');
    const style = editorContainer.getAttribute('style') || '';
    aceContainer.setAttribute( 'style', style );
    // 若没有设置`line-height`样式，就设置默认行高30px
    if( !aceContainer.style.lineHeight ){
      aceContainer.style.lineHeight = '30px';
    }
    // 若没有定义高度相关的样式，就尝试使用`rows`属性来设置高度
    console.log( style, style.replace(/line-height/g, '').match(/height|min-height/) );
    if( !style.replace(/line-height/g, '').match(/height|min-height/) ){
      const rows = editorContainer.getAttribute('rows') || 50;
      let lineHeight = parseInt( aceContainer.style.lineHeight );
      lineHeight = lineHeight > 10 ? lineHeight : 30;
      aceContainer.style.minHeight = ( parseInt(rows) * lineHeight ) + 'px';
      console.log( '设置高度：', aceContainer.style.minHeight );
    }
    aceContainer.setAttribute( 'data-ace-index', editorContainerIndex );
    aceContainer.style.display = 'block';
    editorContainer.parentNode.insertBefore( aceContainer, editorContainer.nextSibling );
    const editor = ace.edit( aceContainer );
    window.aceEditors.push({
      id: editorContainer.getAttribute('id'),
      name: editorContainer.getAttribute('name'),
      index: editorContainerIndex,
      editor: editor
    });
    editor.setTheme("ace/theme/twilight");
    editor.getSession().setMode(`ace/mode/${mode}`);
    editor.setValue( editorContainer.textContent );
    editor.setOption("wrap", "free");
    editor.setFontSize(16);
    
    // 监听键盘事件
    if (keydownCallback) {
      editor.commands.addCommand({
        name: 'customKeyboardHandler',
        bindKey: {win: null, mac: null}, // 不绑定特定快捷键，监听所有按键
        exec: function(editor) {},
        readOnly: false
      });
      
      editor.keyBinding.addKeyboardHandler({
        handleKeyboard: function(data, hash, keyString, keyCode, event) {
          if (typeof window[keydownCallback] === 'function') {
            const result = window[keydownCallback](event, editor, editorContainer);
            // 如果回调返回 false，阻止默认行为
            if (result === false) {
              event.preventDefault();
              event.stopPropagation();
              return {command: "null", passEvent: false};
            }
          }
          return false; // 让其他处理器继续处理
        }
      });
    }
    
    // 将编辑器内容同步到文本域
    editor.getSession().on('change', function(e) {
      editorContainer.textContent = editor.getValue();
      // 支持对象路径调用（如 fc.jsonSchemaCheck）
      let changeFn = null;
      if (change && typeof change === "string") {
        if (typeof window[change] === "function") {
          changeFn = window[change];
        } else if (change.indexOf('.') > 0) {
          // 支持 fc.jsonSchemaCheck 这种写法
          let parts = change.split('.');
          let fn = window;
          for (let i = 0; i < parts.length; i++) {
            fn = fn?.[parts[i]];
            if (!fn) break;
          }
          if (typeof fn === "function") changeFn = fn;
        }
      }
      //console.log( change, typeof changeFn, editorContainer.textContent, editor, editorContainer );
      if( changeFn ){
        changeFn( editorContainer.textContent, editor, editorContainer );
      }
    });
    // 若存在预览属性，则在编辑器顶部增加一行工具栏：左侧预留扩展位，右侧为【源码/预览】切换
    if( preview ){
      // ===== 顶部工具栏 =====
      const toolbar = document.createElement('div');
      toolbar.className = 'ace-toolbar';
      toolbar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 8px;background:#2b2b2b;border-bottom:1px solid rgba(255,255,255,.12);';

      // 左侧扩展区（后续可往这里追加按钮）
      const toolbarLeft = document.createElement('div');
      toolbarLeft.className = 'ace-toolbar-left';
      toolbarLeft.style.cssText = 'display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;';

      // 右侧功能区
      const toolbarRight = document.createElement('div');
      toolbarRight.className = 'ace-toolbar-right';
      toolbarRight.style.cssText = 'display:flex;align-items:center;gap:6px;flex:0 0 auto;';

      // ===== 预览 iframe（先创建，供切换按钮引用） =====
      const iframePreview = document.createElement('iframe');
      iframePreview.style.cssText = 'display:none;width:100%;border:none;max-height:500px;background-color: rgba(255,255,255,0.3); background-image: linear-gradient(#f5f3f3 1px, transparent 1px), linear-gradient(90deg, #f5f3f3 1px, transparent 1px); background-size: 20px 20px;';
      iframePreview.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      const syncIframeHeight = () => {
        try {
          const doc = iframePreview.contentDocument || iframePreview.contentWindow?.document;
          if (!doc) return;
          const body = doc.body;
          const docEl = doc.documentElement;
          const contentHeight = Math.max(
            body?.scrollHeight || 0,
            body?.offsetHeight || 0,
            docEl?.scrollHeight || 0,
            docEl?.offsetHeight || 0
          );
          if (contentHeight) {
            const targetHeight = Math.min(contentHeight, 500);
            iframePreview.style.height = `${targetHeight}px`;
            iframePreview.style.minHeight = `${targetHeight}px`;
          }
        } catch (error) {
          console.error(error);
        }
      };
      iframePreview.addEventListener('load', syncIframeHeight);
      editor.getSession().on('change', () => {
        if (iframePreview.style.display === 'block') {
          setTimeout(syncIframeHeight, 0);
        }
      });

      // ===== 源码/预览 切换按钮组 =====
      const switchGroup = document.createElement('div');
      switchGroup.className = 'btn-group btn-group-sm';
      switchGroup.setAttribute('role', 'group');

      const sourceBtn = document.createElement('button');
      sourceBtn.type = 'button';
      sourceBtn.className = 'btn btn-outline-light active';
      sourceBtn.title = 'Source';
      sourceBtn.innerHTML = '<span style="font-family:monospace;">&lt;/&gt;</span>';

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn btn-outline-light';
      previewBtn.title = 'Preview';
      previewBtn.innerHTML = '<i class="fas fa-eye" aria-hidden="true"></i>';

      const showSource = function(){
        aceContainer.style.display = 'block';
        iframePreview.style.display = 'none';
        sourceBtn.classList.add('active');
        previewBtn.classList.remove('active');
        try { editor.resize(); } catch(e){}
      };
      const showPreview = function(){
        iframePreview.srcdoc = editor.getValue(); // 更新预览内容
        aceContainer.style.display = 'none';
        iframePreview.style.display = 'block';
        previewBtn.classList.add('active');
        sourceBtn.classList.remove('active');
        setTimeout(syncIframeHeight, 0);
      };
      sourceBtn.addEventListener('click', function(e){ e.preventDefault(); showSource(); });
      previewBtn.addEventListener('click', function(e){ e.preventDefault(); showPreview(); });

      switchGroup.appendChild(sourceBtn);
      switchGroup.appendChild(previewBtn);
      toolbarRight.appendChild(switchGroup);
      toolbar.appendChild(toolbarLeft);
      toolbar.appendChild(toolbarRight);

      // 工具栏插到编辑器上方，预览 iframe 插到编辑器下方
      aceContainer.parentNode.insertBefore(toolbar, aceContainer);
      aceContainer.parentNode.insertBefore(iframePreview, aceContainer.nextSibling);
    }
    setTimeout(() => {
        $(aceContainer).css( { "padding-bottom":"1.6em" } );
        $(aceContainer).find( ".ace_gutter, .ace_content" ).css( { "margin-top": "0px", "margin-bottom": "0px" } );
        $(aceContainer).resizable({
            handles: 's', // all = n,e,s,w,ne,nw,se,sw
            minHeight: 100, // 最小高度
            minWidth: 100,   // 最小宽度
            resize: function(event, ui) {
              // 当调整大小时触发
              editor.resize(); // 通知 Ace 编辑器更新大小
            } 
        });
        $(aceContainer).find( ".ui-resizable-s" ).attr( "title", "拖动以调整大小" ).css({
          "border-bottom-width": "20px",
          "border-bottom-style": "solid",
          "border-bottom-color": "rgba(200, 200, 200, 0.4)"
        });
    }, 1000);
  } );
}

/**
 * tinymce编辑器初始化
 * 调用示例：
 *    <textarea name="form[content]" data-tinymce-mode data-tinymce-height="500" data-tinymce-change="事件函数名" data-tinymce-plugins="code link image lists" data-tinymce-keydown="快捷键回调函数名" data-tinymce-raw-html data-tinymce-file-upload>默认内容...</textarea>
 *
 * data-tinymce-raw-html：按原始 HTML 保留 style / script / iframe，只给「作者确实要写代码」的场景用
 * （目前只有单页面的富文本标签）。不写这个属性的编辑器，清理行为与从前完全一致。
 *
 * data-tinymce-no-video：工具栏不出「插入视频」按钮。默认每个编辑器都带这个按钮（点开媒体库选视频，
 * 插入 <video>），工单 / 聊天 / 配置项说明这类不是「站点内容」的编辑器要写上它。
 *
 * data-tinymce-file-upload：允许粘贴非图片文件；文件上传到媒体库后插入文件名下载链接。
 * 
 * 快捷键回调函数示例：
 *    function handleKeydown(e, editor) {
 *      // e 是原始键盘事件对象，包含 ctrlKey, shiftKey, altKey, keyCode 等属性
 *      // editor 是 TinyMCE 编辑器实例
 *      if (e.ctrlKey && e.keyCode === 13) { // Ctrl+Enter
 *        e.preventDefault();
 *        e.stopPropagation();
 *        // 处理自定义逻辑
 *        console.log('Ctrl+Enter pressed');
 *        return false; // 阻止默认行为
 *      }
 *    }
 */
/**
 * 将编辑器内的 blob:/data: 图片上传到站点媒体库并替换为媒体库文件路径（相对 /uploads/...）。
 * 处理 TinyMCE blobcache 未跟踪的图片（如从在线文档/表格粘贴进来的 blob: 图片），
 * automatic_uploads / uploadImages() 无法覆盖这些场景。
 * 上传失败的图片保持原样，不删除。返回 Promise，全部处理完毕后 resolve。
 */
fc.tinymceConvertInlineImages = function(editor){
  try{
    if(!editor || !editor.getBody) return Promise.resolve();
    var imgs = editor.getBody().querySelectorAll('img[src^="blob:"], img[src^="data:"]');
    if(!imgs.length) return Promise.resolve();
    var tasks = Array.prototype.map.call(imgs, function(img){
      var src = img.getAttribute('src');
      return fetch(src).then(function(r){ return r.blob(); }).then(function(blob){
        var ext = (blob.type && blob.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '');
        var fd = new FormData();
        fd.append('file', blob, 'paste.' + (ext || 'png'));
        return fetch('/admin/media/do_upload', { method:'POST', body:fd, credentials:'same-origin' })
          .then(function(r){ return r.json(); })
          .then(function(res){
            if(res && res.status === 'yes' && res.data && res.data.url){
              // 替换为媒体库相对路径，服务端保存时会 _absolutize_html 补全为完整站点地址
              if(editor.dom && editor.dom.setAttrib){
                editor.dom.setAttrib(img, 'src', res.data.url);
                editor.dom.setAttrib(img, 'data-mce-src', res.data.url);
              } else {
                img.setAttribute('src', res.data.url);
                img.removeAttribute('data-mce-src');
              }
            }
          });
      }).catch(function(){ /* 失败保留原图，不中断其它任务 */ });
    });
    return Promise.all(tasks);
  }catch(e){ return Promise.resolve(); }
};

/**
 * 规范化编辑器内的 <table>：为缺失 table / table-bordered 的表格补上 bootstrap 表格样式类。
 */
fc.tinymceNormalizeTables = function(editor){
  try{
    if(!editor || !editor.getBody) return;
    var tables = editor.getBody().querySelectorAll('table');
    Array.prototype.forEach.call(tables, function(tb){
      if(!tb.classList.contains('table')) tb.classList.add('table');
      if(!tb.classList.contains('table-bordered')) tb.classList.add('table-bordered');
    });
  }catch(e){}
};

/**
 * 等待当前页 TinyMCE 的粘贴附件上传，再执行 blob/base64 图片转换和内置 uploadImages。
 * 供表单提交前调用，确保附件和图片都已换成媒体库地址。
 */
fc.tinymceFlushImages = function(){
  if(!window.tinymce || !tinymce.get || !tinymce.get().length) return Promise.resolve();
  return Promise.all(tinymce.get().map(function(ed){
    fc.tinymceNormalizeTables(ed);
    var filesReady = (typeof ed.waitForFileUploads === 'function') ? ed.waitForFileUploads() : Promise.resolve();
    return Promise.resolve(filesReady).then(function(){
      return fc.tinymceConvertInlineImages(ed);
    }).then(function(){
      try{ return ed.uploadImages(); }catch(e){ return null; }
    });
  }));
};

/**
 * 把插入点从 TinyMCE 的「特殊元素」里挪到能安全插入的位置。
 *
 * 为什么需要：TinyMCE 拿插入点所在节点当解析器的 context，命中特殊元素时 parse 会把待插入内容
 * 包成 `<style>内容</style>` 再交给 DOMParser，然后取 body.firstChild——而 DOMParser 会把这样
 * 一段整个丢掉，firstChild 是 null，紧接着在 null 上读 querySelectorAll 抛异常（8.3.2 实测）。
 *
 * 两种会踩到的情形：
 *   一、插入点已经在特殊元素里；
 *   二、插入点还停在 body 上。编辑器没聚焦时就是 BODY@0，而 TinyMCE 拿它当 context 时会顺着
 *       firstChild 一路往下钻，正文以 <style> / <script> 开头时就钻进了特殊元素。用户切到富文本
 *       标签后不点正文、直接用工具栏插入，走的正是这条。这一种只在下钻真会撞上特殊元素时才动手，
 *       否则保持 TinyMCE 自己选的落点。
 *
 * 落点优先选「第一个祖先链上没有特殊元素的文本节点」：既离开危险区，又贴近正文开头，不像折到
 * 正文末尾那样会在 protected 的 script 前后多补一个 &nbsp;。整篇一个文本节点都没有时（「一段 CSS
 * 加一个地图 iframe」就是这样，实测 TinyMCE 会把裸 iframe 包进 <p>），退一步找第一个安全的块级
 * 元素——那个 <p> 本身就是合法落点。两级都找不到才放弃。
 * 这些元素只可能出现在 data-tinymce-raw-html 的编辑器里；插入点本来就在正常位置时这里什么都不做，
 * 所以对普通编辑器是彻底的空操作。
 */
fc.tinymceParkCaret = function( editor ){
  try{
    const body = editor.getBody();
    if( !body || !body.firstChild ) return;
    // 与 schema.getSpecialElements() 对齐；iframe 也在其中（正文里嵌地图/视频很常见）
    const SPECIAL = /^(SCRIPT|STYLE|TEXTAREA|TITLE|NOSCRIPT|IFRAME|NOFRAMES|NOEMBED|XMP|PLAINTEXT)$/;
    const sel   = editor.selection;
    // 选区没折叠时一律不插手：TinyMCE 会先把选中内容删掉再取插入点，此刻看到的位置是删除前的、
    // 已经过时，照它挪只会白白把用户的选区高亮清掉（全选后插入就会撞上）。
    if( !sel.isCollapsed() ) return;
    const node  = sel.getNode();
    const rng   = sel.getRng();
    const start = rng ? rng.startContainer : null;

    let need = !!( node && SPECIAL.test( node.nodeName ) )
            || !!( start && start.nodeType === 1 && SPECIAL.test( start.nodeName ) );

    if( !need && ( !start || start === body || node === body ) ){
      let n = body;
      while( n && n.nodeType === 1 ){
        if( n !== body && SPECIAL.test( n.nodeName ) ){ need = true; break; }
        n = n.firstChild;
      }
    }
    if( !need ) return;

    // 祖先链上有没有特殊元素
    const safe = function( el ){
      let p = el;
      while( p && p !== body ){
        if( SPECIAL.test( p.nodeName ) ) return false;
        p = p.parentNode;
      }
      return true;
    };

    // 首选：文本节点，落在文字里最贴近用户的预期
    const walker = editor.getDoc().createTreeWalker( body, 4 /* NodeFilter.SHOW_TEXT */, null );
    let t;
    while( ( t = walker.nextNode() ) ){
      if( safe( t.parentNode ) ){ sel.setCursorLocation( t, 0 ); return; }
    }

    // 退一步：第一个安全的块级元素。整篇没有文本节点时（纯 CSS + iframe）只剩这条路，
    // 缺了它光标会一直卡在 body 上，插入必抛异常——等于整个编辑器不能用。
    const els = body.querySelectorAll( '*' );
    for( let i = 0; i < els.length; i++ ){
      const el = els[ i ];
      if( SPECIAL.test( el.nodeName ) || !safe( el ) || !editor.dom.isBlock( el ) ) continue;
      sel.setCursorLocation( el, 0 );
      return;
    }
    // 两级都落空（整篇只有 script / style，没有任何容器），保持原样——这种内容也确实没地方可插。
  }catch(e){}
};

fc.tinymce_editor = function(){
  window.tinymceEditors = window.tinymceEditors || {};
  [ ...document.querySelectorAll( '[data-tinymce-mode]' ) ].map( function( editorContainer, editorContainerIndex ){
    // 同 ACE：标记查元素自己，别拿查询下标当身份（原因见 fc.ace_editor 里的说明）
    if( editorContainer.hasAttribute('data-tinymce-index') ){
      return;
    }
    editorContainerIndex = Object.keys( window.tinymceEditors ).length;
    editorContainer.setAttribute( 'data-tinymce-index', editorContainerIndex );
    const change = editorContainer.getAttribute('data-tinymce-change') || null;
    const keydownCallback = editorContainer.getAttribute('data-tinymce-keydown') || null;
    // 单页面这类「作者要自己写 JS/CSS/iframe」的场景，加 data-tinymce-raw-html 才放行这三类标签；
    // 不加的编辑器（文章 / 商品 / 工单 / 聊天）清理行为一个字不变。
    // 实测 TinyMCE 8.3.2，下面四条缺一不可，升级 TinyMCE 后必须重测：
    //   extended_valid_elements —— 放行 script / iframe，任意父元素下都生效
    //   valid_children         —— style 必须列在这里，且父元素只能写实名：试过 `+*[style]` 这种
    //                             通配父元素，8 个容器一个都没保住，是静默丢弃
    //   sandbox_iframes: false —— 否则 TinyMCE 会给 iframe 补 sandbox=""，嵌入的地图 / 视频直接失效
    //   protect                —— JS 正文里出现 `<b>` `</div>` 这类串时，分词器会把整个 script 吞掉
    //                             （`1 < 2` 这种 `<` 后跟空格的没事，`"<b>x"` 这种就没了），
    //                             只有 protect 挡得住：它在 BeforeSetContent 把匹配段包成
    //                             <!--mce:protected ...-->，解析器再还原成 raw 文本节点，逐字节穿过编辑器。
    //                             8.3.2 里它仍在册（tinymce.min.js 里 t("protect",{processor:"array"})），
    //                             但已从官方文档移除，升级后要重测；正则必须带 g，
    //                             否则只有第一个 script 受保护，实测第二个会被吃掉。
    const rawHtml = editorContainer.hasAttribute('data-tinymce-raw-html');
    const noVideo = editorContainer.hasAttribute('data-tinymce-no-video');
    const filePasteUpload = editorContainer.hasAttribute('data-tinymce-file-upload');
    tinymce.init({
      license_key: 'gpl',
      target: editorContainer,
      ...( rawHtml ? {
        extended_valid_elements: 'script[type|src|async|defer|charset|id|class],style[type|media|id|class],iframe[*]',
        valid_children: '+body[script|style|iframe],+div[script|style|iframe],+section[script|style|iframe],+article[script|style|iframe],+main[script|style|iframe],+figure[script|style|iframe],+li[script|style|iframe],+td[script|style|iframe]',
        sandbox_iframes: false,
        protect: [/<script[\s\S]*?<\/script>/gi],
      } : {} ),
      menubar: false,
      height: editorContainer.getAttribute('data-tinymce-height') || 500,
      plugins: editorContainer.getAttribute('data-tinymce-plugins') || 'lists link image table code fullscreen',
      // forecolor / backcolor 是 TinyMCE 8 的核心按钮，不需要装插件（向运行中的实例查过
      // ui.registry 确认注册着；核心包里搜不到 backcolor 字面量是因为按钮名是拼出来的）
      toolbar: 'undo redo | blocks | bold italic underline | forecolor backcolor | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | link mediapicker' + ( noVideo ? '' : ' videopicker' ) + ' table | code fullscreen',
      relative_urls: false, // 不将URL转换为相对路径
      remove_script_host: false, // 不移除URL的协议和域名部分
      convert_urls: false, // 完全禁用URL转换
      automatic_uploads: true, // 粘贴/拖入的图片自动上传
      paste_data_images: true, // 允许粘贴图片（先以 blob 插入，随后由 images_upload_handler 上传替换）
      // 统一将编辑器内的 blob/base64 图片上传到站点媒体库，替换为媒体库文件路径，避免直接存储 blob/base64 数据
      images_upload_handler: function (blobInfo, progress) {
        return new Promise(function (resolve) {
          var blob = blobInfo.blob();
          // 上传失败时回退：保留原图的 base64 数据，绝不删除或留下失效的 blob: 链接，避免清空/破坏编辑器内容
          var keepOriginal = function () {
            try {
              resolve('data:' + (blob.type || 'image/png') + ';base64,' + blobInfo.base64());
            } catch (e) {
              resolve(blobInfo.blobUri ? blobInfo.blobUri() : '');
            }
          };
          // 确保文件名带扩展名（部分场景 filename 无后缀会被后端拒绝）
          var filename = blobInfo.filename() || 'image';
          if (!/\.[a-z0-9]+$/i.test(filename)) {
            var mimeExt = (blob.type && blob.type.split('/')[1]) || 'png';
            filename += '.' + mimeExt.replace(/[^a-z0-9]/gi, '');
          }
          var fd = new FormData();
          fd.append('file', blob, filename);
          var xhr = new XMLHttpRequest();
          xhr.open('POST', '/admin/media/do_upload');
          xhr.withCredentials = true;
          xhr.upload.onprogress = function (e) {
            if (e.lengthComputable && typeof progress === 'function') {
              progress(e.loaded / e.total * 100);
            }
          };
          xhr.onload = function () {
            if (xhr.status < 200 || xhr.status >= 300) { keepOriginal(); return; }
            var res;
            try { res = JSON.parse(xhr.responseText); } catch (err) { keepOriginal(); return; }
            if (!res || res.status !== 'yes' || !res.data || !res.data.url) { keepOriginal(); return; }
            resolve(res.data.url);
          };
          xhr.onerror = keepOriginal;
          xhr.send(fd);
        });
      },
      setup: function (editor) {
        // 初始化后将编辑器实例存储到全局对象中
        window.tinymceEditors[editorContainerIndex] = {
          name: editorContainer.getAttribute('name'),
          index: editorContainerIndex,
          editor: editor,
        };

        // 工单等显式开启的编辑器支持从系统剪贴板粘贴附件。图片继续交给
        // images_upload_handler，非图片文件则走同一个媒体库接口，由后端系统参数校验扩展名。
        if (filePasteUpload) {
          var pendingFileUploads = [];
          var pastedFileSequence = 0;

          editor.waitForFileUploads = function () {
            return Promise.all(pendingFileUploads.slice());
          };

          editor.on('paste', function (e) {
            var clipboard = e.clipboardData || (e.originalEvent && e.originalEvent.clipboardData);
            if (!clipboard) return;

            var files = clipboard.files ? Array.prototype.slice.call(clipboard.files) : [];
            if (!files.length && clipboard.items) {
              files = Array.prototype.slice.call(clipboard.items).map(function (item) {
                return item.kind === 'file' ? item.getAsFile() : null;
              }).filter(Boolean);
            }
            if (!files.length) return;

            var imageExtension = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)$/i;
            var attachments = files.filter(function (file) {
              return !(/^image\//i.test(file.type || '') || imageExtension.test(file.name || ''));
            });
            if (!attachments.length) return;

            // 纯附件粘贴时阻止浏览器再插入一份本地文件名；混有图片时保留图片默认处理。
            if (attachments.length === files.length) e.preventDefault();

            attachments.forEach(function (file) {
              var markerId = 'mce-file-upload-' + editorContainerIndex + '-' + Date.now() + '-' + (++pastedFileSequence);
              var marker = editor.getDoc().createElement('span');
              marker.id = markerId;
              marker.className = 'mce-file-upload-pending';
              marker.textContent = '正在上传：' + (file.name || 'file');
              editor.insertContent(marker.outerHTML + '&nbsp;');

              var upload = new Promise(function (resolve) {
                var fd = new FormData();
                fd.append('file', file, file.name);
                var xhr = new XMLHttpRequest();
                xhr.open('POST', '/admin/media/do_upload');
                xhr.withCredentials = true;
                xhr.onload = function () {
                  var res = null;
                  try { res = JSON.parse(xhr.responseText); } catch (err) {}
                  if (xhr.status < 200 || xhr.status >= 300 || !res || res.status !== 'yes' || !res.data || !res.data.url) {
                    resolve({ success: false, message: (res && res.message) ? res.message : ('HTTP Error: ' + xhr.status) });
                    return;
                  }
                  resolve({ success: true, url: res.data.url });
                };
                xhr.onerror = function () { resolve({ success: false, message: '文件上传网络错误' }); };
                xhr.send(fd);
              }).then(function (result) {
                var node = editor.getDoc().getElementById(markerId);
                if (result.success) {
                  if (node && node.parentNode) {
                    var wrapper = editor.getDoc().createElement('span');
                    wrapper.className = 'ticket-attachment';
                    wrapper.appendChild(editor.getDoc().createTextNode('附件：'));
                    var link = editor.getDoc().createElement('a');
                    link.href = result.url;
                    link.textContent = file.name || '下载文件';
                    link.setAttribute('download', file.name || '');
                    link.setAttribute('target', '_blank');
                    link.setAttribute('rel', 'noopener');
                    wrapper.appendChild(link);
                    node.parentNode.replaceChild(wrapper, node);
                    editor.fire('change');
                  }
                } else {
                  if (node && node.parentNode) node.parentNode.removeChild(node);
                  editor.notificationManager.open({
                    text: (file.name || '文件') + '：' + result.message,
                    type: 'error',
                    timeout: 6000
                  });
                }
              });

              pendingFileUploads.push(upload);
              upload.then(function () {
                var index = pendingFileUploads.indexOf(upload);
                if (index !== -1) pendingFileUploads.splice(index, 1);
              });
            });
          });
        }

        // 只有 raw-html 编辑器里才可能出现 script / style，也才会踩到上面 fc.tinymceParkCaret
        // 说的那个异常。包一层把光标先挪出去：setContent 是挪在之后（插入点是它自己放的），
        // insertContent 是挪在之前。不在这两种编辑器上就完全没这层包装。
        // 包 editor 实例上的方法能覆盖到 TinyMCE 内部路径——工具栏、粘贴、打字最后都回到
        // tx(editor).editor.insertContent，拿到的是同一个实例。
        if (rawHtml) {
          const rawSetContent = editor.setContent;
          if (typeof rawSetContent === 'function') {
            editor.setContent = function () {
              const ret = rawSetContent.apply(editor, arguments);
              fc.tinymceParkCaret(editor);
              return ret;
            };
          }
          const rawInsertContent = editor.insertContent;
          if (typeof rawInsertContent === 'function') {
            editor.insertContent = function () {
              fc.tinymceParkCaret(editor);
              return rawInsertContent.apply(editor, arguments);
            };
          }

          // 工具栏按钮、快捷键、粘贴走的是 execCommand('mceInsertContent')，TinyMCE 内部拿的是
          // 它自己的 editor 引用，绕过上面包装的 insertContent（实测：直接 insertContent 已拦住，
          // execCommand 仍抛同样的异常）。所以再挂一道 BeforeExecCommand。
          // 这个事件发生在 mceFocus 之后、mceInsertContent 之前——execCommand 会先补一个 mceFocus
          // 把插入点从 BODY@0 下钻到正文里，等它触发时插入点已经是下钻后的真实位置，parkCaret 正好
          // 判得准。对所有命令都挂着，不维护命令白名单：parkCaret 在正常位置是空操作。
          editor.on('BeforeExecCommand', function () {
            fc.tinymceParkCaret(editor);
          });
        }
        
        // 监听按键事件
        editor.on('keydown', function (e) {
          if (keydownCallback && typeof window[keydownCallback] === 'function'){
            window[keydownCallback](e, editor, editorContainer);
          }
          return ;
        });

        // 粘贴/拖入后，将 blob:/base64 图片（含从在线文档粘贴的未跟踪 blob 图片）上传到媒体库并替换为媒体库地址
        editor.on('paste drop', function () {
          setTimeout(function () {
            fc.tinymceConvertInlineImages(editor);
            fc.tinymceNormalizeTables(editor);
          }, 50);
        });

        // 初始化及内容变化时，为表格补上 bootstrap 表格样式类
        editor.on('init SetContent NodeChange', function () {
          fc.tinymceNormalizeTables(editor);
        });
        
        editor.on('change keyup', function () {
          const textContent = editor.getContent();
          // 如果有传递 data-tinymce-change，监听内容变化
          if (change && typeof window[change] === 'function')
            window[change](textContent, editor, editorContainer);
          // 同步内容到原始文本域的 value（用于触发原生输入事件和自动保存）
          try{
            if ('value' in editorContainer) {
              editorContainer.value = textContent;
            } else {
              editorContainer.textContent = textContent;
            }
            // 触发原生事件，让依赖 input/change 事件的脚本（如自动保存）能感知到变化
            const evInput = new Event('input', { bubbles: true });
            const evChange = new Event('change', { bubbles: true });
            editorContainer.dispatchEvent(evInput);
            editorContainer.dispatchEvent(evChange);
          }catch(e){
            // 保持向后兼容，回退到只设置 textContent
            try{ editorContainer.textContent = textContent; }catch(e2){}
          }
        });
        
        // 添加自定义图片选择器按钮
        editor.ui.registry.addButton('mediapicker', {
          icon: 'image',
          tooltip: 'select image',
          onAction: function () {
            // 创建回调函数（唯一命名）
            const callbackName = 'tinymceMediaCallback_' + editorContainerIndex;
            window[callbackName] = function(url) {
              console.log(url);
              // 插入图片到编辑器
              editor.insertContent('<img src="' + url + '" alt="" />');
              // 清理回调函数
              delete window[callbackName];
            };
            
            // 打开图片选择器模态框
            const modalUrl = '/admin/media/picker?callback=' + callbackName + '&multiple=0&imgs=';
            
            // 触发点击事件打开模态框（利用现有的模态框系统）
            const tempLink = document.createElement('a');
            tempLink.href = modalUrl;
            tempLink.setAttribute('data-toggle', 'modal');
            tempLink.setAttribute('data-target', '#modal');
            tempLink.style.display = 'none';
            document.body.appendChild(tempLink);
            tempLink.click();
            document.body.removeChild(tempLink);
          }
        });

        // 添加自定义视频选择器按钮：流程与图片一致，只是弹的是视频模式的媒体库（type=video），
        // 选完插入 <video> 而不是 <img>
        editor.ui.registry.addButton('videopicker', {
          icon: 'embed',
          tooltip: 'select video',
          onAction: function () {
            const callbackName = 'tinymceVideoCallback_' + editorContainerIndex;
            window[callbackName] = function(url) {
              delete window[callbackName];
              url = String(url || '').trim(); // multiple=0，回传的就是单个地址，别按逗号切——文件名里有逗号会被截断
              if (!url) return;
              // controls：不带的话没有任何可点的东西；preload=metadata：只取时长与首帧，不在进页面时整段下载；
              // max-width：视频比正文宽时按正文缩，height:auto 保持比例。写成 inline style 是因为前台
              // 各模板的样式表不一定给 video 兜底
              editor.insertContent('<video src="' + editor.dom.encode(url) + '" controls="controls" preload="metadata" style="max-width:100%;height:auto;"></video>');
            };

            const modalUrl = '/admin/media/picker?callback=' + callbackName + '&multiple=0&imgs=&type=video';
            const tempLink = document.createElement('a');
            tempLink.href = modalUrl;
            tempLink.setAttribute('data-toggle', 'modal');
            tempLink.setAttribute('data-target', '#modal');
            tempLink.style.display = 'none';
            document.body.appendChild(tempLink);
            tempLink.click();
            document.body.removeChild(tempLink);
          }
        });

        // 监听图片点击事件，使用 prompt 设置宽度
        editor.on('click', function(e) {
          const target = e.target;
          if (target.tagName === 'IMG') {
            const currentWidth = target.getAttribute('width') || '';
            const newWidth = prompt('Set image width (e.g. 100%, 500px, 500, auto):', currentWidth);
            
            if (newWidth !== null && newWidth.trim() !== '') {
              target.setAttribute('width', newWidth.trim());
              // 触发内容变化事件
              editor.fire('change');
            }
          }
        });

      }
    });
  });
}

/**
 * 更新指定元素的文本为耗时
 * 对元素执行事件后，可以使用此函数在元素内部显示耗时
 * 
 * @param {string} selector - 要更新的元素的 jQuery 选择器。
 * @param {string} textTpl - 包含 '%s' 的模板字符串，其中 '%s' 将被替换为耗时。
 */
fc.updateElapsedTime = function(selector, textTpl) {
  textTpl = textTpl || '%s″';
  // 记录函数调用时的开始时间
  let startTime = Date.now();

  $(selector).attr( 'data-originalText', $(selector).text() );
  // 设置一个间隔定时器，每 100 毫秒更新一次元素的文本
  let timer = setInterval(function() {
      // 检查选择器对应的元素是否存在
      if ($(selector).length === 0) {
          // 如果元素不存在，清除定时器并停止更新
          clearInterval(timer);
          return;
      }

      // 计算耗时（以秒为单位）
      let elapsedTime = (Date.now() - startTime) / 1000;
      // 将模板字符串中的 '%s' 替换为耗时，并更新元素的文本
      $(selector).text(textTpl.replace('%s', elapsedTime.toFixed(1)));

      // 可选：输出定时器 ID、jQuery 对象和更新后的文本，供调试使用
      //console.log(timer, $(selector), $(selector).text());
  }, 100); // 更新间隔设置为 100 毫秒
  $(selector).attr( 'data-timer', timer );
};
fc.updateElapsedTimeComplete = function(selector){
  $(selector).text( $(selector).attr( 'data-originalText' ) );
  clearInterval( $(selector).attr( 'data-timer' ) );
}

fc.deepCopy = function (obj) {
  if (obj === null || typeof obj !== 'object') {
      return obj;
  }

  const copy = Array.isArray(obj) ? [] : {};

  for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
          copy[key] = fc.deepCopy(obj[key]);
      }
  }

  return copy;
};

/**
 * 对指定表格设置排序
 * 需要参与排序的数据列标题需要设置`th.sortable`样式
 * 默认html加载完成后会自动检测若存在`th.sortable`就会自动绑定此排序事件，若是表格是JS加载出来的，就需要手动绑定事件。
 * 
 * @param {string|object} tableSelector 
 * 
 * fc.sortableTable( 'table.datalist' );
 */
fc.sortableTable = function (tableSelector) {
  let sortOrder = 'none'; // 初始排序状态
  const table = $(tableSelector);

  // 点击表头进行排序
  table.find(' th.sortable').on('click', function() {
      const columnIndex = $(this).index(); // 获取当前点击的列索引
      const rows = table.find(' tbody tr').get(); // 获取所有的行
      table.find(' th.sortable').attr( 'data-after', '' );

      // 根据当前排序状态设置新的排序状态
      if (sortOrder === 'none' || sortOrder === 'desc') {
          sortOrder = 'asc'; // 设置为升序
          $(this).removeClass('sort-desc').addClass('sort-asc');
          $(this).attr( 'data-after', "↑" );
      } else if (sortOrder === 'asc') {
          sortOrder = 'desc'; // 设置为降序
          $(this).removeClass('sort-asc').addClass('sort-desc');
          $(this).attr( 'data-after', "↓" );
      }

      // 进行排序
      rows.sort(function(a, b) {
          const tdA = $(a).find('td').eq(columnIndex).text(); // 获取指定列的文本
          const tdB = $(b).find('td').eq(columnIndex).text();

          // 如果是数字类型，进行数值比较；否则进行字符串比较
          if ($.isNumeric(tdA) && $.isNumeric(tdB)) {
              return sortOrder === 'asc' ? parseFloat(tdA) - parseFloat(tdB) : parseFloat(tdB) - parseFloat(tdA);
          } else {
              return sortOrder === 'asc' ? tdA.localeCompare(tdB) : tdB.localeCompare(tdA);
          }
      });

      // 将排序后的行添加回表格
      $.each(rows, function(index, row) {
        table.find('tbody').append(row); // 按顺序将行添加回表格
      });
  });
};

/**
 * 标记重复文本内容
 * 对页面中带有指定样式名的文本标记背景色
 * 
 * 调用示例：
 *    fc.markDuplicateText('.check-repeat')
 * 
 * @param string  className       （必须）class样式名称，例如：`.check-repeat`
 * 
 */
fc.markDuplicateText = function( className ) {
  const elements = document.querySelectorAll(className);
  const colorMap = {
      "#F0F0F0": "#000000",
      "#E0E0E0": "#000000",
      "#D1D1D1": "#000000",
      "#C2C2C2": "#000000",
      "#B3B3B3": "#000000",
      "#A4A4A4": "#000000",
      "#959595": "#000000",
      "#868686": "#000000",
      "#777777": "#FFFFFF",
      "#686868": "#FFFFFF",
      "#595959": "#FFFFFF",
      "#4A4A4A": "#FFFFFF",
      "#3B3B3B": "#FFFFFF",
      "#2C2C2C": "#FFFFFF",
      "#1D1D1D": "#FFFFFF",
      "#0E0E0E": "#FFFFFF",
      "#444444": "#FFFFFF",
      "#555555": "#FFFFFF",
      "#666666": "#FFFFFF",
      "#777777": "#FFFFFF",
      "#888888": "#FFFFFF",
      "#999999": "#000000",
      "#AAAAAA": "#000000",
      "#BBBBBB": "#000000",
      "#CCCCCC": "#000000",
      "#DDDDDD": "#000000",
      "#EEEEEE": "#000000",
  };

  const textMap = {};

  elements.forEach((element) => {
      const text = element.textContent;
      if (textMap[text]) {
          const backgroundColor = textMap[text].backgroundColor;
          const color = textMap[text].color;
          element.style.backgroundColor = backgroundColor;
          element.style.color = color;
      } else {
          const backgroundColor = getBackgroundColor();
          const color = colorMap[backgroundColor];
          element.style.backgroundColor = backgroundColor;
          element.style.color = color;
          textMap[text] = { backgroundColor, color };
      }
  });

  function getBackgroundColor( ) {
      const usedColors = new Set(Object.values(textMap));
      for (const backgroundColor in colorMap) {
          if (!usedColors.has(backgroundColor)) {
              return backgroundColor;
          }
      }
      return Object.keys(colorMap)[0]; // 仅当所有颜色都已用完时返回第一个颜色
  }

};

/**
 * 异步等待直到回调函数返回真值或超时。
 * 
 * @param {Function} callback - 需要周期性调用的回调函数，该函数应返回一个布尔值。
 * @param {number} [timeout=10000] - 等待超时的毫秒数，默认为10000毫秒（10秒）。
 * @param {number} [interval=1000] - 调用回调函数的间隔毫秒数，默认为1000毫秒（1秒）。
 * @returns {Promise<boolean>} - 当回调函数返回真值时，返回true；如果超时，返回null。
 */
fc.wait = async function (callback, timeout = 10000, interval = 1000) {
  var startTime = Date.now();
  const sleepSync = function sleepSync(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
  };
  while (Date.now() - startTime < timeout) {
      console.log(parseInt((Date.now() - startTime) / 1000));
      // 如果回调函数返回逻辑结果为真，就立即返回结果
      if( typeof callback === "function" ) {
    let flag = callback();
    if( flag ){
      console.log("return callback", flag);
      return flag;
    }
      }
      // 等待
      await sleepSync(interval);
  }
  // 若执行达到超时限制，就立即返回null
  console.log("return timeout", timeout);
  return null;
};

/**
 * 输入框的元素数据自动保存
 * 
 * @param	object		e		输入框元素对象
 * 
 * 元素对象需要定义四个属性：
 * 		data-key				当前数据的主键，后端更新数据时候必须以此主键去更新数据
 * 		data-col				需要更新的列名
 * 		data-old				编辑前的数据内容
 * 		data-url				数据提交地址
 */
fc.dataAutoSave = function ( e, callback ){
  const d = {
    key: $(e).attr( 'data-key' ),
    col: $(e).attr( 'data-col' ),
    val: $(e).val(),
  };
  // 数据发生变动更新数据
  if( php.base64_encode( d.val ) != $(e).attr( 'data-old' ) ){
    fc._ajax( $(e).attr( 'data-url' ), d, 'POST', function(d){
      d = typeof( d ) == "object" ? d : JSON.parse( d );
      if( d.status == "yes" ){
        $(e).attr( 'data-old', php.base64_encode( d.val ) ); // 将变动后的数据更新到元素属性里
        $(e).removeClass('text-error').addClass('text-success');
      }else{
        $(e).removeClass('text-success').addClass('text-error');
      }
      if( typeof(callback) == "function" ) callback(d);
      setTimeout( () => {
        $(e).removeClass('text-success text-error');
      }, 1000 * 10 );
    }, true );
  }
}

/**
 * 自动复制元素文本
 * @param {string}    elementName     元素名称（也可以直接传递元素对象）
 */
fc.autoCopy = function( elementName ){
  const elementObj = typeof(elementName) == 'object' ? elementName : document.querySelector( elementName );
  let elementVal = elementObj.value || elementObj.textContent;
  if( navigator.clipboard ){
    navigator.clipboard.writeText( elementVal ).then( ()=>{
      _ajaxMessage({status:"yes",message:"已复制到剪贴板"});
    } );
  }else{
    // fallback
    // 创建临时的可编辑文本框
    const tempInput = document.createElement('textarea');
    tempInput.value = elementVal;
    document.body.appendChild(tempInput);
    tempInput.select();
    tempInput.setSelectionRange(0, 99999);
    document.execCommand('copy');
    document.body.removeChild(tempInput);
    _ajaxMessage({status:"yes",message:"已复制到剪贴板"});
  }
};

/**
 * 自动粘贴剪贴板内容到元素
 * @param {string|object} elementName 元素选择器或元素对象
 */
fc.autoPaste = function( elementName ){
  const elementObj = typeof(elementName) == 'object' ? elementName : document.querySelector( elementName );
  if(!elementObj) return;
  if(navigator.clipboard && navigator.clipboard.readText){
    navigator.clipboard.readText().then(function(text){
      if('value' in elementObj){
        elementObj.value = text;
        //console.log( 'setValue', text, elementObj );
        //$(elementObj).val(text).trigger('input');
      }else{
        elementObj.textContent = text;
      }
      // 触发input事件，兼容vue/react等
      elementObj.dispatchEvent( new Event('input', { bubbles: true, cancelable: true }) );
    }).catch(function(){
      // fallback
      fallbackPaste(elementObj);
    });
  }else{
    fallbackPaste(elementObj);
  }
  function fallbackPaste(el){
    el.focus();
    try{
      document.execCommand('paste');
    }catch(e){}
  }
};

/**
 * 比较两个字符串的不同之处
 * @param {string}    A                 字符串1
 * @param {string}    B                 字符串2
 * @param {Element}   displayElement    将结果输出到哪个元素里，若留空表示直接返回结果html字符串
 * @returns 
 */
fc.diffAB = function ( A, B, displayElement ){
	let span = null;
	const diff = JsDiff.diffChars(A, B),
        fragment = document.createDocumentFragment();
	//console.log( diff );
	diff.forEach((part) => {
		// green for additions, red for deletions
		// grey for common parts
		const color = part.added ? '#32CD32' :
			part.removed ? 'red' : 'grey';
		span = document.createElement('span');
		span.style.color = color;
    span.style.display = part.removed ? 'none' : 'initial';
		span.appendChild(document
			.createTextNode(part.value));
		fragment.appendChild(span);
	});
	//console.log( new XMLSerializer().serializeToString(fragment) );
	if( displayElement ){
		display.appendChild(fragment);
	}
	return new XMLSerializer().serializeToString(fragment);
};

// 比较两个字符串相似度
fc.stringSimilarity = function (str1, str2, substringLength, caseSensitive) {
    if (substringLength === void 0) { substringLength = 2; }
    if (caseSensitive === void 0) { caseSensitive = false; }
    if (!caseSensitive) {
        str1 = str1.toLowerCase();
        str2 = str2.toLowerCase();
    }
    var replace_reg = /[\ |\~|\`|\!|\@|\#|\$|\%|\^|\&|\*|\(|\)|\-|\_|\+|\=|\||\\|\[|\]|\{|\}|\;|\:|\"|\'|\,|\<|\.|\>|\/|\?]\s/g;
    str1 = str1.replace(replace_reg, '');
    str2 = str2.replace(replace_reg, '');
    if (str1.length < substringLength || str2.length < substringLength)
        return 0;
    var map = new Map();
    for (var i = 0; i < str1.length - (substringLength - 1); i++) {
        var substr1 = str1.substr(i, substringLength);
        map.set(substr1, map.has(substr1) ? map.get(substr1) + 1 : 1);
    }
    var match = 0;
    for (var j = 0; j < str2.length - (substringLength - 1); j++) {
        var substr2 = str2.substr(j, substringLength);
        var count = map.has(substr2) ? map.get(substr2) : 0;
        if (count > 0) {
            map.set(substr2, count - 1);
            match++;
        }
    }
    return (match * 2) / (str1.length + str2.length - ((substringLength - 1) * 2))*100;
};
// 计算字符串在一组字符串中最大相似度(str1/str2必须一个为字符串另一个为字符串对象，不分顺序)
fc.stringMaxSimilarity = function(str1, str2, relation, substringLength, caseSensitive){
	var str='', strs={}, similar=0, similars={};
	str = typeof(str1)=='string'?str1:str2;
	strs = typeof(str1)=='object'?str1:str2;
	relation = relation===true?true:false;
	if( strs ){
		for(var k in strs){
			var _similar = fc.stringSimilarity(str, strs[k], substringLength, caseSensitive);
			similar = Math.max(_similar, similar);
			similars = (_similar==similar)?{'key':strs[k], 'value':similar}:similars;
		}
	}
	return relation?similars:similar;
};


var fc_html = {
	'encode':function(html){
		html = html.replace(/</g, '&lt;');
		html = html.replace(/>/g, '&gt;');
		return html;
	},
	'decode':function(html){
		html = html.replace(/&lt;/g, '<');
		html = html.replace(/&gt;/g, '>');
		return html;
	}
};

function copyText(s) {
	var o = document.createElement("input");
	o.value = s;
	o.setAttribute('type','text');
	o.setAttribute('id','_CopyText');
	o.setAttribute('style','width:1px;height:1px;position:absolute;');
	document.getElementsByTagName('body')[0].appendChild(o);
	o = document.getElementById("_CopyText");
	o.select();
	document.execCommand("copy");
	o.remove();
}

/*cookie写入 by aibhsc*/
function setCookie(name, value) {
	var Days = 30;
	var exp = new Date();
	exp.setTime(exp.getTime() + Days * 86400);
	document.cookie = name + "=" + escape(value) + ";expires=" + exp.toGMTString()+";path=/;";
}
/*cookie写入(完整版) by aibhsc*/
function setCookie1( name, value, expiresDay, path, domain, secure ) {
	var today = new Date();	
	today.setTime( today.getTime() );   
	if ( expiresDay ) {
		expires = expiresDay * 1000 * 60 * 60 * 24;
	}	
	var expires_date = new Date( today.getTime() + (expires) );	
	document.cookie = name+'='+escape( value ) +		
		( ( expires ) ? ';expires='+expires_date.toGMTString() : '' ) +
		//expires.toGMTString()		
		( ( path ) ? ';path=' + path : '' ) +
		( ( domain ) ? ';domain=' + domain : '' ) +
		( ( secure ) ? ';secure' : '' );
}

/*cookie读取 by aibhsc*/
function getCookie(name) {
	var arr, reg = new RegExp("(^| )" + name + "=([^;]*)(;|$)");
	if (arr = document.cookie.match(reg)) return unescape(arr[2]);
	else return null
}

/*cookie删除 by aibhsc*/
function delCookie(name) {
	var exp = new Date();
	exp.setTime(exp.getTime() - 1);
	var cval = getCookie(name);
	if (cval != null) document.cookie = name + "=" + cval + ";expires=" + exp.toGMTString();
}

/*获取验证码*/
function getCheckCodeImg(id,checkCodeImgURL) {
	$(id).html('<img src="'+checkCodeImgURL+'?" onClick="this.src+=Math.random()" alt="图片看不清？点击重新得到验证码" style=" border:0;padding:0;margin:0;width:88px;height:30px;cursor:pointer;" />')
}

/*校验邮件*/
function isEmail(str) {
	var myReg = /^[-_A-Za-z0-9]+@([_A-Za-z0-9]+\.)+[A-Za-z0-9]{2,3}$/;
	if (myReg.test(str)) return true;
	return false
}

/*AJAX操作*/
function ajax_post(info_id, post_url, post_value) {
	$.ajax({
		async: false,
		cache: false,
		type: 'POST',
		url: post_url,
		data: post_value,
		success: function (return_data) {
			$(info_id).html(return_data)
		}
	})
}

/*显示与隐藏元素*/
function isDisplay(id) {
	if ($(id).css("display") == "none") {
		$(id).css("display", "block")
	} else {
		$(id).css("display", "none")
	}
}

/*激活文本框*/
function setCursor(id, position) {
	var txtFocus = document.getElementById(id);
	if ($.browser.msie) {
		var range = txtFocus.createTextRange();
		range.move("character", position);
		range.select()
	} else {
		txtFocus.setSelectionRange(position, position);
		txtFocus.focus()
	}
}

/*
 *获取URL参数 by aibhsc
*/
function request(paras,url){
	if(!url){var url = location.href;}
	url = url.replace('?&','?');
	var paraString = url.substring(url.indexOf("?") + 1, url.length).split("&");
	var paraObj = {};
	for (i = 0; j = paraString[i]; i++) {
		paraObj[j.substring(0, j.indexOf("=")).toLowerCase()] = j.substring(j.indexOf("=") + 1, j.length)
	}
	var returnValue = decodeURIComponent(paraObj[paras.toLowerCase()]);
	if ( (typeof(returnValue) == "undefined") || (returnValue=="undefined") ) {
		return null
	} else {
		return returnValue
	}
}

/*修改URL参数 by aibhsc
 * url所要更改参数的网址
 * para_name 参数名称
 * para_value 参数值
*/
function setUrlParam(){
  // 若省略URL，则自动以当前页URL
  if( arguments.length == 2 ){
    // ( name, value )
    if( typeof( arguments[0] ) == "string" ){
      url = location.href;
      para_name = arguments[0];
      para_value = arguments[1];
    }
    // ( url, { name1: value1, name2: value2 } )
    else if( arguments[0].match( /\//i ) && typeof( arguments[1] ) == "object" ){
      url = arguments[0];
      for( const [k,v] of Object.entries( arguments[1] ) ){
        url = setUrlParam( url, k, v );
      }
      return url;
    }
  }
  // ( { name1: value1, name2: value2 } )
  else if( arguments.length == 1 && typeof( arguments[0] ) == "object" ){
    return setUrlParam( location.href, arguments[0] );
  }
	url = url||location.href;
	url = url.replace('?&','?');
	var strNewUrl=new String();
	var strUrl=url;
	if( ( typeof( arguments[1] ) == 'object' ) && arguments[1] ){
		for(let k in arguments[1]){
			strUrl = arguments.callee( strUrl, k, arguments[1][k] );
		}
	}
	else if(strUrl.indexOf("?")!=-1){
		strUrl = strUrl.substr(strUrl.indexOf("?")+1);
		if(strUrl.toLowerCase().indexOf(para_name.toLowerCase())==-1){
			strNewUrl=url+"&"+para_name+"="+para_value;
			return strNewUrl;
		}else{
			var aParam=strUrl.split("&");
			for(var i=0;i<aParam.length;i++){
				if(
					( aParam[i].substr(0,aParam[i].indexOf("=")).toLowerCase()==para_name.toLowerCase() )
					|| ( decodeURI(aParam[i]).substr(0,decodeURI(aParam[i]).indexOf("=")).toLowerCase().match( ( new RegExp( '^'+para_name+'\\[', 'i' ) ) ) )
				){
					aParam[i]= aParam[i].substr(0,aParam[i].indexOf("="))+"="+para_value;
				}
			}
			strUrl = url.substr(0,url.indexOf("?")+1)+aParam.join("&");
		}
	}else{
		strUrl += "?"+para_name+"="+para_value;
	}
	return strUrl;
}

/*
 * 获取滚动条位置 by aibhsc
 * 使用示例：
	var obj = ScollPostion();
	alert(obj.top);
*/
function  ScollPostion() {
	var t, l, w, h;
	if (document.documentElement && document.documentElement.scrollTop) {
		t = document.documentElement.scrollTop;
		l = document.documentElement.scrollLeft;
		w = document.documentElement.scrollWidth;
		h = document.documentElement.scrollHeight;
	}else if(document.body) {
		t = document.body.scrollTop;
		l = document.body.scrollLeft;
		w = document.body.scrollWidth;
		h = document.body.scrollHeight;
	}
	return { top: t, left: l, width: w, height: h };
}

/*获取当前页URL*/
function GetUrl() {
	var aParams = document.location.search.substr(1).split("&");
	var url = document.location.href.replace(document.location.search.substr(0), "");
	var reqstr = "";
	var argumentslen = arguments.length;
	var argumentstr = "&";
	if (argumentslen > 0) {
		for (var i = 0; i < argumentslen; i++) {
			argumentstr += arguments[i].toString() + "&"
		}
	}
	if (aParams.length > 0) {
		for (i = 0; i < aParams.length; i++) {
			var aParam = aParams[i].split("=");
			if (aParam[0] != "" && argumentstr.indexOf("&" + aParam[0] + "&") < 0) {
				reqstr += aParam[0] + "=" + aParam[1] + "&"
			}
		}
	}
	url = (reqstr.lastIndexOf("&") > 0) ? url + "?" + reqstr.substring(0, reqstr.length - 1) : url + "?go=1";
	return url
}

function getType(obj) {
	return typeof (obj)
}

function str2time(str){	//将日期字符串转换为时间戳
	if(!str || isNaN(str)){return 0;}
	str = str.replace(/-/g,'/'); // 将-替换成/，因为下面这个构造函数只支持/分隔的日期字符串
	var date = new Date(str); // 构造一个日期型数据，值为传入的字符串
	return str2int(((date.getTime())/1000));
}

function str2int(str) {
	if(!str){return 0;}
	var num = parseInt(str);
	return num;
}

function str2float(str){
	if(!str){return 0;}
	return parseFloat(str);
}

function ignoreSpaces(string) {
	var temp = "";
	string = '' + string;
	splitstring = string.split(" ");
	for (i = 0; i < splitstring.length; i++) {
		temp += splitstring[i]
	}
	return temp
}

function formatUrl(str) {
	return encodeURIComponent(ignoreSpaces(str))
}

function formatHtml(str) {
	return encodeURIComponent(str)
}

/*输入统计*/
function countSize(id1, id2, num) {
	$(id1).keyup(function () {
		var content_len = $(id1).val().length;
		var in_len = num - content_len;
		if (in_len >= 0) {
			$(id2).html('您还可以输入' + in_len + '字');
			$(id1).css("border", "")
		} else {
			$(id2).html('您还可以输入' + in_len + '字');
			$(id1).css("border", "1px solid #ff0000")
		}
	})
}

/*字符过滤*/
function strReplace(_keywords, _body) {
	var strs = new Array();
	strs = _keywords.split(" ");
	var m = strs.length;
	for (i = 0; i < m; i++) {
		_body = _body.replace(eval("/" + strs[i] + "/gi"), "")
	}
	return _body
}

/*
	获取select中的所有item，并且组装所有的值为一个字符串，值与值之间用逗号隔开
	@param objSelectId 目标select组件id
	@return select中所有item的值，值与值之间用逗号隔开
*/
function getAllItemValuesByString(objSelectId) {
	var selectItemsValuesStr = "";
	var objSelect = document.getElementById(objSelectId);
	if (null != objSelect && typeof(objSelect) != "undefined") {
		var length = objSelect.options.length;
		for(var i = 0; i < length; i = i + 1) {
			if(objSelect.options[i].selected){
				if (0 == i) {
					selectItemsValuesStr = objSelect.options[i].value;
				} else {
					selectItemsValuesStr = selectItemsValuesStr + "," + objSelect.options[i].value;
				}
			}
		}
	}
	if(selectItemsValuesStr.substring(0,1)==','){
		selectItemsValuesStr = selectItemsValuesStr.substring(1);
	}
	return selectItemsValuesStr;
}

/**
 * 通用 AJAX 请求函数
 * ------------------------------------------------------------
 * 功能：
 *   封装 jQuery AJAX 请求，支持：
 *     - 自动加载遮罩`_loadingContent`
 *     - 支持字符串或对象参数的自动编码
 *     - 自动识别 JSON 响应并解析
 *     - 支持附件下载（通过 Content-Disposition 头判断）
 *     - 支持回调函数执行
 *
 * @param {string} post_url - 请求的目标URL。
 * @param {Object|string|null} post_value - 要发送的POST数据，支持对象或URL编码字符串。
 * @param {string} [method='POST'] - 请求方式，可选 'GET'、'POST' 等。
 * @param {Function} [refunction] - 请求成功时的自定义回调函数（可选）。
 * @param {boolean} [async=true] - 是否异步请求。默认异步，若为false则会显示加载遮罩。
 *
 * @example
 * fc._ajax('/api/export', {month: '202510'}, 'POST', function(res){
 *     console.log('回调结果：', res);
 * });
 */
fc._ajax = function (post_url, post_value, method, refunction, async){
  async = async === true ? true : false;
	async||_loadingContent('block');
  let postData = null;
  if( post_value ){
    if( typeof(post_value) == 'string' ){
      postData = {};
      php.parse_str( post_value, postData );
    }else{
      postData = post_value;
    }
  }
  const options = {
		async: async||true,
		cache: false,
		type: method?method:'POST',
		url: post_url,
		data: typeof(post_value)=='string' ? post_value : php.http_build_query(post_value),
		success: function(d,status, xhr){
			//console.log(d,status);
      /**
       * ------------------------------------------------------------
       * 附件下载处理（Content-Disposition: attachment; filename=xxx）
       * ------------------------------------------------------------
       * Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
       * Content-Disposition: attachment;filename=xxx.xlsx
       */
      const disposition = xhr.getResponseHeader('Content-Disposition');
      if (disposition && disposition.indexOf('attachment') !== -1) {
        // 获取文件名
        let filename = 'download';
        const match = disposition.match(/filename\*=UTF-8''(.+)|filename="?([^"]+)"?/i);
        if (match) {
          filename = decodeURIComponent(match[1] || match[2] || filename);
        }
        // 创建 Blob URL 进行下载
        const blob = new Blob([d], { type: xhr.getResponseHeader('Content-Type') } );
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        async || _loadingContent('none');
        return;
      }

			/**
			 * 内容尾部存在JSON结果，则将过滤头部的无关内容（例如：调试信息、服务器错误消息...）
			 * 预期JSON消息格式：
			 * 		{"status":"", ... }
			 */
      if( ( (typeof(d)=="string")&&d.match( /.*([\[|\{]\s*["']status["']\:.+[\]|\}])\s*$/i ) ) ){
        d = d.match( /.*([\[|\{]\s*["']status["']\:.+[\]|\}])\s*$/i )[1];
        d = JSON.parse(d);
      }
			//console.log(d,status);
      fc.callback_ajax( d, postData );
      if( typeof(refunction) == 'function' ) (refunction)( d, postData );
			async||_loadingContent('none');
		},
		/**
		 * 请求失败处理（非 2xx 状态码、网络中断、超时等）
		 * 此前没有 error 回调：接口报错时只在控制台报错，success 回调不执行，
		 * 导致调用方（如各编辑页【AI翻译】按钮）按钮一直 loading、用户无感知地干等。
		 * 这里统一：弹出错误提示告知用户 + 清除 loading + 以错误结果回调，便于调用方恢复 UI（如重置按钮）。
		 */
		error: function(xhr, textStatus, errorThrown){
			var msg = '';
			// 尝试从响应体解析后端返回的 JSON 消息（部分接口非 200 仍会返回 {status,message}）
			try{
				var body = xhr && xhr.responseText ? String(xhr.responseText).trim() : '';
				if( body && (body.charAt(0)=='{' || body.charAt(0)=='[') ){
					var obj = JSON.parse( body );
					if( obj && obj.message ) msg = obj.message;
				}
			}catch(e){}
			if( !msg ){
				if( xhr && xhr.status === 0 ){
					msg = `Network request failed, please check your connection and try again`;
				}else if( textStatus === 'timeout' ){
					msg = `Request timed out, please try again later`;
				}else{
					msg = `Request failed (HTTP ${xhr ? xhr.status : '?'})${ xhr && xhr.statusText ? `: ${xhr.statusText}` : '' }`;
				}
			}
			var errRes = { status: 'no', message: msg };
			_ajaxMessage( errRes );
			async||_loadingContent('none');
			// 以错误结果回调，调用方的 success 回调通常已用 status==='yes' 守卫，可安全恢复按钮等状态
			try{ if( typeof(refunction) == 'function' ) (refunction)( errRes, postData ); }catch(e){}
		}
	};
  if( post_url?.match(/download|export/i) ) options.xhrFields = { responseType: 'arraybuffer' };
	$.ajax(options);
}

/**
 * 功能：ajax通用回调处理
 * 数据格式：
 * 		die(json_encode(array('status'=>'yes','message'=>'信息提交成功','data'=>$data,'url'=>'')));
 */
fc.callback_ajax = function (data, query){
	try{
    console.log( typeof(data), data, query );
		var obj = typeof(data)=='object'?data:jQuery.parseJSON(data);

		// 保存成功且服务端给了去向选项 → 弹窗让用户选，不再飘提示条也不自动跳转
		var nav = obj.data && obj.data.saved_nav;
		if( obj.status=='yes' && nav && fc.savedNav(nav, obj.message) ){
			return;
		}

		if(obj.message && obj.message!=''){
			_ajaxMessage(obj);
		}
		if(obj.status && obj.status=='yes' && obj.url && obj.url!=''){
			window.location.href=obj.url;
		}
	}catch(e){
		_ajaxMessage({status:"no",message:e});
		_loadingContent('none');
	}
}

/**保存成功后的去向选择弹窗（SweetAlert2）
 *
 * 服务端用 saved_nav() 生成 data.saved_nav，形如：
 *   {list:'/admin/article/list', view:'http://站点/news/hello', stay:'/admin/article/edit/12',
 *    title:'文章标题', labels:{list:'进入列表页', view:'查看前台页面', stay:'留在本页'}}
 *
 * · 列表页：当前标签跳转
 * · 前台页：新标签打开（不丢后台上下文）；被浏览器拦截就退回当前标签
 * · 留在本页：新增场景跳编辑页（stay），编辑场景原地不动
 *
 * @param  {Object}  nav      服务端给的去向数据
 * @param  {string}  message  保存结果文案
 * @return {boolean} true=已接管（调用方不要再走原来的提示/跳转逻辑）
 */
fc.savedNav = function (nav, message){
	if( !nav || typeof Swal === 'undefined' ) return false;   // Swal 没加载就退回原逻辑，不能把保存结果吞掉

	var L = nav.labels || {};
	Swal.fire({
		icon: 'success',
		title: message || 'OK',
		text: nav.title || '',
		showConfirmButton: true,
		showDenyButton: !!nav.view,          // 没有前台地址（如仅后台使用的数据）就不出这个按钮
		showCancelButton: true,
		confirmButtonText: L.list || 'List',
		denyButtonText: L.view || 'View',
		cancelButtonText: L.stay || 'Stay',
		reverseButtons: false,
		allowOutsideClick: false             // 误点空白就等于放弃选择，这里要用户明确选一个
	}).then(function(r){
		if( r.isConfirmed && nav.list ){
			window.location.href = nav.list;
		}else if( r.isDenied && nav.view ){
			var w = window.open(nav.view, '_blank');
			if( !w ) window.location.href = nav.view;          // 弹窗被拦截
			else if( nav.stay ) window.location.href = nav.stay;
		}else if( nav.stay ){
			// 新增后停在空表单上，再点一次保存会多出一条重复数据 —— 所以新增场景要落到编辑页
			window.location.href = nav.stay;
		}
	});
	return true;
}

var _ajaxMessageTimer = null;
_ajaxMessage = function(d){
	console.log(d);
	// 显示新消息前先移除上一条并清除其定时器，避免快速连发时多条提示堆叠重叠 / 旧定时器误删新消息
	jQuery('#_ajaxMessage').remove();
	if( _ajaxMessageTimer ){ window.clearTimeout(_ajaxMessageTimer); _ajaxMessageTimer = null; }
	let _style = "position:fixed;z-index:999999;top:1px;left:50%;";
  // Bootstrap 5: alert-error 改为 alert-danger
	jQuery('body').append('<span id="_ajaxMessage" class="alert alert-'+(d.status=='yes'?'success':'danger')+'" style="'+_style+'" title="'+_ajaxMessageTimeout+'秒后自动消失">'+d.message+'</span>');
	_ajaxMessageTimer = window.setTimeout(function(){jQuery('#_ajaxMessage').remove(); _ajaxMessageTimer = null;}, _ajaxMessageTimeout *1000);
}

/**AJAX 提交表单
 * 
 * @param {string}    id            表单ID选择器，例如：'#myForm', this
 * @param {Function}  refunction    返回值处理函数
 * @param {boolean}   async         是否异步，默认为异步
 * @param {Object}    params        需要额外发送的参数表
 * 
 * @returns {boolean}  返回false，阻止表单默认提交行为
 * 
 * @example
 *    <form onsubmit="return fc.ajaxForm(this);">
 *    fc.ajaxForm( '#myForm', function(d){ console.log('表单提交结果：', d ); } )
 * 
*/
fc.ajaxForm = function (id,refunction,async,params){
	var ajax_url = $(id).attr("action");
	var ajax_type = $(id).attr('method');
  var ajax_data = {}, form_data = {};
  php.parse_str( $(id).serialize(), form_data );
  ajax_data = Object.assign( {}, form_data, params );
  // 分页参数附加到URL中
  if( ajax_data.page ){
    ajax_url = setUrlParam( ajax_url, 'page', ajax_data.page );
    delete ajax_data.page;
  }
  if( ajax_data.pagesize ){
    ajax_url = setUrlParam( ajax_url, 'page', ajax_data.pagesize );
    delete ajax_data.pagesize;
  }
	if(async===false){
		async = false;
	}else{
		async = true;
	}
	fc._ajax(ajax_url, ajax_data, ajax_type, refunction, async);
  return false;
}

/*判断变量是否存在
 * by aibhsc
 * */
function isset(e){
	if(!e){
		return false;
	}else{
		return true;
	}
}

/*将百分数转换为小数
 * by 范灿杰
 */
function percent2float(number,m){
	if(!number){return 0;}
	if(!m){m=3;}
	if(number.indexOf('%')>0){
		number = (parseFloat(number)/100).toFixed(m);
	}
	return number;
}

/*判断字符串2在字符串1中是否存在
 * by 范灿杰
 */
function strstr(str1,str2){
	if(!isset(str1)){
		return false;
	}else{
		if(str1.indexOf(str2)>0){
			return true;
		}else{
			return false;
		}
	}
	return false;
}


function focusClearInput(e){	//对象获取焦点时候清空该对象默认内容
	$(e).click(function(){//用户点击时候自动清空内容
		$(this).val("");
	});
	$(e).focus(function(){
		if(this.defaultValue==$(this).val()){
			$(this).val("");
		}
	}).blur(function(){
		if($(this).val()==""){
			$(this).css("color", "#FF0000");
			$(this).val(this.defaultValue);
		}else{
			$(this).css("color", "#000000");
		}
	});
}

/*输出调试信息*/
function debugLog(e){
	if(e){
		alert(e);
	}
}

/*获取当前页面的文件名*/
function getPageName(){
	var strUrl=window.location.pathname;
	var arrUrl=strUrl.split("/");
	var strPage=arrUrl[arrUrl.length-1];
	return strPage;
}

/*设置导航条当前页面为激活状态*/
function setActivePage(thisPageName){
	$("#nav ul li").removeClass("active");
	if(!thisPageName){
		$("#nav ul li:first").addClass("active");
	}else{
		$("#nav ul li[index='"+thisPageName+"']").addClass("active");
	}
}

/******** JS 兼容补丁 开始 ********/
//让IE兼容forEach方法
//Array.forEach implementation for IE support..
//https://developer.mozilla.org/en/JavaScript/Reference/Global_Objects/Array/forEach
if (!Array.prototype.forEach) {
	  Array.prototype.forEach = function(callback, thisArg) {
			  var T, k;
			  if (this == null) {
					  throw new TypeError(" this is null or not defined");
			  }
			  var O = Object(this);
			  var len = O.length >>> 0; // Hack to convert O.length to a UInt32
			  if ({}.toString.call(callback) != "[object Function]") {
					  throw new TypeError(callback + " is not a function");
			  }
			  if (thisArg) {
					  T = thisArg;
			  }
			  k = 0;
			  while (k < len) {
					  var kValue;
					  if (k in O) {
							  kValue = O[k];
							  callback.call(T, kValue, k, O);
					  }
					  k++;
			  }
	};
}
/******** JS 兼容补丁 结束 ********/

/*页面初始化*/
function doc_init(){
  var _clientWidth = document.body.clientWidth; //网页可见区域宽
  var _clientHeight = document.body.clientHeight; //网页可见区域高
  var _offsetWidth = document.body.offsetWidth; //网页可见区域宽(包括边线的宽)
  var _offsetHeight = document.body.offsetHeight; //网页可见区域高(包括边线的高)
  var _scrollWidth = document.body.scrollWidth; //网页正文全文宽
  var _scrollHeight = document.body.scrollHeight; //网页正文全文高
  var _scrollTop = document.body.scrollTop; //网页被卷去的高
  var _scrollLeft = document.body.scrollLeft; //网页被卷去的左
  var _screenTop = window.screenTop; //网页正文部分上
  var _screenLeft = window.screenLeft; //网页正文部分左
  var _screenHeight = window.screen.height; //屏幕分辨率的高
  var _screenWidth = window.screen.width; //屏幕分辨率的宽
  var _availHeight = window.screen.availHeight; //屏幕可用工作区高度
  var _availWidth = window.screen.availWidth; //屏幕可用工作区宽度
  var _clientHeight1 = document.documentElement.clientHeight;
  var _clientWidth1 = document.documentElement.clientWidth;
}

//点击弹出内容，方便复制。
function copyToClipboard(notice,text) {
  window.prompt(notice, text);
}

//checkbox全选操作
function checkAll( checkboxName ){
  checkboxName = checkboxName || 'input[type=checkbox]';
	var elem = document.getElementsByName(checkboxName).length > 0 ? document.getElementsByName(checkboxName) : document.querySelectorAll( checkboxName );
	for(i = 0;i < elem.length;i++){
		if(elem[i].type == "checkbox"){
			elem[i].checked = true;
		}
	}
}

//checkbox取消全选
function uncheckAll( checkboxName ){
  checkboxName = checkboxName || 'input[type=checkbox]';
	var elem = document.getElementsByName(checkboxName).length > 0 ? document.getElementsByName(checkboxName) : document.querySelectorAll( checkboxName );
	for(i = 0;i < elem.length;i++){
		if(elem[i].type == "checkbox"){
			elem[i].checked = false;
		}
	}
}

/**
 * 根据checkbox名称获取所有的值并采用逗号分隔
 * @param string  checkboxName      列表元素选择器
 * @param string  splitstring       分隔符
 */
function checkbox(checkboxName, splitstring){
  checkboxName = checkboxName || 'input[type=checkbox]';
  splitstring = splitstring || ',';
	var elem = document.getElementsByName(checkboxName).length > 0 ? document.getElementsByName(checkboxName) : document.querySelectorAll( checkboxName );
	var objarray=elem.length;
	var chestr="";
	for (i=0;i<objarray;i++){
		if(elem[i].checked == true){
			chestr+= ( i==0 ? elem[i].value : splitstring + elem[i].value );
		}
	}
	chestr = chestr.substr(0, 1)==','?chestr.slice(1):chestr;
	chestr = chestr.substr(-1)==','?chestr.substring(0, chestr.length - 1):chestr;
	return chestr;
}

/**
 * 全选框事件处理
 * @param {*} that            全选框元素对象
 * @param {*} checkboxName    全选框对应的子元素列表选择器
 * @param {*} saveTo              数据存储对象选择器
 * @param {*} splitstring         数据分隔符
 * 
 * <input type="checkbox" value="" class="checkAll" onchange="checkBoxOnChange( this, '.checkbox.id' )" >
 */
function checkAllOnChange( that, checkboxName, saveTo, splitstring ){
  const saveToObj = saveTo ? document.querySelector(saveTo) : that;
  //console.log( that, checkboxName );
  if( that.checked ){
    checkAll( checkboxName );
  }else{
    uncheckAll( checkboxName );
  }
  saveToObj.value = checkbox( checkboxName, splitstring );
}

/**
 * 多选框处理
 * 
 * @param {*} checkboxMaster      全选框选择器
 * @param {*} checkboxItem        子选框选择器
 * @param {*} saveTo              数据存储对象选择器
 * @param {*} splitstring         数据分隔符
 * 
 * 调用示例--在页面底部直接添加如下JS：
 *    $(document).ready( function(){ fc.checkbox( '.checkAll', '.checkbox.id' ); } );
 * 原生JS调用示例：
 *    document.addEventListener('DOMContentLoaded', function() { fc.checkbox('.checkAll', '.checkbox.id'); });
 * 
 * 注意：HTML全选框控制项元素必须格式给`checked`属性，让用户来触发元素`click`事件监听。
 * <input type="checkbox" id="select_all_articles" title="全选/反选当前页面文章ID" onclick="fc.checkbox('#select_all_articles', 'input[type=checkbox].article_id', 'input[name=id]', ',');" checked="checked">
 * 
 */
fc.checkbox = function( checkboxMaster, checkboxItem, saveTo, splitstring ){
  // 获取主复选框和所有子复选框
  const checkboxMasterObj = checkboxMaster instanceof Element ? checkboxMaster : document.querySelector( checkboxMaster );
  const checkboxItemsObj = document.querySelectorAll( checkboxItem );
  const saveToObj = saveTo ? document.querySelector(saveTo) : checkboxMasterObj;

  // 为主复选框添加点击事件监听
  checkboxMasterObj.addEventListener('click', function() {
    checkboxItemsObj.forEach(function(item) {
      item.checked = checkboxMasterObj.checked; // 设置每个子复选框的状态与主复选框一致
    });
    // 读取结果给主选框
    saveToObj.value = checkbox( checkboxItem, splitstring );
  });

  // 子选框事件
  checkboxItemsObj.forEach(function(item) {
    item.addEventListener('click', function() {
      // 如果所有子复选框都被手动勾选，自动勾选主复选框
      checkboxMasterObj.checked = Array.from(checkboxItemsObj).every(function(checkbox) {
        return checkbox.checked;
      });
      // 单项勾选时，读取最新结果给主选框
      saveToObj.value = checkbox( checkboxItem, splitstring );
    });
  });
};

/**
 * 统计checkbox已选定的数量
 */
fc.checkbox_count  = function (checkboxName){
  checkboxName = checkboxName || 'input[type=checkbox]';
  var elem = document.getElementsByName(checkboxName).length > 0 ? document.getElementsByName(checkboxName) : document.querySelectorAll( checkboxName );
	var count = 0;
	for ( i=0; i<elem.length; i++ ){
		if(elem[i].checked == true){
			count++;
		}
	}
	return count;
};

/**
 * 深度数组展平
 * 将一个多维的对象/数组转换为一维对象
 * 
 * @param   {Object|Array} obj          （必须）需要转换的对象/数组
 * @param   {RegExp}       regex        （可选）键名正则，若需要仅提取符合指定正则规则的键名，就提供完整正则表达式
 * @param   {string}       separator    （可选）一维对象键名之间的分隔符
 * @param   {string}       parentKey    （不填）此参数是内部深度处理时候的自动计算的参数
 * @return  {Object}       返回转换后的一维对象，键名表示层级路径
 */
function flattenObjectWithRegexKeys(obj, regex = null, separator = '.', parentKey = '') {
    let result = {};

    for (let key in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;

        let currentKey = parentKey ? parentKey + separator + key : key;
        let value = obj[key];

        if (typeof value === 'object' && value !== null) {
            // 递归处理子对象/数组
            let sub = flattenObjectWithRegexKeys(value, regex, separator, currentKey);
            Object.assign(result, sub);
        } else {
            // 检查键名是否匹配正则表达式
            if (!regex || regex.test(currentKey)) {
                result[currentKey] = value;
            }
        }
    }

    return result;
}

/*
 * 获取date前一天的时间
 * 使用示例：
 * var yestoday = getYestoday(new Date());
 */
function getYestoday(date){	
	var yesterday_milliseconds=date.getTime()-1000*60*60*24;	 
	var yesterday = new Date();	 
		yesterday.setTime(yesterday_milliseconds);	 
	  
	var strYear = yesterday.getFullYear();  
	var strDay = yesterday.getDate();  
	var strMonth = yesterday.getMonth()+1;
	if(strMonth<10)  
	{  
		strMonth="0"+strMonth;  
	}  
	datastr = strYear+"-"+strMonth+"-"+strDay;
	return datastr;
}

//获得上个月在date这一天的日期
function getLastMonthYestdy(date){
	var daysInMonth = new Array([0],[31],[28],[31],[30],[31],[30],[31],[31],[30],[31],[30],[31]);
	var strYear = date.getFullYear();  
	var strDay = date.getDate();  
	var strMonth = date.getMonth()+1;
	if(strYear%4 == 0 && strYear%100 != 0){
		daysInMonth[2] = 29;
	}
	if(strMonth - 1 == 0){
		strYear -= 1;
		strMonth = 12;
	}else{
		strMonth -= 1;
	}
	strDay = daysInMonth[strMonth] >= strDay ? strDay : daysInMonth[strMonth];
	if(strMonth<10){
		strMonth="0"+strMonth;  
	}
	if(strDay<10){
		strDay="0"+strDay;  
	}
	datastr = strYear+"-"+strMonth+"-"+strDay;
	return datastr;
}

//获得上一年在date这一天的日期
function getLastYearYestdy(date){
	var strYear = date.getFullYear() - 1;  
	var strDay = date.getDate();  
	var strMonth = date.getMonth()+1;
	if(strMonth<10){
		strMonth="0"+strMonth;
	}
	if(strDay<10){
		strDay="0"+strDay;  
	}
	datastr = strYear+"-"+strMonth+"-"+strDay;
	return datastr;
}

function _loadingContent(display,tips){
	var img = '/assets-admin/images/loading1.gif';
	img = img.replace(eval('/@@/g'), '//');
	//tips = !tips?('<img src="/static/images/loading1.gif">'):tips;
	tips = !tips?('<img src="'+img+'">'):tips;
	if(jQuery('#_loadingContent').length > 0){
		jQuery('#_loadingContent').remove();
	}
	if( !jQuery('#_loadingContent').length ){
		jQuery('body').append('<div id="_loadingContent" ondblclick="jQuery(this).remove();" style="display:block;position:fixed;z-index:999999999;top:0px;left:0px;width:100%;height:100%;background:#ccc;filter:alpha(opacity=70);-moz-opacity:0.7;-khtml-opacity: 0.7;opacity: 0.7;padding:300px 0 0 0;text-align:center;">'+(display=='none'?'':tips)+'</div>');
	}
	jQuery('#_loadingContent').css({'display':display});
	console.log(display);
}

//str:在这个字符串里面找    substr:要找的字符或字符串
function countSubstr(str,substr){
           var count;
           var reg="/"+substr+"/gi";    //查找时忽略大小写
           reg=eval(reg);
           if(str.match(reg)==null){
                   count=0;
           }else{
                   count=str.match(reg).length + 1;
           }
           return count;

           //返回找到的次数
}

pad_zero = function() {  
	var tbl = [];
	return function(num, n) {
		var len = n-num.toString().length;
		if (len <= 0) return num;
		if (!tbl[len]) tbl[len] = (new Array(len+1)).join('0');
		return tbl[len] + num;
	}  
}();  

function formatSeconds(seconds) {
    var theTime = parseInt(seconds);// 秒
    var theTime1 = 0;// 分
    var theTime2 = 0;// 小时
    if(theTime > 60) {
        theTime1 = parseInt(theTime/60);
        theTime = parseInt(theTime%60);
		if(theTime1 > 60) {
			theTime2 = parseInt(theTime1/60);
			theTime1 = parseInt(theTime1%60);
		}
    }
	var result = ""+pad_zero(parseInt(theTime),2)+"";
	result = ""+pad_zero(parseInt(theTime1),2)+":"+result;
	result = ""+pad_zero(parseInt(theTime2),2)+":"+result;
    return result;
}

//页面所有资源加载完成，执行操作
function documentComplete(){
	if(document.readyState=='complete'){
		_loadingContent('none');
	}
}


////////////////////////////////
////////////////////////////////
////////////////////////////////
////////////////////////////////

var htmlFormat = (function() {
    function style_html(html_source, indent_size, indent_character, max_char) {
        var Parser, multi_parser;
 
        function Parser() {
 
            this.pos = 0;
            this.token = '';
            this.current_mode = 'CONTENT';
            this.tags = {
                parent: 'parent1',
                parentcount: 1,
                parent1: ''
            };
            this.tag_type = '';
            this.token_text = this.last_token = this.last_text = this.token_type = '';
 
 
            this.Utils = {
                whitespace: "\n\r\t ".split(''),
                single_token: 'br,input,link,meta,!doctype,basefont,base,area,hr,wbr,param,img,isindex,?xml,embed'.split(','),
                extra_liners: 'head,body,/html'.split(','),
                in_array: function(what, arr) {
                    for (var i = 0; i < arr.length; i++) {
                        if (what === arr[i]) {
                            return true;
                        }
                    }
                    return false;
                }
            }
 
            this.get_content = function() {
                var char = '';
                var content = [];
                var space = false;
                while (this.input.charAt(this.pos) !== '<') {
                    if (this.pos >= this.input.length) {
                        return content.length ? content.join('') : ['', 'TK_EOF'];
                    }
 
                    char = this.input.charAt(this.pos);
                    this.pos++;
                    this.line_char_count++;
 
 
                    if (this.Utils.in_array(char, this.Utils.whitespace)) {
                        if (content.length) {
                            space = true;
                        }
                        this.line_char_count--;
                        continue;
                    } else if (space) {
                        if (this.line_char_count >= this.max_char) {
                            content.push('\n');
                            for (var i = 0; i < this.indent_level; i++) {
                                content.push(this.indent_string);
                            }
                            this.line_char_count = 0;
                        } else {
                            content.push(' ');
                            this.line_char_count++;
                        }
                        space = false;
                    }
                    content.push(char);
                }
                return content.length ? content.join('') : '';
            }
 
            this.get_script = function() {
                var char = '';
                var content = [];
                var reg_match = new RegExp('\<\/script' + '\>', 'igm');
                reg_match.lastIndex = this.pos;
                var reg_array = reg_match.exec(this.input);
                var end_script = reg_array ? reg_array.index : this.input.length;
                while (this.pos < end_script) {
                    if (this.pos >= this.input.length) {
                        return content.length ? content.join('') : ['', 'TK_EOF'];
                    }
 
                    char = this.input.charAt(this.pos);
                    this.pos++;
 
 
                    content.push(char);
                }
                return content.length ? content.join('') : '';
            }
 
            this.record_tag = function(tag) {
                if (this.tags[tag + 'count']) {
                    this.tags[tag + 'count']++;
                    this.tags[tag + this.tags[tag + 'count']] = this.indent_level;
                } else {
                    this.tags[tag + 'count'] = 1;
                    this.tags[tag + this.tags[tag + 'count']] = this.indent_level;
                }
                this.tags[tag + this.tags[tag + 'count'] + 'parent'] = this.tags.parent;
                this.tags.parent = tag + this.tags[tag + 'count'];
            }
 
            this.retrieve_tag = function(tag) {
                if (this.tags[tag + 'count']) {
                    var temp_parent = this.tags.parent;
                    while (temp_parent) {
                        if (tag + this.tags[tag + 'count'] === temp_parent) {
                            break;
                        }
                        temp_parent = this.tags[temp_parent + 'parent'];
                    }
                    if (temp_parent) {
                        this.indent_level = this.tags[tag + this.tags[tag + 'count']];
                        this.tags.parent = this.tags[temp_parent + 'parent'];
                    }
                    delete this.tags[tag + this.tags[tag + 'count'] + 'parent'];
                    delete this.tags[tag + this.tags[tag + 'count']];
                    if (this.tags[tag + 'count'] == 1) {
                        delete this.tags[tag + 'count'];
                    } else {
                        this.tags[tag + 'count']--;
                    }
                }
            }
 
            this.get_tag = function() {
                var char = '';
                var content = [];
                var space = false;
 
                do {
                    if (this.pos >= this.input.length) {
                        return content.length ? content.join('') : ['', 'TK_EOF'];
                    }
 
                    char = this.input.charAt(this.pos);
                    this.pos++;
                    this.line_char_count++;
 
                    if (this.Utils.in_array(char, this.Utils.whitespace)) {
                        space = true;
                        this.line_char_count--;
                        continue;
                    }
 
                    if (char === "'" || char === '"') {
                        if (!content[1] || content[1] !== '!') {
                            char += this.get_unformatted(char);
                            space = true;
                        }
                    }
 
                    if (char === '=') {
                        space = false;
                    }
 
                    if (content.length && content[content.length - 1] !== '=' && char !== '>' && space) {
                        if (this.line_char_count >= this.max_char) {
                            this.print_newline(false, content);
                            this.line_char_count = 0;
                        } else {
                            content.push(' ');
                            this.line_char_count++;
                        }
                        space = false;
                    }
                    content.push(char);
                } while (char !== '>');
 
                var tag_complete = content.join('');
                var tag_index;
                if (tag_complete.indexOf(' ') != -1) {
                    tag_index = tag_complete.indexOf(' ');
                } else {
                    tag_index = tag_complete.indexOf('>');
                }
                var tag_check = tag_complete.substring(1, tag_index).toLowerCase();
                if (tag_complete.charAt(tag_complete.length - 2) === '/' || this.Utils.in_array(tag_check, this.Utils.single_token)) {
                    this.tag_type = 'SINGLE';
                } else if (tag_check === 'script') {
                    this.record_tag(tag_check);
                    this.tag_type = 'SCRIPT';
                } else if (tag_check === 'style') {
                    this.record_tag(tag_check);
                    this.tag_type = 'STYLE';
                } else if (tag_check.charAt(0) === '!') {
                    if (tag_check.indexOf('[if') != -1) {
                        if (tag_complete.indexOf('!IE') != -1) {
                            var comment = this.get_unformatted('-->', tag_complete);
                            content.push(comment);
                        }
                        this.tag_type = 'START';
                    } else if (tag_check.indexOf('[endif') != -1) {
                        this.tag_type = 'END';
                        this.unindent();
                    } else if (tag_check.indexOf('[cdata[') != -1) {
                        var comment = this.get_unformatted(']]>', tag_complete);
                        content.push(comment);
                        this.tag_type = 'SINGLE';
                    } else {
                        var comment = this.get_unformatted('-->', tag_complete);
                        content.push(comment);
                        this.tag_type = 'SINGLE';
                    }
                } else {
                    if (tag_check.charAt(0) === '/') {
                        this.retrieve_tag(tag_check.substring(1));
                        this.tag_type = 'END';
                    } else {
                        this.record_tag(tag_check);
                        this.tag_type = 'START';
                    }
                    if (this.Utils.in_array(tag_check, this.Utils.extra_liners)) {
                        this.print_newline(true, this.output);
                    }
                }
                return content.join('');
            }
 
            this.get_unformatted = function(delimiter, orig_tag) {
                if (orig_tag && orig_tag.indexOf(delimiter) != -1) {
                    return '';
                }
                var char = '';
                var content = '';
                var space = true;
                do {
 
 
                    char = this.input.charAt(this.pos);
                    this.pos++
 
                    if (this.Utils.in_array(char, this.Utils.whitespace)) {
                        if (!space) {
                            this.line_char_count--;
                            continue;
                        }
                        if (char === '\n' || char === '\r') {
                            content += '\n';
                            for (var i = 0; i < this.indent_level; i++) {
                                content += this.indent_string;
                            }
                            space = false;
                            this.line_char_count = 0;
                            continue;
                        }
                    }
                    content += char;
                    this.line_char_count++;
                    space = true;
 
 
                } while (content.indexOf(delimiter) == -1);
                return content;
            }
 
            this.get_token = function() {
                var token;
 
                if (this.last_token === 'TK_TAG_SCRIPT') {
                    var temp_token = this.get_script();
                    if (typeof temp_token !== 'string') {
                        return temp_token;
                    }
                    //token = js_beautify(temp_token, this.indent_size, this.indent_character, this.indent_level);
                    //return [token, 'TK_CONTENT'];
                    return [temp_token, 'TK_CONTENT'];
                }
                if (this.current_mode === 'CONTENT') {
                    token = this.get_content();
                    if (typeof token !== 'string') {
                        return token;
                    } else {
                        return [token, 'TK_CONTENT'];
                    }
                }
 
                if (this.current_mode === 'TAG') {
                    token = this.get_tag();
                    if (typeof token !== 'string') {
                        return token;
                    } else {
                        var tag_name_type = 'TK_TAG_' + this.tag_type;
                        return [token, tag_name_type];
                    }
                }
            }
 
            this.printer = function(js_source, indent_character, indent_size, max_char) {
                this.input = js_source || '';
                this.output = [];
                this.indent_character = indent_character || ' ';
                this.indent_string = '';
                this.indent_size = indent_size || 2;
                this.indent_level = 0;
                this.max_char = max_char || 70;
                this.line_char_count = 0;
                for (var i = 0; i < this.indent_size; i++) {
                    this.indent_string += this.indent_character;
                }
 
                this.print_newline = function(ignore, arr) {
                    this.line_char_count = 0;
                    if (!arr || !arr.length) {
                        return;
                    }
                    if (!ignore) {
                        while (this.Utils.in_array(arr[arr.length - 1], this.Utils.whitespace)) {
                            arr.pop();
                        }
                    }
                    arr.push('\n');
                    for (var i = 0; i < this.indent_level; i++) {
                        arr.push(this.indent_string);
                    }
                }
 
 
                this.print_token = function(text) {
                    this.output.push(text);
                }
 
                this.indent = function() {
                    this.indent_level++;
                }
 
                this.unindent = function() {
                    if (this.indent_level > 0) {
                        this.indent_level--;
                    }
                }
            }
            return this;
        }
 
 
 
 
        multi_parser = new Parser();
        multi_parser.printer(html_source, indent_character, indent_size);
        while (true) {
            var t = multi_parser.get_token();
            multi_parser.token_text = t[0];
            multi_parser.token_type = t[1];
 
            if (multi_parser.token_type === 'TK_EOF') {
                break;
            }
 
 
            switch (multi_parser.token_type) {
            case 'TK_TAG_START':
            case 'TK_TAG_SCRIPT':
            case 'TK_TAG_STYLE':
                multi_parser.print_newline(false, multi_parser.output);
                multi_parser.print_token(multi_parser.token_text);
                multi_parser.indent();
                multi_parser.current_mode = 'CONTENT';
                break;
            case 'TK_TAG_END':
                multi_parser.print_newline(true, multi_parser.output);
                multi_parser.print_token(multi_parser.token_text);
                multi_parser.current_mode = 'CONTENT';
                break;
            case 'TK_TAG_SINGLE':
                multi_parser.print_newline(false, multi_parser.output);
                multi_parser.print_token(multi_parser.token_text);
                multi_parser.current_mode = 'CONTENT';
                break;
            case 'TK_CONTENT':
                if (multi_parser.token_text !== '') {
                    multi_parser.print_newline(false, multi_parser.output);
                    multi_parser.print_token(multi_parser.token_text);
                }
                multi_parser.current_mode = 'TAG';
                break;
            }
            multi_parser.last_token = multi_parser.token_type;
            multi_parser.last_text = multi_parser.token_text;
        }
        return multi_parser.output.join('');
    }
 
    return function(data) {
        var dataHolder = ['__dataHolder_', [Math.random(), Math.random(), Math.random(), Math.random()].join('_').replace(/[^0-9]/g, '_'), '_'].join('_');
        var dataHolders = {};
        var index = 0;
        data = data.replace(/(\")(data:[^\"]*)(\")/g, function($0, $1, $2, $3) {
            var name = dataHolder + index++;
            dataHolders[name] = $2;
            return $1 + name + $3;
        })
        data = style_html(data, 1, '\t', 0x10000000);
        data = data.replace(new RegExp(dataHolder + '[0-9]+', 'g'), function($0) {
            return dataHolders[$0];
        });
 
        return data;
    }
})();





/////////////////////////////////
/////////////////////////////////
/////////////////////////////////
/////////////////////////////////

php.htmlspecialchars = function (string, quoteStyle, charset, doubleEncode) {
  //       discuss at: https://locutus.io/php/htmlspecialchars/
  //      original by: Mirek Slugen
  //      improved by: Kevin van Zonneveld (https://kvz.io)
  //      bugfixed by: Nathan
  //      bugfixed by: Arno
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //       revised by: Kevin van Zonneveld (https://kvz.io)
  //         input by: Ratheous
  //         input by: Mailfaker (https://www.weedem.fr/)
  //         input by: felix
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  //           note 1: charset argument not supported
  //        example 1: htmlspecialchars("<a href='test'>Test</a>", 'ENT_QUOTES')
  //        returns 1: '&lt;a href=&#039;test&#039;&gt;Test&lt;/a&gt;'
  //        example 2: htmlspecialchars("ab\"c'd", ['ENT_NOQUOTES', 'ENT_QUOTES'])
  //        returns 2: 'ab"c&#039;d'
  //        example 3: htmlspecialchars('my "&entity;" is still here', null, null, false)
  //        returns 3: 'my &quot;&entity;&quot; is still here'

  let optTemp = 0
  let i = 0
  let noquotes = false
  if (typeof quoteStyle === 'undefined' || quoteStyle === null) {
    quoteStyle = 2
  }
  string = string || ''
  string = string.toString()

  if (doubleEncode !== false) {
    // Put this first to avoid double-encoding
    string = string.replace(/&/g, '&amp;')
  }

  string = string
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  const OPTS = {
    ENT_NOQUOTES: 0,
    ENT_HTML_QUOTE_SINGLE: 1,
    ENT_HTML_QUOTE_DOUBLE: 2,
    ENT_COMPAT: 2,
    ENT_QUOTES: 3,
    ENT_IGNORE: 4
  }
  if (quoteStyle === 0) {
    noquotes = true
  }
  if (typeof quoteStyle !== 'number') {
    // Allow for a single string or an array of string flags
    quoteStyle = [].concat(quoteStyle)
    for (i = 0; i < quoteStyle.length; i++) {
      // Resolve string input to bitwise e.g. 'ENT_IGNORE' becomes 4
      if (OPTS[quoteStyle[i]] === 0) {
        noquotes = true
      } else if (OPTS[quoteStyle[i]]) {
        optTemp = optTemp | OPTS[quoteStyle[i]]
      }
    }
    quoteStyle = optTemp
  }
  if (quoteStyle & OPTS.ENT_HTML_QUOTE_SINGLE) {
    string = string.replace(/'/g, '&#039;')
  }
  if (!noquotes) {
    string = string.replace(/"/g, '&quot;')
  }

  return string
};

php.htmlspecialchars_decode = function (string, quoteStyle) { // eslint-disable-line camelcase
  //       discuss at: https://locutus.io/php/htmlspecialchars_decode/
  //      original by: Mirek Slugen
  //      improved by: Kevin van Zonneveld (https://kvz.io)
  //      bugfixed by: Mateusz "loonquawl" Zalega
  //      bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //         input by: ReverseSyntax
  //         input by: Slawomir Kaniecki
  //         input by: Scott Cariss
  //         input by: Francois
  //         input by: Ratheous
  //         input by: Mailfaker (https://www.weedem.fr/)
  //       revised by: Kevin van Zonneveld (https://kvz.io)
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  //        example 1: htmlspecialchars_decode("<p>this -&gt; &quot;</p>", 'ENT_NOQUOTES')
  //        returns 1: '<p>this -> &quot;</p>'
  //        example 2: htmlspecialchars_decode("&amp;quot;")
  //        returns 2: '&quot;'

  let optTemp = 0
  let i = 0
  let noquotes = false

  if (typeof quoteStyle === 'undefined') {
    quoteStyle = 2
  }
  string = string.toString()
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
  const OPTS = {
    ENT_NOQUOTES: 0,
    ENT_HTML_QUOTE_SINGLE: 1,
    ENT_HTML_QUOTE_DOUBLE: 2,
    ENT_COMPAT: 2,
    ENT_QUOTES: 3,
    ENT_IGNORE: 4
  }
  if (quoteStyle === 0) {
    noquotes = true
  }
  if (typeof quoteStyle !== 'number') {
    // Allow for a single string or an array of string flags
    quoteStyle = [].concat(quoteStyle)
    for (i = 0; i < quoteStyle.length; i++) {
      // Resolve string input to bitwise e.g. 'PATHINFO_EXTENSION' becomes 4
      if (OPTS[quoteStyle[i]] === 0) {
        noquotes = true
      } else if (OPTS[quoteStyle[i]]) {
        optTemp = optTemp | OPTS[quoteStyle[i]]
      }
    }
    quoteStyle = optTemp
  }
  if (quoteStyle & OPTS.ENT_HTML_QUOTE_SINGLE) {
    // PHP doesn't currently escape if more than one 0, but it should:
    string = string.replace(/&#0*39;/g, "'")
    // This would also be useful here, but not a part of PHP:
    // string = string.replace(/&apos;|&#x0*27;/g, "'");
  }
  if (!noquotes) {
    string = string.replace(/&quot;/g, '"')
  }
  // Put this in last place to avoid escape being double-decoded
  string = string.replace(/&amp;/g, '&')

  return string
};

php.utf8_encode = function (argString) { // eslint-disable-line camelcase
  //  discuss at: https://locutus.io/php/utf8_encode/
  // original by: Webtoolkit.info (https://www.webtoolkit.info/)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: sowberry
  // improved by: Jack
  // improved by: Yves Sucaet
  // improved by: kirilloid
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  // bugfixed by: Ulrich
  // bugfixed by: Rafał Kukawski (https://blog.kukawski.pl)
  // bugfixed by: kirilloid
  //   example 1: utf8_encode('Kevin van Zonneveld')
  //   returns 1: 'Kevin van Zonneveld'

  if (argString === null || typeof argString === 'undefined') {
    return ''
  }

  // .replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  var string = (argString + '')
  var utftext = ''
  var start
  var end
  var stringl = 0

  start = end = 0
  stringl = string.length
  for (var n = 0; n < stringl; n++) {
    var c1 = string.charCodeAt(n)
    var enc = null

    if (c1 < 128) {
      end++
    } else if (c1 > 127 && c1 < 2048) {
      enc = String.fromCharCode(
        (c1 >> 6) | 192, (c1 & 63) | 128
      )
    } else if ((c1 & 0xF800) !== 0xD800) {
      enc = String.fromCharCode(
        (c1 >> 12) | 224, ((c1 >> 6) & 63) | 128, (c1 & 63) | 128
      )
    } else {
      // surrogate pairs
      if ((c1 & 0xFC00) !== 0xD800) {
        throw new RangeError('Unmatched trail surrogate at ' + n)
      }
      var c2 = string.charCodeAt(++n)
      if ((c2 & 0xFC00) !== 0xDC00) {
        throw new RangeError('Unmatched lead surrogate at ' + (n - 1))
      }
      c1 = ((c1 & 0x3FF) << 10) + (c2 & 0x3FF) + 0x10000
      enc = String.fromCharCode(
        (c1 >> 18) | 240, ((c1 >> 12) & 63) | 128, ((c1 >> 6) & 63) | 128, (c1 & 63) | 128
      )
    }
    if (enc !== null) {
      if (end > start) {
        utftext += string.slice(start, end)
      }
      utftext += enc
      start = end = n + 1
    }
  }

  if (end > start) {
    utftext += string.slice(start, stringl)
  }

  return utftext
}

php.sprintf = function () {
  //  discuss at: https://locutus.io/php/sprintf/
  // original by: Ash Searle (https://hexmen.com/blog/)
  // improved by: Michael White (https://getsprink.com)
  // improved by: Jack
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Dj
  // improved by: Allidylls
  //    input by: Paulo Freitas
  //    input by: Brett Zamir (https://brett-zamir.me)
  // improved by: Rafał Kukawski (https://kukawski.pl)
  //   example 1: sprintf("%01.2f", 123.1)
  //   returns 1: '123.10'
  //   example 2: sprintf("[%10s]", 'monkey')
  //   returns 2: '[    monkey]'
  //   example 3: sprintf("[%'#10s]", 'monkey')
  //   returns 3: '[####monkey]'
  //   example 4: sprintf("%d", 123456789012345)
  //   returns 4: '123456789012345'
  //   example 5: sprintf('%-03s', 'E')
  //   returns 5: 'E00'
  //   example 6: sprintf('%+010d', 9)
  //   returns 6: '+000000009'
  //   example 7: sprintf('%+0\'@10d', 9)
  //   returns 7: '@@@@@@@@+9'
  //   example 8: sprintf('%.f', 3.14)
  //   returns 8: '3.140000'
  //   example 9: sprintf('%% %2$d', 1, 2)
  //   returns 9: '% 2'

  const regex = /%%|%(?:(\d+)\$)?((?:[-+#0 ]|'[\s\S])*)(\d+)?(?:\.(\d*))?([\s\S])/g
  const args = arguments
  let i = 0
  const format = args[i++]

  const _pad = function (str, len, chr, leftJustify) {
    if (!chr) {
      chr = ' '
    }
    const padding = str.length >= len ? '' : new Array((1 + len - str.length) >>> 0).join(chr)
    return leftJustify ? str + padding : padding + str
  }

  const justify = function (value, prefix, leftJustify, minWidth, padChar) {
    const diff = minWidth - value.length
    if (diff > 0) {
      // when padding with zeros
      // on the left side
      // keep sign (+ or -) in front
      if (!leftJustify && padChar === '0') {
        value = [value.slice(0, prefix.length), _pad('', diff, '0', true), value.slice(prefix.length)].join('')
      } else {
        value = _pad(value, minWidth, padChar, leftJustify)
      }
    }
    return value
  }

  const _formatBaseX = function (value, base, leftJustify, minWidth, precision, padChar) {
    // Note: casts negative numbers to positive ones
    const number = value >>> 0
    value = _pad(number.toString(base), precision || 0, '0', false)
    return justify(value, '', leftJustify, minWidth, padChar)
  }

  // _formatString()
  const _formatString = function (value, leftJustify, minWidth, precision, customPadChar) {
    if (precision !== null && precision !== undefined) {
      value = value.slice(0, precision)
    }
    return justify(value, '', leftJustify, minWidth, customPadChar)
  }

  // doFormat()
  const doFormat = function (substring, argIndex, modifiers, minWidth, precision, specifier) {
    let number, prefix, method, textTransform, value

    if (substring === '%%') {
      return '%'
    }

    // parse modifiers
    let padChar = ' ' // pad with spaces by default
    let leftJustify = false
    let positiveNumberPrefix = ''
    let j, l

    for (j = 0, l = modifiers.length; j < l; j++) {
      switch (modifiers.charAt(j)) {
        case ' ':
        case '0':
          padChar = modifiers.charAt(j)
          break
        case '+':
          positiveNumberPrefix = '+'
          break
        case '-':
          leftJustify = true
          break
        case "'":
          if (j + 1 < l) {
            padChar = modifiers.charAt(j + 1)
            j++
          }
          break
      }
    }

    if (!minWidth) {
      minWidth = 0
    } else {
      minWidth = +minWidth
    }

    if (!isFinite(minWidth)) {
      throw new Error('Width must be finite')
    }

    if (!precision) {
      precision = specifier === 'd' ? 0 : 'fFeE'.indexOf(specifier) > -1 ? 6 : undefined
    } else {
      precision = +precision
    }

    if (argIndex && +argIndex === 0) {
      throw new Error('Argument number must be greater than zero')
    }

    if (argIndex && +argIndex >= args.length) {
      throw new Error('Too few arguments')
    }

    value = argIndex ? args[+argIndex] : args[i++]

    switch (specifier) {
      case '%':
        return '%'
      case 's':
        return _formatString(value + '', leftJustify, minWidth, precision, padChar)
      case 'c':
        return _formatString(String.fromCharCode(+value), leftJustify, minWidth, precision, padChar)
      case 'b':
        return _formatBaseX(value, 2, leftJustify, minWidth, precision, padChar)
      case 'o':
        return _formatBaseX(value, 8, leftJustify, minWidth, precision, padChar)
      case 'x':
        return _formatBaseX(value, 16, leftJustify, minWidth, precision, padChar)
      case 'X':
        return _formatBaseX(value, 16, leftJustify, minWidth, precision, padChar).toUpperCase()
      case 'u':
        return _formatBaseX(value, 10, leftJustify, minWidth, precision, padChar)
      case 'i':
      case 'd':
        number = +value || 0
        // Plain Math.round doesn't just truncate
        number = Math.round(number - (number % 1))
        prefix = number < 0 ? '-' : positiveNumberPrefix
        value = prefix + _pad(String(Math.abs(number)), precision, '0', false)

        if (leftJustify && padChar === '0') {
          // can't right-pad 0s on integers
          padChar = ' '
        }
        return justify(value, prefix, leftJustify, minWidth, padChar)
      case 'e':
      case 'E':
      case 'f': // @todo: Should handle locales (as per setlocale)
      case 'F':
      case 'g':
      case 'G':
        number = +value
        prefix = number < 0 ? '-' : positiveNumberPrefix
        method = ['toExponential', 'toFixed', 'toPrecision']['efg'.indexOf(specifier.toLowerCase())]
        textTransform = ['toString', 'toUpperCase']['eEfFgG'.indexOf(specifier) % 2]
        value = prefix + Math.abs(number)[method](precision)
        return justify(value, prefix, leftJustify, minWidth, padChar)[textTransform]()
      default:
        // unknown specifier, consume that char and return empty
        return ''
    }
  }

  try {
    return format.replace(regex, doFormat)
  } catch (err) {
    return false
  }
};

php.md5 = function md5 (str) {
  //  discuss at: https://locutus.io/php/md5/
  // original by: Webtoolkit.info (https://www.webtoolkit.info/)
  // improved by: Michael White (https://getsprink.com)
  // improved by: Jack
  // improved by: Kevin van Zonneveld (https://kvz.io)
  //    input by: Brett Zamir (https://brett-zamir.me)
  // bugfixed by: Kevin van Zonneveld (https://kvz.io)
  //      note 1: Keep in mind that in accordance with PHP, the whole string is buffered and then
  //      note 1: hashed. If available, we'd recommend using Node's native crypto modules directly
  //      note 1: in a steaming fashion for faster and more efficient hashing
  //   example 1: md5('Kevin van Zonneveld')
  //   returns 1: '6e658d4bfcb59cc13f96c14450ac40b9'

  var hash
  try {
    var crypto = require('crypto')
    var md5sum = crypto.createHash('md5')
    md5sum.update(str)
    hash = md5sum.digest('hex')
  } catch (e) {
    hash = undefined
  }

  if (hash !== undefined) {
    return hash
  }

  var utf8Encode = php.utf8_encode;
  var xl

  var _rotateLeft = function (lValue, iShiftBits) {
    return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits))
  }

  var _addUnsigned = function (lX, lY) {
    var lX4, lY4, lX8, lY8, lResult
    lX8 = (lX & 0x80000000)
    lY8 = (lY & 0x80000000)
    lX4 = (lX & 0x40000000)
    lY4 = (lY & 0x40000000)
    lResult = (lX & 0x3FFFFFFF) + (lY & 0x3FFFFFFF)
    if (lX4 & lY4) {
      return (lResult ^ 0x80000000 ^ lX8 ^ lY8)
    }
    if (lX4 | lY4) {
      if (lResult & 0x40000000) {
        return (lResult ^ 0xC0000000 ^ lX8 ^ lY8)
      } else {
        return (lResult ^ 0x40000000 ^ lX8 ^ lY8)
      }
    } else {
      return (lResult ^ lX8 ^ lY8)
    }
  }

  var _F = function (x, y, z) {
    return (x & y) | ((~x) & z)
  }
  var _G = function (x, y, z) {
    return (x & z) | (y & (~z))
  }
  var _H = function (x, y, z) {
    return (x ^ y ^ z)
  }
  var _I = function (x, y, z) {
    return (y ^ (x | (~z)))
  }

  var _FF = function (a, b, c, d, x, s, ac) {
    a = _addUnsigned(a, _addUnsigned(_addUnsigned(_F(b, c, d), x), ac))
    return _addUnsigned(_rotateLeft(a, s), b)
  }

  var _GG = function (a, b, c, d, x, s, ac) {
    a = _addUnsigned(a, _addUnsigned(_addUnsigned(_G(b, c, d), x), ac))
    return _addUnsigned(_rotateLeft(a, s), b)
  }

  var _HH = function (a, b, c, d, x, s, ac) {
    a = _addUnsigned(a, _addUnsigned(_addUnsigned(_H(b, c, d), x), ac))
    return _addUnsigned(_rotateLeft(a, s), b)
  }

  var _II = function (a, b, c, d, x, s, ac) {
    a = _addUnsigned(a, _addUnsigned(_addUnsigned(_I(b, c, d), x), ac))
    return _addUnsigned(_rotateLeft(a, s), b)
  }

  var _convertToWordArray = function (str) {
    var lWordCount
    var lMessageLength = str.length
    var lNumberOfWordsTemp1 = lMessageLength + 8
    var lNumberOfWordsTemp2 = (lNumberOfWordsTemp1 - (lNumberOfWordsTemp1 % 64)) / 64
    var lNumberOfWords = (lNumberOfWordsTemp2 + 1) * 16
    var lWordArray = new Array(lNumberOfWords - 1)
    var lBytePosition = 0
    var lByteCount = 0
    while (lByteCount < lMessageLength) {
      lWordCount = (lByteCount - (lByteCount % 4)) / 4
      lBytePosition = (lByteCount % 4) * 8
      lWordArray[lWordCount] = (lWordArray[lWordCount] |
        (str.charCodeAt(lByteCount) << lBytePosition))
      lByteCount++
    }
    lWordCount = (lByteCount - (lByteCount % 4)) / 4
    lBytePosition = (lByteCount % 4) * 8
    lWordArray[lWordCount] = lWordArray[lWordCount] | (0x80 << lBytePosition)
    lWordArray[lNumberOfWords - 2] = lMessageLength << 3
    lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29
    return lWordArray
  }

  var _wordToHex = function (lValue) {
    var wordToHexValue = ''
    var wordToHexValueTemp = ''
    var lByte
    var lCount

    for (lCount = 0; lCount <= 3; lCount++) {
      lByte = (lValue >>> (lCount * 8)) & 255
      wordToHexValueTemp = '0' + lByte.toString(16)
      wordToHexValue = wordToHexValue + wordToHexValueTemp.substr(wordToHexValueTemp.length - 2, 2)
    }
    return wordToHexValue
  }

  var x = []
  var k
  var AA
  var BB
  var CC
  var DD
  var a
  var b
  var c
  var d
  var S11 = 7
  var S12 = 12
  var S13 = 17
  var S14 = 22
  var S21 = 5
  var S22 = 9
  var S23 = 14
  var S24 = 20
  var S31 = 4
  var S32 = 11
  var S33 = 16
  var S34 = 23
  var S41 = 6
  var S42 = 10
  var S43 = 15
  var S44 = 21

  str = utf8Encode(str)
  x = _convertToWordArray(str)
  a = 0x67452301
  b = 0xEFCDAB89
  c = 0x98BADCFE
  d = 0x10325476

  xl = x.length
  for (k = 0; k < xl; k += 16) {
    AA = a
    BB = b
    CC = c
    DD = d
    a = _FF(a, b, c, d, x[k + 0], S11, 0xD76AA478)
    d = _FF(d, a, b, c, x[k + 1], S12, 0xE8C7B756)
    c = _FF(c, d, a, b, x[k + 2], S13, 0x242070DB)
    b = _FF(b, c, d, a, x[k + 3], S14, 0xC1BDCEEE)
    a = _FF(a, b, c, d, x[k + 4], S11, 0xF57C0FAF)
    d = _FF(d, a, b, c, x[k + 5], S12, 0x4787C62A)
    c = _FF(c, d, a, b, x[k + 6], S13, 0xA8304613)
    b = _FF(b, c, d, a, x[k + 7], S14, 0xFD469501)
    a = _FF(a, b, c, d, x[k + 8], S11, 0x698098D8)
    d = _FF(d, a, b, c, x[k + 9], S12, 0x8B44F7AF)
    c = _FF(c, d, a, b, x[k + 10], S13, 0xFFFF5BB1)
    b = _FF(b, c, d, a, x[k + 11], S14, 0x895CD7BE)
    a = _FF(a, b, c, d, x[k + 12], S11, 0x6B901122)
    d = _FF(d, a, b, c, x[k + 13], S12, 0xFD987193)
    c = _FF(c, d, a, b, x[k + 14], S13, 0xA679438E)
    b = _FF(b, c, d, a, x[k + 15], S14, 0x49B40821)
    a = _GG(a, b, c, d, x[k + 1], S21, 0xF61E2562)
    d = _GG(d, a, b, c, x[k + 6], S22, 0xC040B340)
    c = _GG(c, d, a, b, x[k + 11], S23, 0x265E5A51)
    b = _GG(b, c, d, a, x[k + 0], S24, 0xE9B6C7AA)
    a = _GG(a, b, c, d, x[k + 5], S21, 0xD62F105D)
    d = _GG(d, a, b, c, x[k + 10], S22, 0x2441453)
    c = _GG(c, d, a, b, x[k + 15], S23, 0xD8A1E681)
    b = _GG(b, c, d, a, x[k + 4], S24, 0xE7D3FBC8)
    a = _GG(a, b, c, d, x[k + 9], S21, 0x21E1CDE6)
    d = _GG(d, a, b, c, x[k + 14], S22, 0xC33707D6)
    c = _GG(c, d, a, b, x[k + 3], S23, 0xF4D50D87)
    b = _GG(b, c, d, a, x[k + 8], S24, 0x455A14ED)
    a = _GG(a, b, c, d, x[k + 13], S21, 0xA9E3E905)
    d = _GG(d, a, b, c, x[k + 2], S22, 0xFCEFA3F8)
    c = _GG(c, d, a, b, x[k + 7], S23, 0x676F02D9)
    b = _GG(b, c, d, a, x[k + 12], S24, 0x8D2A4C8A)
    a = _HH(a, b, c, d, x[k + 5], S31, 0xFFFA3942)
    d = _HH(d, a, b, c, x[k + 8], S32, 0x8771F681)
    c = _HH(c, d, a, b, x[k + 11], S33, 0x6D9D6122)
    b = _HH(b, c, d, a, x[k + 14], S34, 0xFDE5380C)
    a = _HH(a, b, c, d, x[k + 1], S31, 0xA4BEEA44)
    d = _HH(d, a, b, c, x[k + 4], S32, 0x4BDECFA9)
    c = _HH(c, d, a, b, x[k + 7], S33, 0xF6BB4B60)
    b = _HH(b, c, d, a, x[k + 10], S34, 0xBEBFBC70)
    a = _HH(a, b, c, d, x[k + 13], S31, 0x289B7EC6)
    d = _HH(d, a, b, c, x[k + 0], S32, 0xEAA127FA)
    c = _HH(c, d, a, b, x[k + 3], S33, 0xD4EF3085)
    b = _HH(b, c, d, a, x[k + 6], S34, 0x4881D05)
    a = _HH(a, b, c, d, x[k + 9], S31, 0xD9D4D039)
    d = _HH(d, a, b, c, x[k + 12], S32, 0xE6DB99E5)
    c = _HH(c, d, a, b, x[k + 15], S33, 0x1FA27CF8)
    b = _HH(b, c, d, a, x[k + 2], S34, 0xC4AC5665)
    a = _II(a, b, c, d, x[k + 0], S41, 0xF4292244)
    d = _II(d, a, b, c, x[k + 7], S42, 0x432AFF97)
    c = _II(c, d, a, b, x[k + 14], S43, 0xAB9423A7)
    b = _II(b, c, d, a, x[k + 5], S44, 0xFC93A039)
    a = _II(a, b, c, d, x[k + 12], S41, 0x655B59C3)
    d = _II(d, a, b, c, x[k + 3], S42, 0x8F0CCC92)
    c = _II(c, d, a, b, x[k + 10], S43, 0xFFEFF47D)
    b = _II(b, c, d, a, x[k + 1], S44, 0x85845DD1)
    a = _II(a, b, c, d, x[k + 8], S41, 0x6FA87E4F)
    d = _II(d, a, b, c, x[k + 15], S42, 0xFE2CE6E0)
    c = _II(c, d, a, b, x[k + 6], S43, 0xA3014314)
    b = _II(b, c, d, a, x[k + 13], S44, 0x4E0811A1)
    a = _II(a, b, c, d, x[k + 4], S41, 0xF7537E82)
    d = _II(d, a, b, c, x[k + 11], S42, 0xBD3AF235)
    c = _II(c, d, a, b, x[k + 2], S43, 0x2AD7D2BB)
    b = _II(b, c, d, a, x[k + 9], S44, 0xEB86D391)
    a = _addUnsigned(a, AA)
    b = _addUnsigned(b, BB)
    c = _addUnsigned(c, CC)
    d = _addUnsigned(d, DD)
  }

  var temp = _wordToHex(a) + _wordToHex(b) + _wordToHex(c) + _wordToHex(d)

  return temp.toLowerCase()
}

php.usort = function (inputArr, sorter) {
  //  discuss at: https://locutus.io/php/usort/
  // original by: Brett Zamir (https://brett-zamir.me)
  // improved by: Brett Zamir (https://brett-zamir.me)
  //      note 1: This function deviates from PHP in returning a copy of the array instead
  //      note 1: of acting by reference and returning true; this was necessary because
  //      note 1: IE does not allow deleting and re-adding of properties without caching
  //      note 1: of property position; you can set the ini of "locutus.sortByReference" to true to
  //      note 1: get the PHP behavior, but use this only if you are in an environment
  //      note 1: such as Firefox extensions where for-in iteration order is fixed and true
  //      note 1: property deletion is supported. Note that we intend to implement the PHP
  //      note 1: behavior by default if IE ever does allow it; only gives shallow copy since
  //      note 1: is by reference in PHP anyways
  //   example 1: var $stuff = {d: '3', a: '1', b: '11', c: '4'}
  //   example 1: usort($stuff, function (a, b) { return (a - b) })
  //   example 1: var $result = $stuff
  //   returns 1: {0: '1', 1: '3', 2: '4', 3: '11'}
  const valArr = []
  let k = ''
  let i = 0
  let sortByReference = false
  let populateArr = {}
  if (typeof sorter === 'string') {
    sorter = this[sorter]
  } else if (Object.prototype.toString.call(sorter) === '[object Array]') {
    sorter = this[sorter[0]][sorter[1]]
  }
  const iniVal = (typeof require !== 'undefined' ? require('../info/ini_get')('locutus.sortByReference') : undefined) || 'on'
  sortByReference = iniVal === 'on'
  populateArr = sortByReference ? inputArr : populateArr
  for (k in inputArr) {
    // Get key and value arrays
    if (inputArr.hasOwnProperty(k)) {
      valArr.push(inputArr[k])
      if (sortByReference) {
        delete inputArr[k]
      }
    }
  }
  try {
    valArr.sort(sorter)
  } catch (e) {
    return false
  }
  for (i = 0; i < valArr.length; i++) {
    // Repopulate the old array
    populateArr[i] = valArr[i]
  }
  return sortByReference || populateArr
};

php.array_column = function(input, ColumnKey, IndexKey) { // eslint-disable-line camelcase
  //   discuss at: https://locutus.io/php/array_column/
  //   original by: Enzo Dañobeytía
  //   example 1: array_column([{name: 'Alex', value: 1}, {name: 'Elvis', value: 2}, {name: 'Michael', value: 3}], 'name')
  //   returns 1: {0: "Alex", 1: "Elvis", 2: "Michael"}
  //   example 2: array_column({0: {name: 'Alex', value: 1}, 1: {name: 'Elvis', value: 2}, 2: {name: 'Michael', value: 3}}, 'name')
  //   returns 2: {0: "Alex", 1: "Elvis", 2: "Michael"}
  //   example 3: array_column([{name: 'Alex', value: 1}, {name: 'Elvis', value: 2}, {name: 'Michael', value: 3}], 'name', 'value')
  //   returns 3: {1: "Alex", 2: "Elvis", 3: "Michael"}
  //   example 4: array_column([{name: 'Alex', value: 1}, {name: 'Elvis', value: 2}, {name: 'Michael', value: 3}], null, 'value')
  //   returns 4: {1: {name: 'Alex', value: 1}, 2: {name: 'Elvis', value: 2}, 3: {name: 'Michael', value: 3}}

  if (input !== null && (typeof input === 'object' || Array.isArray(input))) {
    var newarray = [];
    if (typeof input === 'object') {
      let temparray = [];
      for (let key of Object.keys(input)) {
        temparray.push(input[key]);
      }
      input = temparray;
    }
    if (Array.isArray(input)) {
      for (let key of input.keys()) {
        if (IndexKey && input[key][IndexKey]) {
          if (ColumnKey) {
            newarray[input[key][IndexKey]] = input[key][ColumnKey];
          } else {
            newarray[input[key][IndexKey]] = input[key];
          }
        } else {
          if (ColumnKey) {
            newarray.push(input[key][ColumnKey]);
          } else {
            newarray.push(input[key]);
          }
        }
      }
    }
    return Object.assign({}, newarray);
  }
};

php.array_merge = function () { // eslint-disable-line camelcase
  //  discuss at: https://locutus.io/php/array_merge/
  // original by: Brett Zamir (https://brett-zamir.me)
  // bugfixed by: Nate
  // bugfixed by: Brett Zamir (https://brett-zamir.me)
  //    input by: josh
  //   example 1: var $arr1 = {"color": "red", 0: 2, 1: 4}
  //   example 1: var $arr2 = {0: "a", 1: "b", "color": "green", "shape": "trapezoid", 2: 4}
  //   example 1: array_merge($arr1, $arr2)
  //   returns 1: {"color": "green", 0: 2, 1: 4, 2: "a", 3: "b", "shape": "trapezoid", 4: 4}
  //   example 2: var $arr1 = []
  //   example 2: var $arr2 = {1: "data"}
  //   example 2: array_merge($arr1, $arr2)
  //   returns 2: {0: "data"}
  const args = Array.prototype.slice.call(arguments)
  const argl = args.length
  let arg
  const retObj = {}
  let k = ''
  let argil = 0
  let j = 0
  let i = 0
  let ct = 0
  const toStr = Object.prototype.toString
  let retArr = true
  for (i = 0; i < argl; i++) {
    if (toStr.call(args[i]) !== '[object Array]') {
      retArr = false
      break
    }
  }
  if (retArr) {
    retArr = []
    for (i = 0; i < argl; i++) {
      retArr = retArr.concat(args[i])
    }
    return retArr
  }
  for (i = 0, ct = 0; i < argl; i++) {
    arg = args[i]
    if (toStr.call(arg) === '[object Array]') {
      for (j = 0, argil = arg.length; j < argil; j++) {
        retObj[ct++] = arg[j]
      }
    } else {
      for (k in arg) {
        if (arg.hasOwnProperty(k)) {
          if (parseInt(k, 10) + '' === k) {
            retObj[ct++] = arg[k]
          } else {
            retObj[k] = arg[k]
          }
        }
      }
    }
  }
  return retObj
};

php.base64_decode = function (encodedData) {
  //  discuss at: https://locutus.io/php/base64_decode/
  // original by: Tyler Akins (https://rumkin.com)
  // improved by: Thunder.m
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  //    input by: Aman Gupta
  //    input by: Brett Zamir (https://brett-zamir.me)
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  // bugfixed by: Pellentesque Malesuada
  // bugfixed by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Indigo744
  //   example 1: base64_decode('S2V2aW4gdmFuIFpvbm5ldmVsZA==')
  //   returns 1: 'Kevin van Zonneveld'
  //   example 2: base64_decode('YQ==')
  //   returns 2: 'a'
  //   example 3: base64_decode('4pyTIMOgIGxhIG1vZGU=')
  //   returns 3: '✓ à la mode'

  // decodeUTF8string()
  // Internal function to decode properly UTF8 string
  // Adapted from Solution #1 at https://developer.mozilla.org/en-US/docs/Web/API/WindowBase64/Base64_encoding_and_decoding
  const decodeUTF8string__官网原版 = function (str) {
    // Going backwards: from bytestream, to percent-encoding, to original string.
    return decodeURIComponent(
      str
        .split('')
        .map(function (c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
        })
        .join(''),
    )
  };
  // 如果解码失败，返回原始字符，跳过乱码字符（避免内容存在乱码时候无法解码）
  const decodeUTF8string = function (str) {
    // 将字符串转换为字节序列
    const bytes = str.split('').map(c => c.charCodeAt(0));
  
    // 处理字节序列并跳过乱码
    const validBytes = [];
    for (let i = 0; i < bytes.length; i++) {
      if ((bytes[i] & 0x80) === 0) {
        // 1字节字符
        validBytes.push(bytes[i]);
      } else if ((bytes[i] & 0xE0) === 0xC0 && i + 1 < bytes.length && (bytes[i + 1] & 0xC0) === 0x80) {
        // 2字节字符
        validBytes.push(bytes[i], bytes[i + 1]);
        i++; // 跳过下一个字节，因为它已经被处理
      } else if ((bytes[i] & 0xF0) === 0xE0 && i + 2 < bytes.length && (bytes[i + 1] & 0xC0) === 0x80 && (bytes[i + 2] & 0xC0) === 0x80) {
        // 3字节字符
        validBytes.push(bytes[i], bytes[i + 1], bytes[i + 2]);
        i += 2; // 跳过接下来的两个字节
      } else if ((bytes[i] & 0xF8) === 0xF0 && i + 3 < bytes.length && (bytes[i + 1] & 0xC0) === 0x80 && (bytes[i + 2] & 0xC0) === 0x80 && (bytes[i + 3] & 0xC0) === 0x80) {
        // 4字节字符
        validBytes.push(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
        i += 3; // 跳过接下来的三个字节
      }
      // 如果不是有效的UTF-8起始字节，则跳过
    }
  
    // 将有效的字节转换回字符串
    const validStr = validBytes.map(byte => '%' + ('00' + byte.toString(16)).slice(-2)).join('');
  
    // 解码并返回字符串
    return decodeURIComponent(validStr);
  };

  if (typeof window !== 'undefined') {
    if (typeof window.atob !== 'undefined') {
      return decodeUTF8string(window.atob(encodedData))
    }
  } else {
    return new Buffer(encodedData, 'base64').toString('utf-8')
  }

  const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/='
  let o1
  let o2
  let o3
  let h1
  let h2
  let h3
  let h4
  let bits
  let i = 0
  let ac = 0
  let dec = ''
  const tmpArr = []

  if (!encodedData) {
    return encodedData
  }

  encodedData += ''

  do {
    // unpack four hexets into three octets using index points in b64
    h1 = b64.indexOf(encodedData.charAt(i++))
    h2 = b64.indexOf(encodedData.charAt(i++))
    h3 = b64.indexOf(encodedData.charAt(i++))
    h4 = b64.indexOf(encodedData.charAt(i++))

    bits = (h1 << 18) | (h2 << 12) | (h3 << 6) | h4

    o1 = (bits >> 16) & 0xff
    o2 = (bits >> 8) & 0xff
    o3 = bits & 0xff

    if (h3 === 64) {
      tmpArr[ac++] = String.fromCharCode(o1)
    } else if (h4 === 64) {
      tmpArr[ac++] = String.fromCharCode(o1, o2)
    } else {
      tmpArr[ac++] = String.fromCharCode(o1, o2, o3)
    }
  } while (i < encodedData.length)

  dec = tmpArr.join('')

  return decodeUTF8string(dec.replace(/\0+$/, ''))
};

php.base64_encode = function (stringToEncode) {
  //  discuss at: https://locutus.io/php/base64_encode/
  // original by: Tyler Akins (https://rumkin.com)
  // improved by: Bayron Guevara
  // improved by: Thunder.m
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Rafał Kukawski (https://blog.kukawski.pl)
  // bugfixed by: Pellentesque Malesuada
  // improved by: Indigo744
  //   example 1: base64_encode('Kevin van Zonneveld')
  //   returns 1: 'S2V2aW4gdmFuIFpvbm5ldmVsZA=='
  //   example 2: base64_encode('a')
  //   returns 2: 'YQ=='
  //   example 3: base64_encode('✓ à la mode')
  //   returns 3: '4pyTIMOgIGxhIG1vZGU='

  // encodeUTF8string()
  // Internal function to encode properly UTF8 string
  // Adapted from Solution #1 at https://developer.mozilla.org/en-US/docs/Web/API/WindowBase64/Base64_encoding_and_decoding
  const encodeUTF8string = function (str) {
    // first we use encodeURIComponent to get percent-encoded UTF-8,
    // then we convert the percent encodings into raw bytes which
    // can be fed into the base64 encoding algorithm.
    return encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function toSolidBytes(match, p1) {
      return String.fromCharCode('0x' + p1)
    })
  }

  if (typeof window !== 'undefined') {
    if (typeof window.btoa !== 'undefined') {
      return window.btoa(encodeUTF8string(stringToEncode))
    }
  } else {
    return new Buffer(stringToEncode).toString('base64')
  }

  const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/='
  let o1
  let o2
  let o3
  let h1
  let h2
  let h3
  let h4
  let bits
  let i = 0
  let ac = 0
  let enc = ''
  const tmpArr = []

  if (!stringToEncode) {
    return stringToEncode
  }

  stringToEncode = encodeUTF8string(stringToEncode)

  do {
    // pack three octets into four hexets
    o1 = stringToEncode.charCodeAt(i++)
    o2 = stringToEncode.charCodeAt(i++)
    o3 = stringToEncode.charCodeAt(i++)

    bits = (o1 << 16) | (o2 << 8) | o3

    h1 = (bits >> 18) & 0x3f
    h2 = (bits >> 12) & 0x3f
    h3 = (bits >> 6) & 0x3f
    h4 = bits & 0x3f

    // use hexets to index into b64, and append result to encoded string
    tmpArr[ac++] = b64.charAt(h1) + b64.charAt(h2) + b64.charAt(h3) + b64.charAt(h4)
  } while (i < stringToEncode.length)

  enc = tmpArr.join('')

  const r = stringToEncode.length % 3

  return (r ? enc.slice(0, r - 3) : enc) + '==='.slice(r || 3)
};

php.array_map = function (callback) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_map/
  // original by: Andrea Giammarchi (http://webreflection.blogspot.com)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //    input by: thekid
  //      note 1: If the callback is a string (or object, if an array is supplied),
  //      note 1: it can only work if the function name is in the global context
  //   example 1: array_map( function (a){return (a * a * a)}, [1, 2, 3, 4, 5] )
  //   returns 1: [ 1, 8, 27, 64, 125 ]

  var argc = arguments.length
  var argv = arguments
  var obj = null
  var cb = callback
  var j = argv[1].length
  var i = 0
  var k = 1
  var m = 0
  var tmp = []
  var tmpArr = []

  var $global = (typeof window !== 'undefined' ? window : global)

  while (i < j) {
    while (k < argc) {
      tmp[m++] = argv[k++][i]
    }

    m = 0
    k = 1

    if (callback) {
      if (typeof callback === 'string') {
        cb = $global[callback]
      } else if (typeof callback === 'object' && callback.length) {
        obj = typeof callback[0] === 'string' ? $global[callback[0]] : callback[0]
        if (typeof obj === 'undefined') {
          throw new Error('Object not found: ' + callback[0])
        }
        cb = typeof callback[1] === 'string' ? obj[callback[1]] : callback[1]
      }
      tmpArr[i++] = cb.apply(obj, tmp)
    } else {
      tmpArr[i++] = tmp
    }

    tmp = []
  }

  return tmpArr
};


php.array_keys = function (input, searchValue, argStrict) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_keys/
  // original by: Kevin van Zonneveld (http://kvz.io)
  //    input by: Brett Zamir (http://brett-zamir.me)
  //    input by: P
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  // improved by: jd
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: array_keys( {firstname: 'Kevin', surname: 'van Zonneveld'} )
  //   returns 1: [ 'firstname', 'surname' ]
  var search = typeof searchValue !== 'undefined'
  var tmpArr = []
  var strict = !!argStrict
  var include = true
  var key = ''
  for (key in input) {
    if (input.hasOwnProperty(key)) {
      include = true
      if (search) {
        if (strict && input[key] !== searchValue) {
          include = false
        } else if (input[key] !== searchValue) {
          include = false
        }
      }
      if (include) {
        tmpArr[tmpArr.length] = key
      }
    }
  }
  return tmpArr
};


php.in_array = function (needle, haystack, argStrict) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/in_array/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: vlado houba
  // improved by: Jonas Sciangula Street (Joni2Back)
  //    input by: Billy
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  //   example 1: in_array('van', ['Kevin', 'van', 'Zonneveld'])
  //   returns 1: true
  //   example 2: in_array('vlado', {0: 'Kevin', vlado: 'van', 1: 'Zonneveld'})
  //   returns 2: false
  //   example 3: in_array(1, ['1', '2', '3'])
  //   example 3: in_array(1, ['1', '2', '3'], false)
  //   returns 3: true
  //   returns 3: true
  //   example 4: in_array(1, ['1', '2', '3'], true)
  //   returns 4: false
  var key = ''
  var strict = !!argStrict
  // we prevent the double check (strict && arr[key] === ndl) || (!strict && arr[key] === ndl)
  // in just one for, in order to improve the performance
  // deciding wich type of comparation will do before walk array
  if (strict) {
    for (key in haystack) {
      if (haystack[key] === needle) {
        return true
      }
    }
  } else {
    for (key in haystack) {
      if (haystack[key] == needle) { // eslint-disable-line eqeqeq
        return true
      }
    }
  }
  return false
};



php.date = function (format, timestamp) {
  //  discuss at: http://locutus.io/php/date/
  // original by: Carlos R. L. Rodrigues (http://www.jsfromhell.com)
  // original by: gettimeofday
  //    parts by: Peter-Paul Koch (http://www.quirksmode.org/js/beat.html)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: MeEtc (http://yass.meetcweb.com)
  // improved by: Brad Touesnard
  // improved by: Tim Wiel
  // improved by: Bryan Elliott
  // improved by: David Randall
  // improved by: Theriault (https://github.com/Theriault)
  // improved by: Theriault (https://github.com/Theriault)
  // improved by: Brett Zamir (http://brett-zamir.me)
  // improved by: Theriault (https://github.com/Theriault)
  // improved by: Thomas Beaucourt (http://www.webapp.fr)
  // improved by: JT
  // improved by: Theriault (https://github.com/Theriault)
  // improved by: Rafał Kukawski (http://blog.kukawski.pl)
  // improved by: Theriault (https://github.com/Theriault)
  //    input by: Brett Zamir (http://brett-zamir.me)
  //    input by: majak
  //    input by: Alex
  //    input by: Martin
  //    input by: Alex Wilson
  //    input by: Haravikk
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: majak
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  // bugfixed by: omid (http://locutus.io/php/380:380#comment_137122)
  // bugfixed by: Chris (http://www.devotis.nl/)
  //      note 1: Uses global: locutus to store the default timezone
  //      note 1: Although the function potentially allows timezone info
  //      note 1: (see notes), it currently does not set
  //      note 1: per a timezone specified by date_default_timezone_set(). Implementers might use
  //      note 1: $locutus.currentTimezoneOffset and
  //      note 1: $locutus.currentTimezoneDST set by that function
  //      note 1: in order to adjust the dates in this function
  //      note 1: (or our other date functions!) accordingly
  //   example 1: date('H:m:s \\m \\i\\s \\m\\o\\n\\t\\h', 1062402400)
  //   returns 1: '07:09:40 m is month'
  //   example 2: date('F j, Y, g:i a', 1062462400)
  //   returns 2: 'September 2, 2003, 12:26 am'
  //   example 3: date('Y W o', 1062462400)
  //   returns 3: '2003 36 2003'
  //   example 4: var $x = date('Y m d', (new Date()).getTime() / 1000)
  //   example 4: $x = $x + ''
  //   example 4: var $result = $x.length // 2009 01 09
  //   returns 4: 10
  //   example 5: date('W', 1104534000)
  //   returns 5: '52'
  //   example 6: date('B t', 1104534000)
  //   returns 6: '999 31'
  //   example 7: date('W U', 1293750000.82); // 2010-12-31
  //   returns 7: '52 1293750000'
  //   example 8: date('W', 1293836400); // 2011-01-01
  //   returns 8: '52'
  //   example 9: date('W Y-m-d', 1293974054); // 2011-01-02
  //   returns 9: '52 2011-01-02'
  //        test: skip-1 skip-2 skip-5
  var jsdate, f
  // Keep this here (works, but for code commented-out below for file size reasons)
  // var tal= [];
  var txtWords = [
    'Sun', 'Mon', 'Tues', 'Wednes', 'Thurs', 'Fri', 'Satur',
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]
  // trailing backslash -> (dropped)
  // a backslash followed by any character (including backslash) -> the character
  // empty string -> empty string
  var formatChr = /\\?(.?)/gi
  var formatChrCb = function (t, s) {
    return f[t] ? f[t]() : s
  }
  var _pad = function (n, c) {
    n = String(n)
    while (n.length < c) {
      n = '0' + n
    }
    return n
  }
  f = {
    // Day
    d: function () {
      // Day of month w/leading 0; 01..31
      return _pad(f.j(), 2)
    },
    D: function () {
      // Shorthand day name; Mon...Sun
      return f.l()
        .slice(0, 3)
    },
    j: function () {
      // Day of month; 1..31
      return jsdate.getDate()
    },
    l: function () {
      // Full day name; Monday...Sunday
      return txtWords[f.w()] + 'day'
    },
    N: function () {
      // ISO-8601 day of week; 1[Mon]..7[Sun]
      return f.w() || 7
    },
    S: function () {
      // Ordinal suffix for day of month; st, nd, rd, th
      var j = f.j()
      var i = j % 10
      if (i <= 3 && parseInt((j % 100) / 10, 10) === 1) {
        i = 0
      }
      return ['st', 'nd', 'rd'][i - 1] || 'th'
    },
    w: function () {
      // Day of week; 0[Sun]..6[Sat]
      return jsdate.getDay()
    },
    z: function () {
      // Day of year; 0..365
      var a = new Date(f.Y(), f.n() - 1, f.j())
      var b = new Date(f.Y(), 0, 1)
      return Math.round((a - b) / 864e5)
    },
    // Week
    W: function () {
      // ISO-8601 week number
      var a = new Date(f.Y(), f.n() - 1, f.j() - f.N() + 3)
      var b = new Date(a.getFullYear(), 0, 4)
      return _pad(1 + Math.round((a - b) / 864e5 / 7), 2)
    },
    // Month
    F: function () {
      // Full month name; January...December
      return txtWords[6 + f.n()]
    },
    m: function () {
      // Month w/leading 0; 01...12
      return _pad(f.n(), 2)
    },
    M: function () {
      // Shorthand month name; Jan...Dec
      return f.F()
        .slice(0, 3)
    },
    n: function () {
      // Month; 1...12
      return jsdate.getMonth() + 1
    },
    t: function () {
      // Days in month; 28...31
      return (new Date(f.Y(), f.n(), 0))
        .getDate()
    },
    // Year
    L: function () {
      // Is leap year?; 0 or 1
      var j = f.Y()
      return j % 4 === 0 & j % 100 !== 0 | j % 400 === 0
    },
    o: function () {
      // ISO-8601 year
      var n = f.n()
      var W = f.W()
      var Y = f.Y()
      return Y + (n === 12 && W < 9 ? 1 : n === 1 && W > 9 ? -1 : 0)
    },
    Y: function () {
      // Full year; e.g. 1980...2010
      return jsdate.getFullYear()
    },
    y: function () {
      // Last two digits of year; 00...99
      return f.Y()
        .toString()
        .slice(-2)
    },
    // Time
    a: function () {
      // am or pm
      return jsdate.getHours() > 11 ? 'pm' : 'am'
    },
    A: function () {
      // AM or PM
      return f.a()
        .toUpperCase()
    },
    B: function () {
      // Swatch Internet time; 000..999
      var H = jsdate.getUTCHours() * 36e2
      // Hours
      var i = jsdate.getUTCMinutes() * 60
      // Minutes
      // Seconds
      var s = jsdate.getUTCSeconds()
      return _pad(Math.floor((H + i + s + 36e2) / 86.4) % 1e3, 3)
    },
    g: function () {
      // 12-Hours; 1..12
      return f.G() % 12 || 12
    },
    G: function () {
      // 24-Hours; 0..23
      return jsdate.getHours()
    },
    h: function () {
      // 12-Hours w/leading 0; 01..12
      return _pad(f.g(), 2)
    },
    H: function () {
      // 24-Hours w/leading 0; 00..23
      return _pad(f.G(), 2)
    },
    i: function () {
      // Minutes w/leading 0; 00..59
      return _pad(jsdate.getMinutes(), 2)
    },
    s: function () {
      // Seconds w/leading 0; 00..59
      return _pad(jsdate.getSeconds(), 2)
    },
    u: function () {
      // Microseconds; 000000-999000
      return _pad(jsdate.getMilliseconds() * 1000, 6)
    },
    // Timezone
    e: function () {
      // Timezone identifier; e.g. Atlantic/Azores, ...
      // The following works, but requires inclusion of the very large
      // timezone_abbreviations_list() function.
      /*              return that.date_default_timezone_get();
       */
      var msg = 'Not supported (see source code of date() for timezone on how to add support)'
      throw new Error(msg)
    },
    I: function () {
      // DST observed?; 0 or 1
      // Compares Jan 1 minus Jan 1 UTC to Jul 1 minus Jul 1 UTC.
      // If they are not equal, then DST is observed.
      var a = new Date(f.Y(), 0)
      // Jan 1
      var c = Date.UTC(f.Y(), 0)
      // Jan 1 UTC
      var b = new Date(f.Y(), 6)
      // Jul 1
      // Jul 1 UTC
      var d = Date.UTC(f.Y(), 6)
      return ((a - c) !== (b - d)) ? 1 : 0
    },
    O: function () {
      // Difference to GMT in hour format; e.g. +0200
      var tzo = jsdate.getTimezoneOffset()
      var a = Math.abs(tzo)
      return (tzo > 0 ? '-' : '+') + _pad(Math.floor(a / 60) * 100 + a % 60, 4)
    },
    P: function () {
      // Difference to GMT w/colon; e.g. +02:00
      var O = f.O()
      return (O.substr(0, 3) + ':' + O.substr(3, 2))
    },
    T: function () {
      // The following works, but requires inclusion of the very
      // large timezone_abbreviations_list() function.
      /*              var abbr, i, os, _default;
      if (!tal.length) {
        tal = that.timezone_abbreviations_list();
      }
      if ($locutus && $locutus.default_timezone) {
        _default = $locutus.default_timezone;
        for (abbr in tal) {
          for (i = 0; i < tal[abbr].length; i++) {
            if (tal[abbr][i].timezone_id === _default) {
              return abbr.toUpperCase();
            }
          }
        }
      }
      for (abbr in tal) {
        for (i = 0; i < tal[abbr].length; i++) {
          os = -jsdate.getTimezoneOffset() * 60;
          if (tal[abbr][i].offset === os) {
            return abbr.toUpperCase();
          }
        }
      }
      */
      return 'UTC'
    },
    Z: function () {
      // Timezone offset in seconds (-43200...50400)
      return -jsdate.getTimezoneOffset() * 60
    },
    // Full Date/Time
    c: function () {
      // ISO-8601 date.
      return 'Y-m-d\\TH:i:sP'.replace(formatChr, formatChrCb)
    },
    r: function () {
      // RFC 2822
      return 'D, d M Y H:i:s O'.replace(formatChr, formatChrCb)
    },
    U: function () {
      // Seconds since UNIX epoch
      return jsdate / 1000 | 0
    }
  }
  var _date = function (format, timestamp) {
    jsdate = (timestamp === undefined ? new Date() // Not provided
      : (timestamp instanceof Date) ? new Date(timestamp) // JS Date()
      : new Date(timestamp * 1000) // UNIX timestamp (auto-convert to int)
    )
    return format.replace(formatChr, formatChrCb)
  }
  return _date(format, timestamp)
}
php.current = function (arr) {
  //  discuss at: http://locutus.io/php/current/
  // original by: Brett Zamir (http://brett-zamir.me)
  //      note 1: Uses global: locutus to store the array pointer
  //   example 1: var $transport = ['foot', 'bike', 'car', 'plane']
  //   example 1: current($transport)
  //   returns 1: 'foot'
  var $global = (typeof window !== 'undefined' ? window : global)
  $global.$locutus = $global.$locutus || {}
  var $locutus = $global.$locutus
  $locutus.php = $locutus.php || {}
  $locutus.php.pointers = $locutus.php.pointers || []
  var pointers = $locutus.php.pointers
  var indexOf = function (value) {
    for (var i = 0, length = this.length; i < length; i++) {
      if (this[i] === value) {
        return i
      }
    }
    return -1
  }
  if (!pointers.indexOf) {
    pointers.indexOf = indexOf
  }
  if (pointers.indexOf(arr) === -1) {
    pointers.push(arr, 0)
  }
  var arrpos = pointers.indexOf(arr)
  var cursor = pointers[arrpos + 1]
  if (Object.prototype.toString.call(arr) === '[object Array]') {
    return arr[cursor] || false
  }
  var ct = 0
  for (var k in arr) {
    if (ct === cursor) {
      return arr[k]
    }
    ct++
  }
  // Empty
  return false
};

php.array_values = function (input) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_values/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: array_values( {firstname: 'Kevin', surname: 'van Zonneveld'} )
  //   returns 1: [ 'Kevin', 'van Zonneveld' ]
  var tmpArr = []
  var key = ''
  for (key in input) {
    tmpArr[tmpArr.length] = input[key]
  }
  return tmpArr
};
php.array_map = function (callback) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_map/
  // original by: Andrea Giammarchi (http://webreflection.blogspot.com)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //    input by: thekid
  //      note 1: If the callback is a string (or object, if an array is supplied),
  //      note 1: it can only work if the function name is in the global context
  //   example 1: array_map( function (a){return (a * a * a)}, [1, 2, 3, 4, 5] )
  //   returns 1: [ 1, 8, 27, 64, 125 ]
  var argc = arguments.length
  var argv = arguments
  var obj = null
  var cb = callback
  var j = argv[1].length
  var i = 0
  var k = 1
  var m = 0
  var tmp = []
  var tmpArr = []
  var $global = (typeof window !== 'undefined' ? window : global)
  while (i < j) {
    while (k < argc) {
      tmp[m++] = argv[k++][i]
    }
    m = 0
    k = 1
    if (callback) {
      if (typeof callback === 'string') {
        cb = $global[callback]
      } else if (typeof callback === 'object' && callback.length) {
        obj = typeof callback[0] === 'string' ? $global[callback[0]] : callback[0]
        if (typeof obj === 'undefined') {
          throw new Error('Object not found: ' + callback[0])
        }
        cb = typeof callback[1] === 'string' ? obj[callback[1]] : callback[1]
      }
      tmpArr[i++] = cb.apply(obj, tmp)
    } else {
      tmpArr[i++] = tmp
    }
    tmp = []
  }
  return tmpArr
};
php.array_flip = function (trans) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_flip/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Pier Paolo Ramon (http://www.mastersoup.com/)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: array_flip( {a: 1, b: 1, c: 2} )
  //   returns 1: {1: 'b', 2: 'c'}
  var key
  var tmpArr = {}
  for (key in trans) {
    if (!trans.hasOwnProperty(key)) {
      continue
    }
    tmpArr[trans[key]] = key
  }
  return tmpArr
};
php.array_combine = function (keys, values) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_combine/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: array_combine([0,1,2], ['kevin','van','zonneveld'])
  //   returns 1: {0: 'kevin', 1: 'van', 2: 'zonneveld'}
  var newArray = {}
  var i = 0
  // input sanitation
  // Only accept arrays or array-like objects
  // Require arrays to have a count
  if (typeof keys !== 'object') {
    return false
  }
  if (typeof values !== 'object') {
    return false
  }
  if (typeof keys.length !== 'number') {
    return false
  }
  if (typeof values.length !== 'number') {
    return false
  }
  if (!keys.length) {
    return false
  }
  // number of elements does not match
  if (keys.length !== values.length) {
    return false
  }
  for (i = 0; i < keys.length; i++) {
    newArray[keys[i]] = values[i]
  }
  return newArray
};





php.implode = function (glue, pieces) {
  //  discuss at: http://locutus.io/php/implode/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Waldo Malqui Silva (http://waldo.malqui.info)
  // improved by: Itsacon (http://www.itsacon.net/)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  //   example 1: implode(' ', ['Kevin', 'van', 'Zonneveld'])
  //   returns 1: 'Kevin van Zonneveld'
  //   example 2: implode(' ', {first:'Kevin', last: 'van Zonneveld'})
  //   returns 2: 'Kevin van Zonneveld'
  var i = ''
  var retVal = ''
  var tGlue = ''
  if (arguments.length === 1) {
    pieces = glue
    glue = ''
  }
  if (typeof pieces === 'object') {
    if (Object.prototype.toString.call(pieces) === '[object Array]') {
      return pieces.join(glue)
    }
    for (i in pieces) {
      retVal += tGlue + pieces[i]
      tGlue = glue
    }
    return retVal
  }
  return pieces
};

php.intval = function (mixedVar, base) {
  //  discuss at: http://locutus.io/php/intval/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: stensi
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  // bugfixed by: Rafał Kukawski (http://blog.kukawski.pl)
  //    input by: Matteo
  //   example 1: intval('Kevin van Zonneveld')
  //   returns 1: 0
  //   example 2: intval(4.2)
  //   returns 2: 4
  //   example 3: intval(42, 8)
  //   returns 3: 42
  //   example 4: intval('09')
  //   returns 4: 9
  //   example 5: intval('1e', 16)
  //   returns 5: 30
  var tmp
  var type = typeof mixedVar
  if (type === 'boolean') {
    return +mixedVar
  } else if (type === 'string') {
    tmp = parseInt(mixedVar, base || 10)
    return (isNaN(tmp) || !isFinite(tmp)) ? 0 : tmp
  } else if (type === 'number' && isFinite(mixedVar)) {
    return mixedVar | 0
  } else {
    return 0
  }
};
php.isset = function () {
  //  discuss at: http://locutus.io/php/isset/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: FremyCompany
  // improved by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Rafał Kukawski (http://blog.kukawski.pl)
  //   example 1: isset( undefined, true)
  //   returns 1: false
  //   example 2: isset( 'Kevin van Zonneveld' )
  //   returns 2: true
  var a = arguments
  var l = a.length
  var i = 0
  var undef
  if (l === 0) {
    throw new Error('Empty isset')
  }
  while (i !== l) {
    if (a[i] === undef || a[i] === null) {
      return false
    }
    i++
  }
  return true
};
php.count = function (mixedVar, mode) {
  //  discuss at: http://locutus.io/php/count/
  // original by: Kevin van Zonneveld (http://kvz.io)
  //    input by: Waldo Malqui Silva (http://waldo.malqui.info)
  //    input by: merabi
  // bugfixed by: Soren Hansen
  // bugfixed by: Olivier Louvignes (http://mg-crea.com/)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: count([[0,0],[0,-4]], 'COUNT_RECURSIVE')
  //   returns 1: 6
  //   example 2: count({'one' : [1,2,3,4,5]}, 'COUNT_RECURSIVE')
  //   returns 2: 6
  var key
  var cnt = 0
  if (mixedVar === null || typeof mixedVar === 'undefined') {
    return 0
  } else if (mixedVar.constructor !== Array && mixedVar.constructor !== Object) {
    return 1
  }
  if (mode === 'COUNT_RECURSIVE') {
    mode = 1
  }
  if (mode !== 1) {
    mode = 0
  }
  for (key in mixedVar) {
    if (mixedVar.hasOwnProperty(key)) {
      cnt++
      if (mode === 1 && mixedVar[key] &&
        (mixedVar[key].constructor === Array ||
          mixedVar[key].constructor === Object)) {
        cnt += count(mixedVar[key], 1)
      }
    }
  }
  return cnt
};
php.round = function (value, precision, mode) {
  //  discuss at: http://locutus.io/php/round/
  // original by: Philip Peterson
  //  revised by: Onno Marsman (https://twitter.com/onnomarsman)
  //  revised by: T.Wild
  //  revised by: Rafał Kukawski (http://blog.kukawski.pl)
  //    input by: Greenseed
  //    input by: meo
  //    input by: William
  //    input by: Josep Sanz (http://www.ws3.es/)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  //      note 1: Great work. Ideas for improvement:
  //      note 1: - code more compliant with developer guidelines
  //      note 1: - for implementing PHP constant arguments look at
  //      note 1: the pathinfo() function, it offers the greatest
  //      note 1: flexibility & compatibility possible
  //   example 1: round(1241757, -3)
  //   returns 1: 1242000
  //   example 2: round(3.6)
  //   returns 2: 4
  //   example 3: round(2.835, 2)
  //   returns 3: 2.84
  //   example 4: round(1.1749999999999, 2)
  //   returns 4: 1.17
  //   example 5: round(58551.799999999996, 2)
  //   returns 5: 58551.8
  var m, f, isHalf, sgn // helper variables
  // making sure precision is integer
  precision |= 0
  m = Math.pow(10, precision)
  value *= m
  // sign of the number
  sgn = (value > 0) | -(value < 0)
  isHalf = value % 1 === 0.5 * sgn
  f = Math.floor(value)
  if (isHalf) {
    switch (mode) {
      case 'PHP_ROUND_HALF_DOWN':
      // rounds .5 toward zero
        value = f + (sgn < 0)
        break
      case 'PHP_ROUND_HALF_EVEN':
      // rouds .5 towards the next even integer
        value = f + (f % 2 * sgn)
        break
      case 'PHP_ROUND_HALF_ODD':
      // rounds .5 towards the next odd integer
        value = f + !(f % 2)
        break
      default:
      // rounds .5 away from zero
        value = f + (sgn > 0)
    }
  }
  return (isHalf ? value : Math.round(value)) / m
};
php.array_sum = function (array) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_sum/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Nate
  // bugfixed by: Gilbert
  // improved by: David Pilia (http://www.beteck.it/)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: array_sum([4, 9, 182.6])
  //   returns 1: 195.6
  //   example 2: var $total = []
  //   example 2: var $index = 0.1
  //   example 2: for (var $y = 0; $y < 12; $y++){ $total[$y] = $y + $index }
  //   example 2: array_sum($total)
  //   returns 2: 67.2
  var key
  var sum = 0
  // input sanitation
  if (typeof array !== 'object') {
    return null
  }
  for (key in array) {
    if (!isNaN(parseFloat(array[key]))) {
      sum += parseFloat(array[key])
    }
  }
  return sum
};
php.array_unique = function (inputArr) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_unique/
  // original by: Carlos R. L. Rodrigues (http://www.jsfromhell.com)
  //    input by: duncan
  //    input by: Brett Zamir (http://brett-zamir.me)
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Nate
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  // improved by: Michael Grier
  //      note 1: The second argument, sort_flags is not implemented;
  //      note 1: also should be sorted (asort?) first according to docs
  //   example 1: array_unique(['Kevin','Kevin','van','Zonneveld','Kevin'])
  //   returns 1: {0: 'Kevin', 2: 'van', 3: 'Zonneveld'}
  //   example 2: array_unique({'a': 'green', 0: 'red', 'b': 'green', 1: 'blue', 2: 'red'})
  //   returns 2: {a: 'green', 0: 'red', 1: 'blue'}
  var key = ''
  var tmpArr2 = {}
  var val = ''
  var _arraySearch = function (needle, haystack) {
    var fkey = ''
    for (fkey in haystack) {
      if (haystack.hasOwnProperty(fkey)) {
        if ((haystack[fkey] + '') === (needle + '')) {
          return fkey
        }
      }
    }
    return false
  }
  for (key in inputArr) {
    if (inputArr.hasOwnProperty(key)) {
      val = inputArr[key]
      if (_arraySearch(val, tmpArr2) === false) {
        tmpArr2[key] = val
      }
    }
  }
  return tmpArr2
};


php.max = function () {
  //  discuss at: http://locutus.io/php/max/
  // original by: Onno Marsman (https://twitter.com/onnomarsman)
  //  revised by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Jack
  //      note 1: Long code cause we're aiming for maximum PHP compatibility
  //   example 1: max(1, 3, 5, 6, 7)
  //   returns 1: 7
  //   example 2: max([2, 4, 5])
  //   returns 2: 5
  //   example 3: max(0, 'hello')
  //   returns 3: 0
  //   example 4: max('hello', 0)
  //   returns 4: 'hello'
  //   example 5: max(-1, 'hello')
  //   returns 5: 'hello'
  //   example 6: max([2, 4, 8], [2, 5, 7])
  //   returns 6: [2, 5, 7]
  var ar
  var retVal
  var i = 0
  var n = 0
  var argv = arguments
  var argc = argv.length
  var _obj2Array = function (obj) {
    if (Object.prototype.toString.call(obj) === '[object Array]') {
      return obj
    } else {
      var ar = []
      for (var i in obj) {
        if (obj.hasOwnProperty(i)) {
          ar.push(obj[i])
        }
      }
      return ar
    }
  }
  var _compare = function (current, next) {
    var i = 0
    var n = 0
    var tmp = 0
    var nl = 0
    var cl = 0
    if (current === next) {
      return 0
    } else if (typeof current === 'object') {
      if (typeof next === 'object') {
        current = _obj2Array(current)
        next = _obj2Array(next)
        cl = current.length
        nl = next.length
        if (nl > cl) {
          return 1
        } else if (nl < cl) {
          return -1
        }
        for (i = 0, n = cl; i < n; ++i) {
          tmp = _compare(current[i], next[i])
          if (tmp === 1) {
            return 1
          } else if (tmp === -1) {
            return -1
          }
        }
        return 0
      }
      return -1
    } else if (typeof next === 'object') {
      return 1
    } else if (isNaN(next) && !isNaN(current)) {
      if (current === 0) {
        return 0
      }
      return (current < 0 ? 1 : -1)
    } else if (isNaN(current) && !isNaN(next)) {
      if (next === 0) {
        return 0
      }
      return (next > 0 ? 1 : -1)
    }
    if (next === current) {
      return 0
    }
    return (next > current ? 1 : -1)
  }
  if (argc === 0) {
    throw new Error('At least one value should be passed to max()')
  } else if (argc === 1) {
    if (typeof argv[0] === 'object') {
      ar = _obj2Array(argv[0])
    } else {
      throw new Error('Wrong parameter count for max()')
    }
    if (ar.length === 0) {
      throw new Error('Array must contain at least one element for max()')
    }
  } else {
    ar = argv
  }
  retVal = ar[0]
  for (i = 1, n = ar.length; i < n; ++i) {
    if (_compare(retVal, ar[i]) === 1) {
      retVal = ar[i]
    }
  }
  return retVal
};
php.min = function () {
  //  discuss at: http://locutus.io/php/min/
  // original by: Onno Marsman (https://twitter.com/onnomarsman)
  //  revised by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Jack
  //      note 1: Long code cause we're aiming for maximum PHP compatibility
  //   example 1: min(1, 3, 5, 6, 7)
  //   returns 1: 1
  //   example 2: min([2, 4, 5])
  //   returns 2: 2
  //   example 3: min(0, 'hello')
  //   returns 3: 0
  //   example 4: min('hello', 0)
  //   returns 4: 'hello'
  //   example 5: min(-1, 'hello')
  //   returns 5: -1
  //   example 6: min([2, 4, 8], [2, 5, 7])
  //   returns 6: [2, 4, 8]
  var ar
  var retVal
  var i = 0
  var n = 0
  var argv = arguments
  var argc = argv.length
  var _obj2Array = function (obj) {
    if (Object.prototype.toString.call(obj) === '[object Array]') {
      return obj
    }
    var ar = []
    for (var i in obj) {
      if (obj.hasOwnProperty(i)) {
        ar.push(obj[i])
      }
    }
    return ar
  }
  var _compare = function (current, next) {
    var i = 0
    var n = 0
    var tmp = 0
    var nl = 0
    var cl = 0
    if (current === next) {
      return 0
    } else if (typeof current === 'object') {
      if (typeof next === 'object') {
        current = _obj2Array(current)
        next = _obj2Array(next)
        cl = current.length
        nl = next.length
        if (nl > cl) {
          return 1
        } else if (nl < cl) {
          return -1
        }
        for (i = 0, n = cl; i < n; ++i) {
          tmp = _compare(current[i], next[i])
          if (tmp === 1) {
            return 1
          } else if (tmp === -1) {
            return -1
          }
        }
        return 0
      }
      return -1
    } else if (typeof next === 'object') {
      return 1
    } else if (isNaN(next) && !isNaN(current)) {
      if (current === 0) {
        return 0
      }
      return (current < 0 ? 1 : -1)
    } else if (isNaN(current) && !isNaN(next)) {
      if (next === 0) {
        return 0
      }
      return (next > 0 ? 1 : -1)
    }
    if (next === current) {
      return 0
    }
    return (next > current ? 1 : -1)
  }
  if (argc === 0) {
    throw new Error('At least one value should be passed to min()')
  } else if (argc === 1) {
    if (typeof argv[0] === 'object') {
      ar = _obj2Array(argv[0])
    } else {
      throw new Error('Wrong parameter count for min()')
    }
    if (ar.length === 0) {
      throw new Error('Array must contain at least one element for min()')
    }
  } else {
    ar = argv
  }
  retVal = ar[0]
  for (i = 1, n = ar.length; i < n; ++i) {
    if (_compare(retVal, ar[i]) === -1) {
      retVal = ar[i]
    }
  }
  return retVal
};
php.time = function () {
  //  discuss at: http://locutus.io/php/time/
  // original by: GeekFG (http://geekfg.blogspot.com)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: metjay
  // improved by: HKM
  //   example 1: var $timeStamp = time()
  //   example 1: var $result = $timeStamp > 1000000000 && $timeStamp < 2000000000
  //   returns 1: true
  return Math.floor(new Date().getTime() / 1000)
};
php.strtotime = function (text, now) {
  //  discuss at: http://locutus.io/php/strtotime/
  // original by: Caio Ariede (http://caioariede.com)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Caio Ariede (http://caioariede.com)
  // improved by: A. Matías Quezada (http://amatiasq.com)
  // improved by: preuter
  // improved by: Brett Zamir (http://brett-zamir.me)
  // improved by: Mirko Faber
  //    input by: David
  // bugfixed by: Wagner B. Soares
  // bugfixed by: Artur Tchernychev
  // bugfixed by: Stephan Bösch-Plepelits (http://github.com/plepe)
  //      note 1: Examples all have a fixed timestamp to prevent
  //      note 1: tests to fail because of variable time(zones)
  //   example 1: strtotime('+1 day', 1129633200)
  //   returns 1: 1129719600
  //   example 2: strtotime('+1 week 2 days 4 hours 2 seconds', 1129633200)
  //   returns 2: 1130425202
  //   example 3: strtotime('last month', 1129633200)
  //   returns 3: 1127041200
  //   example 4: strtotime('2009-05-04 08:30:00 GMT')
  //   returns 4: 1241425800
  //   example 5: strtotime('2009-05-04 08:30:00+00')
  //   returns 5: 1241425800
  //   example 6: strtotime('2009-05-04 08:30:00+02:00')
  //   returns 6: 1241418600
  //   example 7: strtotime('2009-05-04T08:30:00Z')
  //   returns 7: 1241425800
  var parsed
  var match
  var today
  var year
  var date
  var days
  var ranges
  var len
  var times
  var regex
  var i
  var fail = false
  if (!text) {
    return fail
  }
  // Unecessary spaces
  text = text.replace(/^\s+|\s+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\t\r\n]/g, '')
    .toLowerCase()
  // in contrast to php, js Date.parse function interprets:
  // dates given as yyyy-mm-dd as in timezone: UTC,
  // dates with "." or "-" as MDY instead of DMY
  // dates with two-digit years differently
  // etc...etc...
  // ...therefore we manually parse lots of common date formats
  var pattern = new RegExp([
    '^(\\d{1,4})',
    '([\\-\\.\\/:])',
    '(\\d{1,2})',
    '([\\-\\.\\/:])',
    '(\\d{1,4})',
    '(?:\\s(\\d{1,2}):(\\d{2})?:?(\\d{2})?)?',
    '(?:\\s([A-Z]+)?)?$'
  ].join(''))
  match = text.match(pattern)
  if (match && match[2] === match[4]) {
    if (match[1] > 1901) {
      switch (match[2]) {
        case '-':
          // YYYY-M-D
          if (match[3] > 12 || match[5] > 31) {
            return fail
          }
          return new Date(match[1], parseInt(match[3], 10) - 1, match[5],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
        case '.':
          // YYYY.M.D is not parsed by strtotime()
          return fail
        case '/':
          // YYYY/M/D
          if (match[3] > 12 || match[5] > 31) {
            return fail
          }
          return new Date(match[1], parseInt(match[3], 10) - 1, match[5],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
      }
    } else if (match[5] > 1901) {
      switch (match[2]) {
        case '-':
          // D-M-YYYY
          if (match[3] > 12 || match[1] > 31) {
            return fail
          }
          return new Date(match[5], parseInt(match[3], 10) - 1, match[1],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
        case '.':
          // D.M.YYYY
          if (match[3] > 12 || match[1] > 31) {
            return fail
          }
          return new Date(match[5], parseInt(match[3], 10) - 1, match[1],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
        case '/':
          // M/D/YYYY
          if (match[1] > 12 || match[3] > 31) {
            return fail
          }
          return new Date(match[5], parseInt(match[1], 10) - 1, match[3],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
      }
    } else {
      switch (match[2]) {
        case '-':
          // YY-M-D
          if (match[3] > 12 || match[5] > 31 || (match[1] < 70 && match[1] > 38)) {
            return fail
          }
          year = match[1] >= 0 && match[1] <= 38 ? +match[1] + 2000 : match[1]
          return new Date(year, parseInt(match[3], 10) - 1, match[5],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
        case '.':
          // D.M.YY or H.MM.SS
          if (match[5] >= 70) {
            // D.M.YY
            if (match[3] > 12 || match[1] > 31) {
              return fail
            }
            return new Date(match[5], parseInt(match[3], 10) - 1, match[1],
            match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
          }
          if (match[5] < 60 && !match[6]) {
            // H.MM.SS
            if (match[1] > 23 || match[3] > 59) {
              return fail
            }
            today = new Date()
            return new Date(today.getFullYear(), today.getMonth(), today.getDate(),
            match[1] || 0, match[3] || 0, match[5] || 0, match[9] || 0) / 1000
          }
          // invalid format, cannot be parsed
          return fail
        case '/':
          // M/D/YY
          if (match[1] > 12 || match[3] > 31 || (match[5] < 70 && match[5] > 38)) {
            return fail
          }
          year = match[5] >= 0 && match[5] <= 38 ? +match[5] + 2000 : match[5]
          return new Date(year, parseInt(match[1], 10) - 1, match[3],
          match[6] || 0, match[7] || 0, match[8] || 0, match[9] || 0) / 1000
        case ':':
          // HH:MM:SS
          if (match[1] > 23 || match[3] > 59 || match[5] > 59) {
            return fail
          }
          today = new Date()
          return new Date(today.getFullYear(), today.getMonth(), today.getDate(),
          match[1] || 0, match[3] || 0, match[5] || 0) / 1000
      }
    }
  }
  // other formats and "now" should be parsed by Date.parse()
  if (text === 'now') {
    return now === null || isNaN(now)
      ? new Date().getTime() / 1000 | 0
      : now | 0
  }
  if (!isNaN(parsed = Date.parse(text))) {
    return parsed / 1000 | 0
  }
  // Browsers !== Chrome have problems parsing ISO 8601 date strings, as they do
  // not accept lower case characters, space, or shortened time zones.
  // Therefore, fix these problems and try again.
  // Examples:
  //   2015-04-15 20:33:59+02
  //   2015-04-15 20:33:59z
  //   2015-04-15t20:33:59+02:00
  pattern = new RegExp([
    '^([0-9]{4}-[0-9]{2}-[0-9]{2})',
    '[ t]',
    '([0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?)',
    '([\\+-][0-9]{2}(:[0-9]{2})?|z)'
  ].join(''))
  match = text.match(pattern)
  if (match) {
    // @todo: time zone information
    if (match[4] === 'z') {
      match[4] = 'Z'
    } else if (match[4].match(/^([+-][0-9]{2})$/)) {
      match[4] = match[4] + ':00'
    }
    if (!isNaN(parsed = Date.parse(match[1] + 'T' + match[2] + match[4]))) {
      return parsed / 1000 | 0
    }
  }
  date = now ? new Date(now * 1000) : new Date()
  days = {
    'sun': 0,
    'mon': 1,
    'tue': 2,
    'wed': 3,
    'thu': 4,
    'fri': 5,
    'sat': 6
  }
  ranges = {
    'yea': 'FullYear',
    'mon': 'Month',
    'day': 'Date',
    'hou': 'Hours',
    'min': 'Minutes',
    'sec': 'Seconds'
  }
  function lastNext (type, range, modifier) {
    var diff
    var day = days[range]
    if (typeof day !== 'undefined') {
      diff = day - date.getDay()
      if (diff === 0) {
        diff = 7 * modifier
      } else if (diff > 0 && type === 'last') {
        diff -= 7
      } else if (diff < 0 && type === 'next') {
        diff += 7
      }
      date.setDate(date.getDate() + diff)
    }
  }
  function process (val) {
    // @todo: Reconcile this with regex using \s, taking into account
    // browser issues with split and regexes
    var splt = val.split(' ')
    var type = splt[0]
    var range = splt[1].substring(0, 3)
    var typeIsNumber = /\d+/.test(type)
    var ago = splt[2] === 'ago'
    var num = (type === 'last' ? -1 : 1) * (ago ? -1 : 1)
    if (typeIsNumber) {
      num *= parseInt(type, 10)
    }
    if (ranges.hasOwnProperty(range) && !splt[1].match(/^mon(day|\.)?$/i)) {
      return date['set' + ranges[range]](date['get' + ranges[range]]() + num)
    }
    if (range === 'wee') {
      return date.setDate(date.getDate() + (num * 7))
    }
    if (type === 'next' || type === 'last') {
      lastNext(type, range, num)
    } else if (!typeIsNumber) {
      return false
    }
    return true
  }
  times = '(years?|months?|weeks?|days?|hours?|minutes?|min|seconds?|sec' +
    '|sunday|sun\\.?|monday|mon\\.?|tuesday|tue\\.?|wednesday|wed\\.?' +
    '|thursday|thu\\.?|friday|fri\\.?|saturday|sat\\.?)'
  regex = '([+-]?\\d+\\s' + times + '|' + '(last|next)\\s' + times + ')(\\sago)?'
  match = text.match(new RegExp(regex, 'gi'))
  if (!match) {
    return fail
  }
  for (i = 0, len = match.length; i < len; i++) {
    if (!process(match[i])) {
      return fail
    }
  }
  return (date.getTime() / 1000)
};
php.substr = function (str, start, len) {
  //  discuss at: http://locutus.io/php/substr/
  // original by: Martijn Wieringa
  // bugfixed by: T.Wild
  // improved by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //  revised by: Theriault (https://github.com/Theriault)
  //      note 1: Handles rare Unicode characters if 'unicode.semantics' ini (PHP6) is set to 'on'
  //   example 1: substr('abcdef', 0, -1)
  //   returns 1: 'abcde'
  //   example 2: substr(2, 0, -6)
  //   returns 2: false
  //   example 3: ini_set('unicode.semantics', 'on')
  //   example 3: substr('a\uD801\uDC00', 0, -1)
  //   returns 3: 'a'
  //   example 4: ini_set('unicode.semantics', 'on')
  //   example 4: substr('a\uD801\uDC00', 0, 2)
  //   returns 4: 'a\uD801\uDC00'
  //   example 5: ini_set('unicode.semantics', 'on')
  //   example 5: substr('a\uD801\uDC00', -1, 1)
  //   returns 5: '\uD801\uDC00'
  //   example 6: ini_set('unicode.semantics', 'on')
  //   example 6: substr('a\uD801\uDC00z\uD801\uDC00', -3, 2)
  //   returns 6: '\uD801\uDC00z'
  //   example 7: ini_set('unicode.semantics', 'on')
  //   example 7: substr('a\uD801\uDC00z\uD801\uDC00', -3, -1)
  //   returns 7: '\uD801\uDC00z'
  //        test: skip-3 skip-4 skip-5 skip-6 skip-7
  str += ''
  var end = str.length
  var iniVal = (typeof require !== 'undefined' ? require('../info/ini_get')('unicode.emantics') : undefined) || 'off'
  if (iniVal === 'off') {
    // assumes there are no non-BMP characters;
    // if there may be such characters, then it is best to turn it on (critical in true XHTML/XML)
    if (start < 0) {
      start += end
    }
    if (typeof len !== 'undefined') {
      if (len < 0) {
        end = len + end
      } else {
        end = len + start
      }
    }
    // PHP returns false if start does not fall within the string.
    // PHP returns false if the calculated end comes before the calculated start.
    // PHP returns an empty string if start and end are the same.
    // Otherwise, PHP returns the portion of the string from start to end.
    if (start >= str.length || start < 0 || start > end) {
      return false
    }
    return str.slice(start, end)
  }
  // Full-blown Unicode including non-Basic-Multilingual-Plane characters
  var i = 0
  var allBMP = true
  var es = 0
  var el = 0
  var se = 0
  var ret = ''
  for (i = 0; i < str.length; i++) {
    if (/[\uD800-\uDBFF]/.test(str.charAt(i)) && /[\uDC00-\uDFFF]/.test(str.charAt(i + 1))) {
      allBMP = false
      break
    }
  }
  if (!allBMP) {
    if (start < 0) {
      for (i = end - 1, es = (start += end); i >= es; i--) {
        if (/[\uDC00-\uDFFF]/.test(str.charAt(i)) && /[\uD800-\uDBFF]/.test(str.charAt(i - 1))) {
          start--
          es--
        }
      }
    } else {
      var surrogatePairs = /[\uD800-\uDBFF][\uDC00-\uDFFF]/g
      while ((surrogatePairs.exec(str)) !== null) {
        var li = surrogatePairs.lastIndex
        if (li - 2 < start) {
          start++
        } else {
          break
        }
      }
    }
    if (start >= end || start < 0) {
      return false
    }
    if (len < 0) {
      for (i = end - 1, el = (end += len); i >= el; i--) {
        if (/[\uDC00-\uDFFF]/.test(str.charAt(i)) && /[\uD800-\uDBFF]/.test(str.charAt(i - 1))) {
          end--
          el--
        }
      }
      if (start > end) {
        return false
      }
      return str.slice(start, end)
    } else {
      se = start + len
      for (i = start; i < se; i++) {
        ret += str.charAt(i)
        if (/[\uD800-\uDBFF]/.test(str.charAt(i)) && /[\uDC00-\uDFFF]/.test(str.charAt(i + 1))) {
          // Go one further, since one of the "characters" is part of a surrogate pair
          se++
        }
      }
      return ret
    }
  }
};

php.is_int = function (mixedVar) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/is_int/
  // original by: Alex
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: WebDevHobo (http://webdevhobo.blogspot.com/)
  // improved by: Rafał Kukawski (http://blog.kukawski.pl)
  //  revised by: Matt Bradley
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  //      note 1: 1.0 is simplified to 1 before it can be accessed by the function, this makes
  //      note 1: it different from the PHP implementation. We can't fix this unfortunately.
  //   example 1: is_int(23)
  //   returns 1: true
  //   example 2: is_int('23')
  //   returns 2: false
  //   example 3: is_int(23.5)
  //   returns 3: false
  //   example 4: is_int(true)
  //   returns 4: false
  return mixedVar === +mixedVar && isFinite(mixedVar) && !(mixedVar % 1)
};

php.array_slice = function (arr, offst, lgth, preserveKeys) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_slice/
  // original by: Brett Zamir (http://brett-zamir.me)
  //    input by: Brett Zamir (http://brett-zamir.me)
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  //      note 1: Relies on is_int because !isNaN accepts floats
  //   example 1: array_slice(["a", "b", "c", "d", "e"], 2, -1)
  //   returns 1: [ 'c', 'd' ]
  //   example 2: array_slice(["a", "b", "c", "d", "e"], 2, -1, true)
  //   returns 2: {2: 'c', 3: 'd'}
  var isInt = php.is_int;
  /*
    if ('callee' in arr && 'length' in arr) {
      arr = Array.prototype.slice.call(arr);
    }
  */
  var key = ''
  if (Object.prototype.toString.call(arr) !== '[object Array]' || (preserveKeys && offst !== 0)) {
    // Assoc. array as input or if required as output
    var lgt = 0
    var newAssoc = {}
    for (key in arr) {
      lgt += 1
      newAssoc[key] = arr[key]
    }
    arr = newAssoc
    offst = (offst < 0) ? lgt + offst : offst
    lgth = lgth === undefined ? lgt : (lgth < 0) ? lgt + lgth - offst : lgth
    var assoc = {}
    var start = false
    var it = -1
    var arrlgth = 0
    var noPkIdx = 0
    for (key in arr) {
      ++it
      if (arrlgth >= lgth) {
        break
      }
      if (it === offst) {
        start = true
      }
      if (!start) {
        continue
      }++arrlgth
      if (isInt(key) && !preserveKeys) {
        assoc[noPkIdx++] = arr[key]
      } else {
        assoc[key] = arr[key]
      }
    }
    // Make as array-like object (though length will not be dynamic)
    // assoc.length = arrlgth;
    return assoc
  }
  if (lgth === undefined) {
    return arr.slice(offst)
  } else if (lgth >= 0) {
    return arr.slice(offst, offst + lgth)
  } else {
    return arr.slice(offst, lgth)
  }
};
php.str_replace = function (search, replace, subject, countObj) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/str_replace/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Gabriel Paderni
  // improved by: Philip Peterson
  // improved by: Simon Willison (http://simonwillison.net)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //  revised by: Jonas Raoni Soares Silva (http://www.jsfromhell.com)
  // bugfixed by: Anton Ongson
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Oleg Eremeev
  // bugfixed by: Glen Arason (http://CanadianDomainRegistry.ca)
  // bugfixed by: Glen Arason (http://CanadianDomainRegistry.ca)
  //    input by: Onno Marsman (https://twitter.com/onnomarsman)
  //    input by: Brett Zamir (http://brett-zamir.me)
  //    input by: Oleg Eremeev
  //      note 1: The countObj parameter (optional) if used must be passed in as a
  //      note 1: object. The count will then be written by reference into it's `value` property
  //   example 1: str_replace(' ', '.', 'Kevin van Zonneveld')
  //   returns 1: 'Kevin.van.Zonneveld'
  //   example 2: str_replace(['{name}', 'l'], ['hello', 'm'], '{name}, lars')
  //   returns 2: 'hemmo, mars'
  //   example 3: str_replace(Array('S','F'),'x','ASDFASDF')
  //   returns 3: 'AxDxAxDx'
  //   example 4: var countObj = {}
  //   example 4: str_replace(['A','D'], ['x','y'] , 'ASDFASDF' , countObj)
  //   example 4: var $result = countObj.value
  //   returns 4: 4
  var i = 0
  var j = 0
  var temp = ''
  var repl = ''
  var sl = 0
  var fl = 0
  var f = [].concat(search)
  var r = [].concat(replace)
  var s = subject
  var ra = Object.prototype.toString.call(r) === '[object Array]'
  var sa = Object.prototype.toString.call(s) === '[object Array]'
  s = [].concat(s)
  var $global = (typeof window !== 'undefined' ? window : global)
  $global.$locutus = $global.$locutus || {}
  var $locutus = $global.$locutus
  $locutus.php = $locutus.php || {}
  if (typeof (search) === 'object' && typeof (replace) === 'string') {
    temp = replace
    replace = []
    for (i = 0; i < search.length; i += 1) {
      replace[i] = temp
    }
    temp = ''
    r = [].concat(replace)
    ra = Object.prototype.toString.call(r) === '[object Array]'
  }
  if (typeof countObj !== 'undefined') {
    countObj.value = 0
  }
  for (i = 0, sl = s.length; i < sl; i++) {
    if (s[i] === '') {
      continue
    }
    for (j = 0, fl = f.length; j < fl; j++) {
      temp = s[i] + ''
      repl = ra ? (r[j] !== undefined ? r[j] : '') : r[0]
      s[i] = (temp).split(f[j]).join(repl)
      if (typeof countObj !== 'undefined') {
        countObj.value += ((temp.split(f[j])).length - 1)
      }
    }
  }
  return sa ? s : s[0]
};

php.strlen = function (string) {
  //  discuss at: http://locutus.io/php/strlen/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Sakimori
  // improved by: Kevin van Zonneveld (http://kvz.io)
  //    input by: Kirk Strobeck
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  //  revised by: Brett Zamir (http://brett-zamir.me)
  //      note 1: May look like overkill, but in order to be truly faithful to handling all Unicode
  //      note 1: characters and to this function in PHP which does not count the number of bytes
  //      note 1: but counts the number of characters, something like this is really necessary.
  //   example 1: strlen('Kevin van Zonneveld')
  //   returns 1: 19
  //   example 2: ini_set('unicode.semantics', 'on')
  //   example 2: strlen('A\ud87e\udc04Z')
  //   returns 2: 3
  var str = string + ''
  var iniVal = (typeof require !== 'undefined' ? require('../info/ini_get')('unicode.semantics') : undefined) || 'off'
  if (iniVal === 'off') {
    return str.length
  }
  var i = 0
  var lgth = 0
  var getWholeChar = function (str, i) {
    var code = str.charCodeAt(i)
    var next = ''
    var prev = ''
    if (code >= 0xD800 && code <= 0xDBFF) {
      // High surrogate (could change last hex to 0xDB7F to
      // treat high private surrogates as single characters)
      if (str.length <= (i + 1)) {
        throw new Error('High surrogate without following low surrogate')
      }
      next = str.charCodeAt(i + 1)
      if (next < 0xDC00 || next > 0xDFFF) {
        throw new Error('High surrogate without following low surrogate')
      }
      return str.charAt(i) + str.charAt(i + 1)
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      // Low surrogate
      if (i === 0) {
        throw new Error('Low surrogate without preceding high surrogate')
      }
      prev = str.charCodeAt(i - 1)
      if (prev < 0xD800 || prev > 0xDBFF) {
        // (could change last hex to 0xDB7F to treat high private surrogates
        // as single characters)
        throw new Error('Low surrogate without preceding high surrogate')
      }
      // We can pass over low surrogates now as the second
      // component in a pair which we have already processed
      return false
    }
    return str.charAt(i)
  }
  for (i = 0, lgth = 0; i < str.length; i++) {
    if ((getWholeChar(str, i)) === false) {
      continue
    }
    // Adapt this line at the top of any loop, passing in the whole string and
    // the current iteration and returning a variable to represent the individual character;
    // purpose is to treat the first part of a surrogate pair as the whole character and then
    // ignore the second part
    lgth++
  }
  return lgth
};

php.strtolower = function (str) {
  //  discuss at: http://locutus.io/php/strtolower/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Onno Marsman (https://twitter.com/onnomarsman)
  //   example 1: strtolower('Kevin van Zonneveld')
  //   returns 1: 'kevin van zonneveld'
  return (str + '')
    .toLowerCase()
};

php.empty = function (mixedVar) {
  //  discuss at: http://locutus.io/php/empty/
  // original by: Philippe Baumann
  //    input by: Onno Marsman (https://twitter.com/onnomarsman)
  //    input by: LH
  //    input by: Stoyan Kyosev (http://www.svest.org/)
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Francesco
  // improved by: Marc Jansen
  // improved by: Rafał Kukawski (http://blog.kukawski.pl)
  //   example 1: empty(null)
  //   returns 1: true
  //   example 2: empty(undefined)
  //   returns 2: true
  //   example 3: empty([])
  //   returns 3: true
  //   example 4: empty({})
  //   returns 4: true
  //   example 5: empty({'aFunc' : function () { alert('humpty'); } })
  //   returns 5: false
  var undef
  var key
  var i
  var len
  var emptyValues = [undef, null, false, 0, '', '0']
  for (i = 0, len = emptyValues.length; i < len; i++) {
    if (mixedVar === emptyValues[i]) {
      return true
    }
  }
  if (typeof mixedVar === 'object') {
    for (key in mixedVar) {
      if (mixedVar.hasOwnProperty(key)) {
        return false
      }
    }
    return true
  }
  return false
};

php.ucfirst = function (str) {
  //  discuss at: http://locutus.io/php/ucfirst/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Brett Zamir (http://brett-zamir.me)
  //   example 1: ucfirst('kevin van zonneveld')
  //   returns 1: 'Kevin van zonneveld'
  str += ''
  var f = str.charAt(0)
    .toUpperCase()
  return f + str.substr(1)
};

php.str_ireplace = function (search, replace, subject, countObj) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/str_ireplace/
  // original by: Glen Arason (http://CanadianDomainRegistry.ca)
  //      note 1: Case-insensitive version of str_replace()
  //      note 1: Compliant with PHP 5.0 str_ireplace() Full details at:
  //      note 1: http://ca3.php.net/manual/en/function.str-ireplace.php
  //      note 2: The countObj parameter (optional) if used must be passed in as a
  //      note 2: object. The count will then be written by reference into it's `value` property
  //   example 1: str_ireplace('M', 'e', 'name')
  //   returns 1: 'naee'
  //   example 2: var $countObj = {}
  //   example 2: str_ireplace('M', 'e', 'name', $countObj)
  //   example 2: var $result = $countObj.value
  //   returns 2: 1
  var i = 0
  var j = 0
  var temp = ''
  var repl = ''
  var sl = 0
  var fl = 0
  var f = ''
  var r = ''
  var s = ''
  var ra = ''
  var otemp = ''
  var oi = ''
  var ofjl = ''
  var os = subject
  var osa = Object.prototype.toString.call(os) === '[object Array]'
  // var sa = ''
  if (typeof (search) === 'object') {
    temp = search
    search = []
    for (i = 0; i < temp.length; i += 1) {
      search[i] = temp[i].toLowerCase()
    }
  } else {
    search = search.toLowerCase()
  }
  if (typeof (subject) === 'object') {
    temp = subject
    subject = []
    for (i = 0; i < temp.length; i += 1) {
      subject[i] = temp[i].toLowerCase()
    }
  } else {
    subject = subject.toLowerCase()
  }
  if (typeof (search) === 'object' && typeof (replace) === 'string') {
    temp = replace
    replace = []
    for (i = 0; i < search.length; i += 1) {
      replace[i] = temp
    }
  }
  temp = ''
  f = [].concat(search)
  r = [].concat(replace)
  ra = Object.prototype.toString.call(r) === '[object Array]'
  s = subject
  // sa = Object.prototype.toString.call(s) === '[object Array]'
  s = [].concat(s)
  os = [].concat(os)
  if (countObj) {
    countObj.value = 0
  }
  for (i = 0, sl = s.length; i < sl; i++) {
    if (s[i] === '') {
      continue
    }
    for (j = 0, fl = f.length; j < fl; j++) {
      temp = s[i] + ''
      repl = ra ? (r[j] !== undefined ? r[j] : '') : r[0]
      s[i] = (temp).split(f[j]).join(repl)
      otemp = os[i] + ''
      oi = temp.indexOf(f[j])
      ofjl = f[j].length
      if (oi >= 0) {
        os[i] = (otemp).split(otemp.substr(oi, ofjl)).join(repl)
      }
      if (countObj) {
        countObj.value += ((temp.split(f[j])).length - 1)
      }
    }
  }
  return osa ? os : os[0]
};
php.array_diff = function (arr1) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_diff/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Sanjoy Roy
  //  revised by: Brett Zamir (http://brett-zamir.me)
  //   example 1: array_diff(['Kevin', 'van', 'Zonneveld'], ['van', 'Zonneveld'])
  //   returns 1: {0:'Kevin'}
  var retArr = {}
  var argl = arguments.length
  var k1 = ''
  var i = 1
  var k = ''
  var arr = {}
  arr1keys: for (k1 in arr1) { // eslint-disable-line no-labels
    for (i = 1; i < argl; i++) {
      arr = arguments[i]
      for (k in arr) {
        if (arr[k] === arr1[k1]) {
          // If it reaches here, it was found in at least one array, so try next value
          continue arr1keys // eslint-disable-line no-labels
        }
      }
      retArr[k1] = arr1[k1]
    }
  }
  return retArr
};
php.is_array = function (mixedVar) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/is_array/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Legaev Andrey
  // improved by: Onno Marsman (https://twitter.com/onnomarsman)
  // improved by: Brett Zamir (http://brett-zamir.me)
  // improved by: Nathan Sepulveda
  // improved by: Brett Zamir (http://brett-zamir.me)
  // bugfixed by: Cord
  // bugfixed by: Manish
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  //      note 1: In Locutus, javascript objects are like php associative arrays,
  //      note 1: thus JavaScript objects will also
  //      note 1: return true in this function (except for objects which inherit properties,
  //      note 1: being thus used as objects),
  //      note 1: unless you do ini_set('locutus.objectsAsArrays', 0),
  //      note 1: in which case only genuine JavaScript arrays
  //      note 1: will return true
  //   example 1: is_array(['Kevin', 'van', 'Zonneveld'])
  //   returns 1: true
  //   example 2: is_array('Kevin van Zonneveld')
  //   returns 2: false
  //   example 3: is_array({0: 'Kevin', 1: 'van', 2: 'Zonneveld'})
  //   returns 3: true
  //   example 4: ini_set('locutus.objectsAsArrays', 0)
  //   example 4: is_array({0: 'Kevin', 1: 'van', 2: 'Zonneveld'})
  //   returns 4: false
  //   example 5: is_array(function tmp_a (){ this.name = 'Kevin' })
  //   returns 5: false
  var _getFuncName = function (fn) {
    var name = (/\W*function\s+([\w$]+)\s*\(/).exec(fn)
    if (!name) {
      return '(Anonymous)'
    }
    return name[1]
  }
  var _isArray = function (mixedVar) {
    // return Object.prototype.toString.call(mixedVar) === '[object Array]';
    // The above works, but let's do the even more stringent approach:
    // (since Object.prototype.toString could be overridden)
    // Null, Not an object, no length property so couldn't be an Array (or String)
    if (!mixedVar || typeof mixedVar !== 'object' || typeof mixedVar.length !== 'number') {
      return false
    }
    var len = mixedVar.length
    mixedVar[mixedVar.length] = 'bogus'
    // The only way I can think of to get around this (or where there would be trouble)
    // would be to have an object defined
    // with a custom "length" getter which changed behavior on each call
    // (or a setter to mess up the following below) or a custom
    // setter for numeric properties, but even that would need to listen for
    // specific indexes; but there should be no false negatives
    // and such a false positive would need to rely on later JavaScript
    // innovations like __defineSetter__
    if (len !== mixedVar.length) {
      // We know it's an array since length auto-changed with the addition of a
      // numeric property at its length end, so safely get rid of our bogus element
      mixedVar.length -= 1
      return true
    }
    // Get rid of the property we added onto a non-array object; only possible
    // side-effect is if the user adds back the property later, it will iterate
    // this property in the older order placement in IE (an order which should not
    // be depended on anyways)
    delete mixedVar[mixedVar.length]
    return false
  }
  if (!mixedVar || typeof mixedVar !== 'object') {
    return false
  }
  var isArray = _isArray(mixedVar)
  if (isArray) {
    return true
  }
  var iniVal = (typeof require !== 'undefined' ? require('../info/ini_get')('locutus.objectsAsArrays') : undefined) || 'on'
  if (iniVal === 'on') {
    var asString = Object.prototype.toString.call(mixedVar)
    var asFunc = _getFuncName(mixedVar.constructor)
    if (asString === '[object Object]' && asFunc === 'Object') {
      // Most likely a literal and intended as assoc. array
      return true
    }
  }
  return false
};
php.array_filter = function (arr, func) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/array_filter/
  // original by: Brett Zamir (http://brett-zamir.me)
  //    input by: max4ever
  // improved by: Brett Zamir (http://brett-zamir.me)
  //      note 1: Takes a function as an argument, not a function's name
  //   example 1: var odd = function (num) {return (num & 1);}
  //   example 1: array_filter({"a": 1, "b": 2, "c": 3, "d": 4, "e": 5}, odd)
  //   returns 1: {"a": 1, "c": 3, "e": 5}
  //   example 2: var even = function (num) {return (!(num & 1));}
  //   example 2: array_filter([6, 7, 8, 9, 10, 11, 12], even)
  //   returns 2: [ 6, , 8, , 10, , 12 ]
  //   example 3: array_filter({"a": 1, "b": false, "c": -1, "d": 0, "e": null, "f":'', "g":undefined})
  //   returns 3: {"a":1, "c":-1}
  var retObj = {}
  var k
  func = func || function (v) {
    return v
  }
  // @todo: Issue #73
  if (Object.prototype.toString.call(arr) === '[object Array]') {
    retObj = []
  }
  for (k in arr) {
    if (func(arr[k])) {
      retObj[k] = arr[k]
    }
  }
  return retObj
};
php.strip_tags = function (input, allowed) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/strip_tags/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Luke Godfrey
  // improved by: Kevin van Zonneveld (http://kvz.io)
  //    input by: Pul
  //    input by: Alex
  //    input by: Marc Palau
  //    input by: Brett Zamir (http://brett-zamir.me)
  //    input by: Bobby Drake
  //    input by: Evertjan Garretsen
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Eric Nagel
  // bugfixed by: Kevin van Zonneveld (http://kvz.io)
  // bugfixed by: Tomasz Wesolowski
  // bugfixed by: Tymon Sturgeon (https://scryptonite.com)
  //  revised by: Rafał Kukawski (http://blog.kukawski.pl)
  //   example 1: strip_tags('<p>Kevin</p> <br /><b>van</b> <i>Zonneveld</i>', '<i><b>')
  //   returns 1: 'Kevin <b>van</b> <i>Zonneveld</i>'
  //   example 2: strip_tags('<p>Kevin <img src="someimage.png" onmouseover="someFunction()">van <i>Zonneveld</i></p>', '<p>')
  //   returns 2: '<p>Kevin van Zonneveld</p>'
  //   example 3: strip_tags("<a href='http://kvz.io'>Kevin van Zonneveld</a>", "<a>")
  //   returns 3: "<a href='http://kvz.io'>Kevin van Zonneveld</a>"
  //   example 4: strip_tags('1 < 5 5 > 1')
  //   returns 4: '1 < 5 5 > 1'
  //   example 5: strip_tags('1 <br/> 1')
  //   returns 5: '1  1'
  //   example 6: strip_tags('1 <br/> 1', '<br>')
  //   returns 6: '1 <br/> 1'
  //   example 7: strip_tags('1 <br/> 1', '<br><br/>')
  //   returns 7: '1 <br/> 1'
  //   example 8: strip_tags('<i>hello</i> <<foo>script>world<</foo>/script>')
  //   returns 8: 'hello world'
  // making sure the allowed arg is a string containing only tags in lowercase (<a><b><c>)
  allowed = (((allowed || '') + '').toLowerCase().match(/<[a-z][a-z0-9]*>/g) || []).join('')
  var tags = /<\/?([a-z][a-z0-9]*)\b[^>]*>/gi
  var commentsAndPhpTags = /<!--[\s\S]*?-->|<\?(?:php)?[\s\S]*?\?>/gi
  var before = input
  var after = input
  // recursively remove tags to ensure that the returned string doesn't contain forbidden tags after previous passes (e.g. '<<bait/>switch/>')
  while (true) {
    before = after
    after = before.replace(commentsAndPhpTags, '').replace(tags, function ($0, $1) {
      return allowed.indexOf('<' + $1.toLowerCase() + '>') > -1 ? $0 : ''
    })
    // return once no more tags are removed
    if (before === after) {
      return after
    }
  }
};
php.trim = function trim (str, charlist) {
  //  discuss at: http://locutus.io/php/trim/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: mdsjack (http://www.mdsjack.bo.it)
  // improved by: Alexander Ermolaev (http://snippets.dzone.com/user/AlexanderErmolaev)
  // improved by: Kevin van Zonneveld (http://kvz.io)
  // improved by: Steven Levithan (http://blog.stevenlevithan.com)
  // improved by: Jack
  //    input by: Erkekjetter
  //    input by: DxGx
  // bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  //   example 1: trim('    Kevin van Zonneveld    ')
  //   returns 1: 'Kevin van Zonneveld'
  //   example 2: trim('Hello World', 'Hdle')
  //   returns 2: 'o Wor'
  //   example 3: trim(16, 1)
  //   returns 3: '6'

  var whitespace = [
    ' ',
    '\n',
    '\r',
    '\t',
    '\f',
    '\x0b',
    '\xa0',
    '\u2000',
    '\u2001',
    '\u2002',
    '\u2003',
    '\u2004',
    '\u2005',
    '\u2006',
    '\u2007',
    '\u2008',
    '\u2009',
    '\u200a',
    '\u200b',
    '\u2028',
    '\u2029',
    '\u3000'
  ].join('')
  var l = 0
  var i = 0
  str += ''

  if (charlist) {
    whitespace = (charlist + '').replace(/([[\]().?/*{}+$^:])/g, '$1')
  }

  l = str.length
  for (i = 0; i < l; i++) {
    if (whitespace.indexOf(str.charAt(i)) === -1) {
      str = str.substring(i)
      break
    }
  }

  l = str.length
  for (i = l - 1; i >= 0; i--) {
    if (whitespace.indexOf(str.charAt(i)) === -1) {
      str = str.substring(0, i + 1)
      break
    }
  }

  return whitespace.indexOf(str.charAt(0)) === -1 ? str : ''
};

php.parse_url = function (str, component) { // eslint-disable-line camelcase
  //       discuss at: http://locutus.io/php/parse_url/
  //      original by: Steven Levithan (http://blog.stevenlevithan.com)
  // reimplemented by: Brett Zamir (http://brett-zamir.me)
  //         input by: Lorenzo Pisani
  //         input by: Tony
  //      improved by: Brett Zamir (http://brett-zamir.me)
  //           note 1: original by http://stevenlevithan.com/demo/parseuri/js/assets/parseuri.js
  //           note 1: blog post at http://blog.stevenlevithan.com/archives/parseuri
  //           note 1: demo at http://stevenlevithan.com/demo/parseuri/js/assets/parseuri.js
  //           note 1: Does not replace invalid characters with '_' as in PHP,
  //           note 1: nor does it return false with
  //           note 1: a seriously malformed URL.
  //           note 1: Besides function name, is essentially the same as parseUri as
  //           note 1: well as our allowing
  //           note 1: an extra slash after the scheme/protocol (to allow file:/// as in PHP)
  //        example 1: parse_url('http://user:pass@host/path?a=v#a')
  //        returns 1: {scheme: 'http', host: 'host', user: 'user', pass: 'pass', path: '/path', query: 'a=v', fragment: 'a'}
  //        example 2: parse_url('http://en.wikipedia.org/wiki/%22@%22_%28album%29')
  //        returns 2: {scheme: 'http', host: 'en.wikipedia.org', path: '/wiki/%22@%22_%28album%29'}
  //        example 3: parse_url('https://host.domain.tld/a@b.c/folder')
  //        returns 3: {scheme: 'https', host: 'host.domain.tld', path: '/a@b.c/folder'}
  //        example 4: parse_url('https://gooduser:secretpassword@www.example.com/a@b.c/folder?foo=bar')
  //        returns 4: { scheme: 'https', host: 'www.example.com', path: '/a@b.c/folder', query: 'foo=bar', user: 'gooduser', pass: 'secretpassword' }

  var query

  var mode = (typeof require !== 'undefined' ? require('../info/ini_get')('locutus.parse_url.mode') : undefined) || 'php'

  var key = [
    'source',
    'scheme',
    'authority',
    'userInfo',
    'user',
    'pass',
    'host',
    'port',
    'relative',
    'path',
    'directory',
    'file',
    'query',
    'fragment'
  ]

  // For loose we added one optional slash to post-scheme to catch file:/// (should restrict this)
  var parser = {
    php: new RegExp([
      '(?:([^:\\/?#]+):)?',
      '(?:\\/\\/()(?:(?:()(?:([^:@\\/]*):?([^:@\\/]*))?@)?([^:\\/?#]*)(?::(\\d*))?))?',
      '()',
      '(?:(()(?:(?:[^?#\\/]*\\/)*)()(?:[^?#]*))(?:\\?([^#]*))?(?:#(.*))?)'
    ].join('')),
    strict: new RegExp([
      '(?:([^:\\/?#]+):)?',
      '(?:\\/\\/((?:(([^:@\\/]*):?([^:@\\/]*))?@)?([^:\\/?#]*)(?::(\\d*))?))?',
      '((((?:[^?#\\/]*\\/)*)([^?#]*))(?:\\?([^#]*))?(?:#(.*))?)'
    ].join('')),
    loose: new RegExp([
      '(?:(?![^:@]+:[^:@\\/]*@)([^:\\/?#.]+):)?',
      '(?:\\/\\/\\/?)?',
      '((?:(([^:@\\/]*):?([^:@\\/]*))?@)?([^:\\/?#]*)(?::(\\d*))?)',
      '(((\\/(?:[^?#](?![^?#\\/]*\\.[^?#\\/.]+(?:[?#]|$)))*\\/?)?([^?#\\/]*))',
      '(?:\\?([^#]*))?(?:#(.*))?)'
    ].join(''))
  }

  var m = parser[mode].exec(str)
  var uri = {}
  var i = 14

  while (i--) {
    if (m[i]) {
      uri[key[i]] = m[i]
    }
  }

  if (component) {
    return uri[component.replace('PHP_URL_', '').toLowerCase()]
  }

  if (mode !== 'php') {
    var name = (typeof require !== 'undefined' ? require('../info/ini_get')('locutus.parse_url.queryKey') : undefined) || 'queryKey'
    parser = /(?:^|&)([^&=]*)=?([^&]*)/g
    uri[name] = {}
    query = uri[key[12]] || ''
    query.replace(parser, function ($0, $1, $2) {
      if ($1) {
        uri[name][$1] = $2
      }
    })
  }

  delete uri.source
  return uri
};

php.is_numeric = function (mixedVar) { // eslint-disable-line camelcase
  //  discuss at: http://locutus.io/php/is_numeric/
  // original by: Kevin van Zonneveld (http://kvz.io)
  // improved by: David
  // improved by: taith
  // bugfixed by: Tim de Koning
  // bugfixed by: WebDevHobo (http://webdevhobo.blogspot.com/)
  // bugfixed by: Brett Zamir (http://brett-zamir.me)
  // bugfixed by: Denis Chenu (http://shnoulle.net)
  //   example 1: is_numeric(186.31)
  //   returns 1: true
  //   example 2: is_numeric('Kevin van Zonneveld')
  //   returns 2: false
  //   example 3: is_numeric(' +186.31e2')
  //   returns 3: true
  //   example 4: is_numeric('')
  //   returns 4: false
  //   example 5: is_numeric([])
  //   returns 5: false
  //   example 6: is_numeric('1 ')
  //   returns 6: false

  var whitespace = [
    ' ',
    '\n',
    '\r',
    '\t',
    '\f',
    '\x0b',
    '\xa0',
    '\u2000',
    '\u2001',
    '\u2002',
    '\u2003',
    '\u2004',
    '\u2005',
    '\u2006',
    '\u2007',
    '\u2008',
    '\u2009',
    '\u200a',
    '\u200b',
    '\u2028',
    '\u2029',
    '\u3000'
  ].join('')

  // @todo: Break this up using many single conditions with early returns
  return (typeof mixedVar === 'number' ||
    (typeof mixedVar === 'string' &&
    whitespace.indexOf(mixedVar.slice(-1)) === -1)) &&
    mixedVar !== '' &&
    !isNaN(mixedVar)
};

php.dirname = function (path) {
  //  discuss at: http://locutus.io/php/dirname/
  // original by: Ozh
  // improved by: XoraX (http://www.xorax.info)
  //   example 1: dirname('/etc/passwd')
  //   returns 1: '/etc'
  //   example 2: dirname('c:/Temp/x')
  //   returns 2: 'c:/Temp'
  //   example 3: dirname('/dir/test/')
  //   returns 3: '/dir'

  return path.replace(/\\/g, '/')
    .replace(/\/[^/]*\/?$/, '')
};

php.rawurldecode = function (str) {
  //       discuss at: https://locutus.io/php/rawurldecode/
  //      original by: Brett Zamir (https://brett-zamir.me)
  //         input by: travc
  //         input by: Brett Zamir (https://brett-zamir.me)
  //         input by: Ratheous
  //         input by: lovio
  //      bugfixed by: Kevin van Zonneveld (https://kvz.io)
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  //      improved by: Brett Zamir (https://brett-zamir.me)
  //           note 1: Please be aware that this function expects to decode
  //           note 1: from UTF-8 encoded strings, as found on
  //           note 1: pages served as UTF-8
  //        example 1: rawurldecode('Kevin+van+Zonneveld%21')
  //        returns 1: 'Kevin+van+Zonneveld!'
  //        example 2: rawurldecode('https%3A%2F%2Fkvz.io%2F')
  //        returns 2: 'https://kvz.io/'
  //        example 3: rawurldecode('https%3A%2F%2Fwww.google.nl%2Fsearch%3Fq%3DLocutus%26ie%3D')
  //        returns 3: 'https://www.google.nl/search?q=Locutus&ie='

  return decodeURIComponent((str + '')
    .replace(/%(?![\da-f]{2})/gi, function () {
      // PHP tolerates poorly formed escape sequences
      return '%25'
    }))
};

php.rawurlencode = function (str) {
  //       discuss at: https://locutus.io/php/rawurlencode/
  //      original by: Brett Zamir (https://brett-zamir.me)
  //         input by: travc
  //         input by: Brett Zamir (https://brett-zamir.me)
  //         input by: Michael Grier
  //         input by: Ratheous
  //      bugfixed by: Kevin van Zonneveld (https://kvz.io)
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //      bugfixed by: Joris
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  //           note 1: This reflects PHP 5.3/6.0+ behavior
  //           note 1: Please be aware that this function expects \
  //           note 1: to encode into UTF-8 encoded strings, as found on
  //           note 1: pages served as UTF-8
  //        example 1: rawurlencode('Kevin van Zonneveld!')
  //        returns 1: 'Kevin%20van%20Zonneveld%21'
  //        example 2: rawurlencode('https://kvz.io/')
  //        returns 2: 'https%3A%2F%2Fkvz.io%2F'
  //        example 3: rawurlencode('https://www.google.nl/search?q=Locutus&ie=utf-8')
  //        returns 3: 'https%3A%2F%2Fwww.google.nl%2Fsearch%3Fq%3DLocutus%26ie%3Dutf-8'

  str = (str + '')

  // Tilde should be allowed unescaped in future versions of PHP (as reflected below),
  // but if you want to reflect current
  // PHP behavior, you would need to add ".replace(/~/g, '%7E');" to the following.
  return encodeURIComponent(str)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A')
};

php.urlencode = function (str) {
  //       discuss at: https://locutus.io/php/urlencode/
  //      original by: Philip Peterson
  //      improved by: Kevin van Zonneveld (https://kvz.io)
  //      improved by: Kevin van Zonneveld (https://kvz.io)
  //      improved by: Brett Zamir (https://brett-zamir.me)
  //      improved by: Lars Fischer
  //      improved by: Waldo Malqui Silva (https://fayr.us/waldo/)
  //         input by: AJ
  //         input by: travc
  //         input by: Brett Zamir (https://brett-zamir.me)
  //         input by: Ratheous
  //      bugfixed by: Kevin van Zonneveld (https://kvz.io)
  //      bugfixed by: Kevin van Zonneveld (https://kvz.io)
  //      bugfixed by: Joris
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  //           note 1: This reflects PHP 5.3/6.0+ behavior
  //           note 1: Please be aware that this function
  //           note 1: expects to encode into UTF-8 encoded strings, as found on
  //           note 1: pages served as UTF-8
  //        example 1: urlencode('Kevin van Zonneveld!')
  //        returns 1: 'Kevin+van+Zonneveld%21'
  //        example 2: urlencode('https://kvz.io/')
  //        returns 2: 'https%3A%2F%2Fkvz.io%2F'
  //        example 3: urlencode('https://www.google.nl/search?q=Locutus&ie=utf-8')
  //        returns 3: 'https%3A%2F%2Fwww.google.nl%2Fsearch%3Fq%3DLocutus%26ie%3Dutf-8'

  str = (str + '')

  return encodeURIComponent(str)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A')
    .replace(/~/g, '%7E')
    .replace(/%20/g, '+')
};

php.urldecode = function (str) {
  //       discuss at: https://locutus.io/php/urldecode/
  //      original by: Philip Peterson
  //      improved by: Kevin van Zonneveld (https://kvz.io)
  //      improved by: Kevin van Zonneveld (https://kvz.io)
  //      improved by: Brett Zamir (https://brett-zamir.me)
  //      improved by: Lars Fischer
  //      improved by: Orlando
  //      improved by: Brett Zamir (https://brett-zamir.me)
  //      improved by: Brett Zamir (https://brett-zamir.me)
  //         input by: AJ
  //         input by: travc
  //         input by: Brett Zamir (https://brett-zamir.me)
  //         input by: Ratheous
  //         input by: e-mike
  //         input by: lovio
  //      bugfixed by: Kevin van Zonneveld (https://kvz.io)
  //      bugfixed by: Rob
  // reimplemented by: Brett Zamir (https://brett-zamir.me)
  //           note 1: info on what encoding functions to use from:
  //           note 1: https://xkr.us/articles/javascript/encode-compare/
  //           note 1: Please be aware that this function expects to decode
  //           note 1: from UTF-8 encoded strings, as found on
  //           note 1: pages served as UTF-8
  //        example 1: urldecode('Kevin+van+Zonneveld%21')
  //        returns 1: 'Kevin van Zonneveld!'
  //        example 2: urldecode('https%3A%2F%2Fkvz.io%2F')
  //        returns 2: 'https://kvz.io/'
  //        example 3: urldecode('https%3A%2F%2Fwww.google.nl%2Fsearch%3Fq%3DLocutus%26ie%3Dutf-8%26oe%3Dutf-8%26aq%3Dt%26rls%3Dcom.ubuntu%3Aen-US%3Aunofficial%26client%3Dfirefox-a')
  //        returns 3: 'https://www.google.nl/search?q=Locutus&ie=utf-8&oe=utf-8&aq=t&rls=com.ubuntu:en-US:unofficial&client=firefox-a'
  //        example 4: urldecode('%E5%A5%BD%3_4')
  //        returns 4: '\u597d%3_4'

  return decodeURIComponent((str + '')
    .replace(/%(?![\da-f]{2})/gi, function () {
      // PHP tolerates poorly formed escape sequences
      return '%25'
    })
    .replace(/\+/g, '%20'))
};

php.http_build_query = function (formdata, numericPrefix, argSeparator, encType) {
  //  discuss at: https://locutus.io/php/http_build_query/
  // original by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Legaev Andrey
  // improved by: Michael White (https://getsprink.com)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Brett Zamir (https://brett-zamir.me)
  //  revised by: stag019
  //    input by: Dreamer
  // bugfixed by: Brett Zamir (https://brett-zamir.me)
  // bugfixed by: MIO_KODUKI (https://mio-koduki.blogspot.com/)
  // improved by: Will Rowe
  //      note 1: If the value is null, key and value are skipped in the
  //      note 1: http_build_query of PHP while in locutus they are not.
  //   example 1: http_build_query({foo: 'bar', php: 'hypertext processor', baz: 'boom', cow: 'milk'}, '', '&amp;')
  //   returns 1: 'foo=bar&amp;php=hypertext+processor&amp;baz=boom&amp;cow=milk'
  //   example 2: http_build_query({'php': 'hypertext processor', 0: 'foo', 1: 'bar', 2: 'baz', 3: 'boom', 'cow': 'milk'}, 'myvar_')
  //   returns 2: 'myvar_0=foo&myvar_1=bar&myvar_2=baz&myvar_3=boom&php=hypertext+processor&cow=milk'
  //   example 3: http_build_query({foo: 'bar', php: 'hypertext processor', baz: 'boom', cow: 'milk'}, '', '&amp;', 'PHP_QUERY_RFC3986')
  //   returns 3: 'foo=bar&amp;php=hypertext%20processor&amp;baz=boom&amp;cow=milk'

  var encodeFunc

  switch (encType) {
    case 'PHP_QUERY_RFC3986':
      encodeFunc = php.rawurlencode;
      break

    case 'PHP_QUERY_RFC1738':
    default:
      encodeFunc = php.urlencode;
      break
  }

  var value
  var key
  var tmp = []

  var _httpBuildQueryHelper = function (key, val, argSeparator) {
    var k
    var tmp = []
    if (val === true) {
      val = '1'
    } else if (val === false) {
      val = '0'
    }
    if (val !== null) {
      if (typeof val === 'object') {
        for (k in val) {
          if (val[k] !== null) {
            tmp.push(_httpBuildQueryHelper(key + '[' + k + ']', val[k], argSeparator))
          }
        }
        return tmp.join(argSeparator)
      } else if (typeof val !== 'function') {
        return encodeFunc(key) + '=' + encodeFunc(val)
      } else {
        throw new Error('There was an error processing for http_build_query().')
      }
    } else {
      return ''
    }
  }

  if (!argSeparator) {
    argSeparator = '&'
  }
  for (key in formdata) {
    value = formdata[key]
    if (numericPrefix && !isNaN(key)) {
      key = String(numericPrefix) + key
    }
    var query = _httpBuildQueryHelper(key, value, argSeparator)
    if (query !== '') {
      tmp.push(query)
    }
  }

  return tmp.join(argSeparator)
};

php.parse_str = function parse_str(str, array) {
  //       discuss at: https://locutus.io/php/parse_str/
  //      original by: Cagri Ekin
  //      improved by: Michael White (https://getsprink.com)
  //      improved by: Jack
  //      improved by: Brett Zamir (https://brett-zamir.me)
  //      bugfixed by: Onno Marsman (https://twitter.com/onnomarsman)
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //      bugfixed by: stag019
  //      bugfixed by: Brett Zamir (https://brett-zamir.me)
  //      bugfixed by: MIO_KODUKI (https://mio-koduki.blogspot.com/)
  // reimplemented by: stag019
  //         input by: Dreamer
  //         input by: Zaide (https://zaidesthings.com/)
  //         input by: David Pesta (https://davidpesta.com/)
  //         input by: jeicquest
  //      bugfixed by: Rafał Kukawski
  //           note 1: When no argument is specified, will put variables in global scope.
  //           note 1: When a particular argument has been passed, and the
  //           note 1: returned value is different parse_str of PHP.
  //           note 1: For example, a=b=c&d====c
  //        example 1: var $arr = {}
  //        example 1: parse_str('first=foo&second=bar', $arr)
  //        example 1: var $result = $arr
  //        returns 1: { first: 'foo', second: 'bar' }
  //        example 2: var $arr = {}
  //        example 2: parse_str('str_a=Jack+and+Jill+didn%27t+see+the+well.', $arr)
  //        example 2: var $result = $arr
  //        returns 2: { str_a: "Jack and Jill didn't see the well." }
  //        example 3: var $abc = {3:'a'}
  //        example 3: parse_str('a[b]["c"]=def&a[q]=t+5', $abc)
  //        example 3: var $result = $abc
  //        returns 3: {"3":"a","a":{"b":{"c":"def"},"q":"t 5"}}
  //        example 4: var $arr = {}
  //        example 4: parse_str('a[][]=value', $arr)
  //        example 4: var $result = $arr
  //        returns 4: {"a":{"0":{"0":"value"}}}
  //        example 5: var $arr = {}
  //        example 5: parse_str('a=1&a[]=2', $arr)
  //        example 5: var $result = $arr
  //        returns 5: {"a":{"0":"2"}}

  const strArr = String(str).replace(/^&/, '').replace(/&$/, '').split('&')
  const sal = strArr.length
  let i
  let j
  let ct
  let p
  let lastObj
  let obj
  let chr
  let tmp
  let key
  let value
  let postLeftBracketPos
  let keys
  let keysLen

  const _fixStr = function (str) {
    return decodeURIComponent(str.replace(/\+/g, '%20'))
  }

  const $global = typeof window !== 'undefined' ? window : global
  $global.$locutus = $global.$locutus || {}
  const $locutus = $global.$locutus
  $locutus.php = $locutus.php || {}

  if (!array) {
    array = $global
  }

  for (i = 0; i < sal; i++) {
    tmp = strArr[i].split('=')
    key = _fixStr(tmp[0])
    value = tmp.length < 2 ? '' : _fixStr(tmp[1])

    if (key.includes('__proto__') || key.includes('constructor') || key.includes('prototype')) {
      break
    }

    while (key.charAt(0) === ' ') {
      key = key.slice(1)
    }

    if (key.indexOf('\x00') > -1) {
      key = key.slice(0, key.indexOf('\x00'))
    }

    if (key && key.charAt(0) !== '[') {
      keys = []
      postLeftBracketPos = 0

      for (j = 0; j < key.length; j++) {
        if (key.charAt(j) === '[' && !postLeftBracketPos) {
          postLeftBracketPos = j + 1
        } else if (key.charAt(j) === ']') {
          if (postLeftBracketPos) {
            if (!keys.length) {
              keys.push(key.slice(0, postLeftBracketPos - 1))
            }

            keys.push(key.substr(postLeftBracketPos, j - postLeftBracketPos))
            postLeftBracketPos = 0

            if (key.charAt(j + 1) !== '[') {
              break
            }
          }
        }
      }

      if (!keys.length) {
        keys = [key]
      }

      for (j = 0; j < keys[0].length; j++) {
        chr = keys[0].charAt(j)

        if (chr === ' ' || chr === '.' || chr === '[') {
          keys[0] = keys[0].substr(0, j) + '_' + keys[0].substr(j + 1)
        }

        if (chr === '[') {
          break
        }
      }

      obj = array

      for (j = 0, keysLen = keys.length; j < keysLen; j++) {
        key = keys[j].replace(/^['"]/, '').replace(/['"]$/, '')
        lastObj = obj

        if ((key === '' || key === ' ') && j !== 0) {
          // Insert new dimension
          ct = -1

          for (p in obj) {
            if (obj.hasOwnProperty(p)) {
              if (+p > ct && p.match(/^\d+$/g)) {
                ct = +p
              }
            }
          }

          key = ct + 1
        }

        // if primitive value, replace with object
        if (Object(obj[key]) !== obj[key]) {
          obj[key] = {}
        }

        obj = obj[key]
      }

      lastObj[key] = value
    }
  }
};

php.serialize = function (mixedValue) {
  //  discuss at: https://locutus.io/php/serialize/
  // original by: Arpad Ray (mailto:arpad@php.net)
  // improved by: Dino
  // improved by: Le Torbi (https://www.letorbi.de/)
  // improved by: Kevin van Zonneveld (https://kvz.io/)
  // bugfixed by: Andrej Pavlovic
  // bugfixed by: Garagoth
  // bugfixed by: Russell Walker (https://www.nbill.co.uk/)
  // bugfixed by: Jamie Beck (https://www.terabit.ca/)
  // bugfixed by: Kevin van Zonneveld (https://kvz.io/)
  // bugfixed by: Ben (https://benblume.co.uk/)
  // bugfixed by: Codestar (https://codestarlive.com/)
  // bugfixed by: idjem (https://github.com/idjem)
  //    input by: DtTvB (https://dt.in.th/2008-09-16.string-length-in-bytes.html)
  //    input by: Martin (https://www.erlenwiese.de/)
  //      note 1: We feel the main purpose of this function should be to ease
  //      note 1: the transport of data between php & js
  //      note 1: Aiming for PHP-compatibility, we have to translate objects to arrays
  //   example 1: serialize(['Kevin', 'van', 'Zonneveld'])
  //   returns 1: 'a:3:{i:0;s:5:"Kevin";i:1;s:3:"van";i:2;s:9:"Zonneveld";}'
  //   example 2: serialize({firstName: 'Kevin', midName: 'van'})
  //   returns 2: 'a:2:{s:9:"firstName";s:5:"Kevin";s:7:"midName";s:3:"van";}'
  //   example 3: serialize( {'ü': 'ü', '四': '四', '𠜎': '𠜎'})
  //   returns 3: 'a:3:{s:2:"ü";s:2:"ü";s:3:"四";s:3:"四";s:4:"𠜎";s:4:"𠜎";}'

  var val, key, okey
  var ktype = ''
  var vals = ''
  var count = 0

  var _utf8Size = function (str) {
    return ~-encodeURI(str).split(/%..|./).length
  }

  var _getType = function (inp) {
    var match
    var key
    var cons
    var types
    var type = typeof inp

    if (type === 'object' && !inp) {
      return 'null'
    }

    if (type === 'object') {
      if (!inp.constructor) {
        return 'object'
      }
      cons = inp.constructor.toString()
      match = cons.match(/(\w+)\(/)
      if (match) {
        cons = match[1].toLowerCase()
      }
      types = ['boolean', 'number', 'string', 'array']
      for (key in types) {
        if (cons === types[key]) {
          type = types[key]
          break
        }
      }
    }
    return type
  }

  var type = _getType(mixedValue)

  switch (type) {
    case 'function':
      val = ''
      break
    case 'boolean':
      val = 'b:' + (mixedValue ? '1' : '0')
      break
    case 'number':
      val = (Math.round(mixedValue) === mixedValue ? 'i' : 'd') + ':' + mixedValue
      break
    case 'string':
      val = 's:' + _utf8Size(mixedValue) + ':"' + mixedValue + '"'
      break
    case 'array':
    case 'object':
      val = 'a'
      /*
      if (type === 'object') {
        var objname = mixedValue.constructor.toString().match(/(\w+)\(\)/);
        if (objname === undefined) {
          return;
        }
        objname[1] = serialize(objname[1]);
        val = 'O' + objname[1].substring(1, objname[1].length - 1);
      }
      */

      for (key in mixedValue) {
        if (mixedValue.hasOwnProperty(key)) {
          ktype = _getType(mixedValue[key])
          if (ktype === 'function') {
            continue
          }

          okey = (key.match(/^[0-9]+$/) ? parseInt(key, 10) : key)
          vals += serialize(okey) + serialize(mixedValue[key])
          count++
        }
      }
      val += ':' + count + ':{' + vals + '}'
      break
    case 'undefined':
    default:
      // Fall-through
      // if the JS object has a property which contains a null value,
      // the string cannot be unserialized by PHP
      val = 'N'
      break
  }
  if (type !== 'object' && type !== 'array') {
    val += ';'
  }

  return val
};

php.unserialize = function (data) {
  //  discuss at: https://locutus.io/php/unserialize/
  // original by: Arpad Ray (mailto:arpad@php.net)
  // improved by: Pedro Tainha (https://www.pedrotainha.com)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Kevin van Zonneveld (https://kvz.io)
  // improved by: Chris
  // improved by: James
  // improved by: Le Torbi
  // improved by: Eli Skeggs
  // bugfixed by: dptr1988
  // bugfixed by: Kevin van Zonneveld (https://kvz.io)
  // bugfixed by: Brett Zamir (https://brett-zamir.me)
  // bugfixed by: philippsimon (https://github.com/philippsimon/)
  //  revised by: d3x
  //    input by: Brett Zamir (https://brett-zamir.me)
  //    input by: Martin (https://www.erlenwiese.de/)
  //    input by: kilops
  //    input by: Jaroslaw Czarniak
  //    input by: lovasoa (https://github.com/lovasoa/)
  // improved by: Rafał Kukawski
  //      note 1: We feel the main purpose of this function should be
  //      note 1: to ease the transport of data between php & js
  //      note 1: Aiming for PHP-compatibility, we have to translate objects to arrays
  //   example 1: unserialize('a:3:{i:0;s:5:"Kevin";i:1;s:3:"van";i:2;s:9:"Zonneveld";}')
  //   returns 1: ['Kevin', 'van', 'Zonneveld']
  //   example 2: unserialize('a:2:{s:9:"firstName";s:5:"Kevin";s:7:"midName";s:3:"van";}')
  //   returns 2: {firstName: 'Kevin', midName: 'van'}
  //   example 3: unserialize('a:3:{s:2:"ü";s:2:"ü";s:3:"四";s:3:"四";s:4:"𠜎";s:4:"𠜎";}')
  //   returns 3: {'ü': 'ü', '四': '四', '𠜎': '𠜎'}
  //   example 4: unserialize(undefined)
  //   returns 4: false
  //   example 5: unserialize('O:8:"stdClass":1:{s:3:"foo";b:1;}')
  //   returns 5: { foo: true }

  var utf8Overhead = function (str) {
    var s = str.length
    for (var i = str.length - 1; i >= 0; i--) {
      var code = str.charCodeAt(i)
      if (code > 0x7f && code <= 0x7ff) {
        s++
      } else if (code > 0x7ff && code <= 0xffff) {
        s += 2
      }
      // trail surrogate
      if (code >= 0xDC00 && code <= 0xDFFF) {
        i--
      }
    }
    return s - 1
  }
  var readUntil = function (data, offset, stopchr) {
    var i = 2
    var buf = []
    var chr = data.slice(offset, offset + 1)

    while (chr !== stopchr) {
      if ((i + offset) > data.length) {
        throw Error('Invalid')
      }
      buf.push(chr)
      chr = data.slice(offset + (i - 1), offset + i)
      i += 1
    }
    return [buf.length, buf.join('')]
  }
  var readChrs = function (data, offset, length) {
    var i, chr, buf

    buf = []
    for (i = 0; i < length; i++) {
      chr = data.slice(offset + (i - 1), offset + i)
      buf.push(chr)
      length -= utf8Overhead(chr)
    }
    return [buf.length, buf.join('')]
  }
  function _unserialize (data, offset) {
    var dtype
    var dataoffset
    var keyandchrs
    var keys
    var contig
    var length
    var array
    var obj
    var readdata
    var readData
    var ccount
    var stringlength
    var i
    var key
    var kprops
    var kchrs
    var vprops
    var vchrs
    var value
    var chrs = 0
    var typeconvert = function (x) {
      return x
    }

    if (!offset) {
      offset = 0
    }
    dtype = (data.slice(offset, offset + 1))

    dataoffset = offset + 2

    switch (dtype) {
      case 'i':
        typeconvert = function (x) {
          return parseInt(x, 10)
        }
        readData = readUntil(data, dataoffset, ';')
        chrs = readData[0]
        readdata = readData[1]
        dataoffset += chrs + 1
        break
      case 'b':
        typeconvert = function (x) {
          const value = parseInt(x, 10)

          switch (value) {
            case 0:
              return false
            case 1:
              return true
            default:
              throw SyntaxError('Invalid boolean value')
          }
        }
        readData = readUntil(data, dataoffset, ';')
        chrs = readData[0]
        readdata = readData[1]
        dataoffset += chrs + 1
        break
      case 'd':
        typeconvert = function (x) {
          return parseFloat(x)
        }
        readData = readUntil(data, dataoffset, ';')
        chrs = readData[0]
        readdata = readData[1]
        dataoffset += chrs + 1
        break
      case 'n':
        readdata = null
        break
      case 's':
        ccount = readUntil(data, dataoffset, ':')
        chrs = ccount[0]
        stringlength = ccount[1]
        dataoffset += chrs + 2

        readData = readChrs(data, dataoffset + 1, parseInt(stringlength, 10))
        chrs = readData[0]
        readdata = readData[1]
        dataoffset += chrs + 2
        if (chrs !== parseInt(stringlength, 10) && chrs !== readdata.length) {
          throw SyntaxError('String length mismatch')
        }
        break
      case 'a':
        readdata = {}

        keyandchrs = readUntil(data, dataoffset, ':')
        chrs = keyandchrs[0]
        keys = keyandchrs[1]
        dataoffset += chrs + 2

        length = parseInt(keys, 10)
        contig = true

        for (i = 0; i < length; i++) {
          kprops = _unserialize(data, dataoffset)
          kchrs = kprops[1]
          key = kprops[2]
          dataoffset += kchrs

          vprops = _unserialize(data, dataoffset)
          vchrs = vprops[1]
          value = vprops[2]
          dataoffset += vchrs

          if (key !== i) {
            contig = false
          }

          readdata[key] = value
        }

        if (contig) {
          array = new Array(length)
          for (i = 0; i < length; i++) {
            array[i] = readdata[i]
          }
          readdata = array
        }

        dataoffset += 1
        break
      case 'O': {
        // O:<class name length>:"class name":<prop count>:{<props and values>}
        // O:8:"stdClass":2:{s:3:"foo";s:3:"bar";s:3:"bar";s:3:"baz";}
        readData = readUntil(data, dataoffset, ':') // read class name length
        dataoffset += readData[0] + 1
        readData = readUntil(data, dataoffset, ':')

        if (readData[1] !== '"stdClass"') {
          throw Error('Unsupported object type: ' + readData[1])
        }

        dataoffset += readData[0] + 1 // skip ":"
        readData = readUntil(data, dataoffset, ':')
        keys = parseInt(readData[1], 10)

        dataoffset += readData[0] + 2 // skip ":{"
        obj = {}

        for (i = 0; i < keys; i++) {
          readData = _unserialize(data, dataoffset)
          key = readData[2]
          dataoffset += readData[1]

          readData = _unserialize(data, dataoffset)
          dataoffset += readData[1]
          obj[key] = readData[2]
        }

        dataoffset += 1 // skip "}"
        readdata = obj
        break
      }
      default:
        throw SyntaxError('Unknown / Unhandled data type(s): ' + dtype)
    }
    return [dtype, dataoffset - offset, typeconvert(readdata)]
  }

  try {
    if (typeof data !== 'string') {
      return false
    }

    return _unserialize(data, 0)[2]
  } catch (err) {
    console.error(err)
    return false
  }
};

php.stripos = function (fHaystack, fNeedle, fOffset) {
  //  discuss at: https://locutus.io/php/stripos/
  // original by: Martijn Wieringa
  //  revised by: Onno Marsman (https://twitter.com/onnomarsman)
  //   example 1: stripos('ABC', 'a')
  //   returns 1: 0

  var haystack = (fHaystack + '').toLowerCase()
  var needle = (fNeedle + '').toLowerCase()
  var index = 0

  if ((index = haystack.indexOf(needle, fOffset)) !== -1) {
    return index
  }

  return false
};



/**
 * 文件上传
 * 
 * 调用示例
 ```
  <script src="/assets-admin/js/ajaxfileupload.js"></script>
  <input type="file" id="import_1" name="import_1" data-action="/xx?id={{$this->request['id']}}&import=1" title="" />
  <input type="button" value="导入EXCEL" class="btn btn-success" onclick="fc.fileUpload('import_1',fc.callback_ajax);return false;" title="">
```
 * 
 * @param {string} id_name           （必须）文件上传元素的`id`属性值
 * @param {object} callback_fun      （可选）文件上传后的数据回调处理
 * @param {string} _form             （可选）表单对象，若是没有使用`data-action`传递`url`就需要此参数来提供表单数据接收地址
 * @returns 
 */
fc.fileUpload = function (id_name,callback_fun,_form) {
	var ths=jQuery('#'+id_name);
	if (ths.val().length <= 0) {
		alert("请选择文件");
		return false;
	} else if(!/\.(gif|jpg|jpeg|png|GIF|JPG|PNG|xls|xlsx|zip|rar|7z|doc|docx|pdf)$/.test(ths.val())){
		alert("文件格式不对");
		ths.val("");
		return false;
	}
	jQuery.ajaxFileUpload({
		url: ths.attr('data-action')||(_form?jQuery(_form).attr('action'):location.href),
		type: 'post',
		data: ths.attr('data') || '',
		secureuri: false,
		fileElementId: id_name,
		dataType: 'json',
		success: function (data, status){
			console.log(data, status);
      data = typeof(data) == "object" ? data : JSON.parse(data);
			typeof(callback_fun)=='function'?callback_fun(data):fc.callback_ajax(data);
      alert("File upload success!");
		},
		error: function (data, status, e){
			console.log(data, status, e);
			alert(e);
		}
	});
	return false;
}


// 调用函数并传递样式名
document.addEventListener('DOMContentLoaded', function() {
  fc.enableAutoScrollX('.table-responsive');
});

//if(typeof(jQuery)!=='undefined')&&
jQuery(document).ready(function(){
  // 监听键盘按下
  document.addEventListener("keydown", e => {
    keydowns.ctrl = e.ctrlKey;
    keydowns.shift = e.shiftKey;
    keydowns.alt = e.altKey;
    keydowns.meta = e.metaKey;
  });
  // 监听键盘抬起
  document.addEventListener("keyup", e => {
    keydowns.ctrl = e.ctrlKey;
    keydowns.shift = e.shiftKey;
    keydowns.alt = e.altKey;
    keydowns.meta = e.metaKey;
  });
	if( typeof(jQuery().ajaxError)!='undefined' ){
		jQuery(document).ajaxError(function(event,xhr,options,exc){
			console.log(xhr,options);
			_loadingContent('none');
		});
	}
	
    fc.dataBind2Select();

  // 表单自动搜索(自定义属性实现) <form auto-search></form>
	if( jQuery('form[auto-search]').length>0 ){
		jQuery('form[auto-search]').each( function(){
            const form = $(this);
            form.find( 'input[name], select[name]' ).change( ()=>{ form.submit(); } );
        } );
    }
	
  // `btn-group`下拉框存在`checkbox`时候事件处理
  if( $('.btn-group ul li input[type="checkbox"]').length > 0 ){
    // 点击复选框时阻止下拉框关闭
    document.querySelectorAll('.dropdown-menu input[type="checkbox"],.dropdown-menu ul li label').forEach(function(checkbox) {
      checkbox.addEventListener('click', function(event) {
          event.stopPropagation(); // 阻止事件冒泡
      });
    });
  }

  $('table').each(function() {
    /**
     * 表格排序
     */
    if ( $(this).find('th.sortable').length > 0 ) {
      fc.sortableTable(this);
    }
  });

  (() => {
    const $showMoreElement = $('.showMore');
    // 检查元素是否存在
    if ($showMoreElement.length === 0) {
      //console.error('未找到 .showMore 元素');
      return;
    }
    // 点击事件
    $showMoreElement.on('click', function () {
      //$(this).toggleClass('active');
    });
    // 鼠标悬停事件
    $showMoreElement.on('mouseenter', function () {
      if (!$(this).hasClass('active')) {
        $(this).addClass('active');
      }
    });
    $showMoreElement.on('mouseleave', function () {
      if ( $(this).hasClass('active') ) {
        $(this).removeClass('active');
      }
    });
  })();
  fc.ace_editor(); // ACE编辑器
  fc.tinymce_editor(); // TinyMCE编辑器
  if( $('a.ajaxRequest').length > 0 ){
    $('a.ajaxRequest').on('click', function(e){
      // 如果已有处理（例如 inline onclick 返回 false）阻止了默认行为，则不再发送请求
      if ((e.isDefaultPrevented && e.isDefaultPrevented()) || e.defaultPrevented) {
        return false;
      }
      fc._ajax( $(this).attr('href'), $(this).attr('data-postdata') || '' );
      return false;
    });
  }
});

fc.ajaxFileUpload = function (id_name,post_url,post_jsondata,_callback,file_ext){
	var ths = jQuery(id_name);
	var name = ths.attr('name') || '';
	file_ext = (file_ext||'gif|jpg|jpeg|png').toLowerCase();
	if (ths.val().length <= 0) {
		alert("请选择需要上传的文件");
		return false;
	}else if( !(new RegExp('\.('+file_ext+')$')).test(ths.val().toLowerCase()) ){
		alert("图片类型必须是."+file_ext+"中的一种");
		ths.val("");
		return false;
	}
	jQuery.ajaxFileUpload({
		url: post_url,
		type: 'post',
		data: post_jsondata,
		secureuri: false,
		fileElementId: id_name,
		dataType: 'text',
		success: function(d){
      //console.log( typeof(d), d );
			d = (typeof(d)=='object') ? d : JSON.parse( d.replace( /<pre[^>]*>(.+)<\/pre>/i, '$1' ) );
      //console.log( typeof(d), d );
			( typeof(_callback)=='function' ) ? _callback(d) : null;
			if( d.data && d.data.upfiles && jQuery( 'input[data-file="'+name+'"]' ).length > 0 ){
				var input_obj = jQuery( 'input[data-file="'+name+'"]' ),
				old = input_obj.val();
				jQuery( 'input[data-file="'+name+'"]' ).val( ( old ? (old + ',') :'' ) + php.implode(',', d.data.upfiles) );
				if( jQuery('div[data-imgs="'+name+'"]').length ){
					jQuery.each(d.data.upfiles, function(k,v){
						jQuery('div[data-imgs="'+name+'"]').append('<div class="imgs"><img src="'+v+'" width="100" height="100"><div class="del-img" onclick="fc.del_data_imgs(this)">删除</div></div>');
					});
				}
			}
		},
		error: function(data, status, e){
      alert(e);
      console.log( data, status, e );
    }
	});
	return false;
};
